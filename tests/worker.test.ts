import { test, expect } from 'vitest'
import { DateTime } from 'luxon'
import { sql } from 'drizzle-orm'
import { empty, every, type Plan } from '../shared/domain'
import { randomUUID } from 'node:crypto'
test.skipIf(!process.env.SUNWARD_TEST_DATABASE)('数据库并发领取、延时生成、漏跑和跳过历史补发', async () => {
  process.env.DATABASE_URL = process.env.SUNWARD_TEST_DATABASE
  const { db, pool, putPlan, putGoal, tick } = await import('../server/db')
  const owner = 'qa-' + randomUUID()
  const instant = (v: string) => DateTime.fromISO(v, { zone: 'Asia/Shanghai' })
  const plan: Plan = {
    ...empty('2026-12-17', 3, 'health'),
    name: '晨间散步',
    id: 'walk',
    days: every,
    generate: '08:00',
    paused: false,
    version: 1,
    deleted: false,
  }
  const dates = async () =>
    (
      await db.execute(sql`select data->>'day' as day from sw_tasks where owner=${owner} order by day`)
    ).rows.map((r) => r.day)
  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`insert into sw_spaces(owner,prefs) values (${owner},'{}')`)
      await putGoal(tx, owner, { id: 'health', category: 3, name: '运动', metric: '', archived: false })
      await putPlan(tx, owner, plan, instant('2026-12-17T07:00'))
    })
    const run = (v: string) => tick(instant(v), owner)
    await run('2026-12-17T07:59')
    expect(await dates()).toEqual([])
    await Promise.all(Array.from({ length: 8 }, () => run('2026-12-17T08:00')))
    expect(await dates()).toEqual(['2026-12-17'])
    await run('2026-12-21T09:00')
    expect(await dates()).toEqual(['2026-12-17', '2026-12-21'])
    await db.transaction((tx) => putPlan(tx, owner, { ...plan, paused: true }, instant('2026-12-21T09:15')))
    await run('2026-12-22T08:30')
    expect(await dates()).toHaveLength(2)
  } finally {
    for (const table of ['sw_tasks', 'sw_plans', 'sw_goals', 'sw_spaces'])
      await db.execute(sql`delete from ${sql.identifier(table)} where owner=${owner}`)
    await pool.end()
  }
})
