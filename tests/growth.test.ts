import { test, expect } from 'vitest'
import { randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { empty, newTask, today, offset } from '../shared/domain'
import { rangeFor, nextPeriod, outcomeDay } from '../shared/growth'
import { elapsedMs, stageOf, type Timer } from '../shared/life'

test('按自然周期回顾，支持闰年、季度、跨年、完成日期和任意区间', () => {
  expect(rangeFor(1, '2027-01-01', '', '')).toEqual({ start: '2026-12-28', end: '2027-01-03' })
  expect(rangeFor(2, '2028-02-28', '', '')).toEqual({ start: '2028-02-01', end: '2028-02-29' })
  expect(nextPeriod(2, '2027-01-31', 1)).toBe('2027-02-01')
  expect(nextPeriod(3, '2026-11-10', 1)).toBe('2027-01-01')
  expect(rangeFor(4, '2026-04-13', '', '').end).toBe('2026-12-31')
  expect(rangeFor(6, '', '2026-09-10', '2027-01-02')).toEqual({ start: '2026-09-10', end: '2027-01-02' })
  expect(
    outcomeDay({ ...newTask(empty('2025-06-01'), 'item'), status: 2, doneAt: '2026-12-31T16:10:00.000Z' }),
  ).toBe('2027-01-01')
  expect(stageOf(5)).toBeGreaterThan(stageOf(4))
})
test('暂停期间不累计，倒计时在目标秒数停止', () => {
  const t: Timer = { since: 1000, elapsed: 10000, minutes: 1, revision: 'abc', task: 'a' }
  expect(elapsedMs(t, 2000)).toBe(11000)
  expect(elapsedMs({ ...t, since: null }, 90000)).toBe(10000)
  expect(elapsedMs(t, 90000)).toBe(60000)
})
test.skipIf(!process.env.SUNWARD_TEST_DATABASE)(
  '跨空间隔离、开信日校验、专注的并发幂等和累计时长',
  async () => {
    process.env.DATABASE_URL = process.env.SUNWARD_TEST_DATABASE
    const { db, readSpace, pool } = await import('../server/db')
    const { command } = await import('../server/commands')
    const { readExtras } = await import('../server/life')
    const owner = 'growth-' + randomUUID()
    const d = today(),
      tomorrow = offset(d, 1)
    const extras = (day = d, space = owner) => db.transaction((tx) => readExtras(tx, space, day))
    try {
      await db.execute(sql`INSERT INTO sw_spaces(owner,prefs) VALUES(${owner},'{}')`)
      const letter = { id: randomUUID(), title: '信封', body: '仅到期可见' + randomUUID(), day: tomorrow }
      await expect(command(owner, randomUUID(), 'letter', { ...letter, day: d })).rejects.toThrow('明天')
      await command(owner, randomUUID(), 'letter', letter)
      expect(JSON.stringify(await extras())).not.toContain(letter.body)
      expect((await extras(tomorrow)).letters[0].body).toBe(letter.body)
      expect((await extras(tomorrow, owner + '-other')).letters).toEqual([])
      const win = { id: randomUUID(), title: '新的一天', body: '记录', day: d, color: 1, version: 0 }
      await command(owner, randomUUID(), 'win', win)
      await expect(command(owner, randomUUID(), 'win', win)).rejects.toMatchObject({ statusCode: 409 })
      await command(owner, randomUUID(), 'goal', {
        id: 'g',
        name: '日常',
        category: 4,
        archived: false,
        metric: '',
      })
      const created = (await command(owner, randomUUID(), 'create', {
        items: [{ ...empty(d, 4, 'g'), name: '计时' }],
      })) as { ids: string[] }
      const task = created.ids[0]
      await command(owner, randomUUID(), 'timer', { action: 'start', revision: '', task, minutes: 1 })
      const timer = (await extras()).timer!
      await expect(
        command(owner, randomUUID(), 'timer', { action: 'start', revision: '', task }),
      ).rejects.toMatchObject({ statusCode: 409 })
      await db.execute(
        sql`update sw_records set data=jsonb_set(data,'{since}',to_jsonb(${Date.now() - 90000}::bigint)) where owner=${owner} and kind='timer'`,
      )
      const finish = () =>
        command(owner, 'matching-request', 'timer', {
          action: 'finish',
          task,
          revision: timer.revision,
          complete: true,
          note: '已完成测试',
        })
      await Promise.all([finish(), finish()])
      const state = await extras()
      expect(state.timer).toBeNull()
      expect(state.sessions.map((x) => x.seconds)).toEqual([60])
      const space = await db.transaction((tx) => readSpace(tx, owner))
      expect(space.tasks[0]).toMatchObject({ status: 2, real: 1 })
      expect(space.tasks[0].entries[0].note).toBe('已完成测试')
    } finally {
      for (const table of ['sw_commands', 'sw_tasks', 'sw_goals', 'sw_spaces'])
        await db.execute(sql`DELETE FROM ${sql.identifier(table)} WHERE owner=${owner}`)
      await pool.end()
    }
  },
)
