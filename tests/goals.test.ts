import { test, expect } from 'vitest'
import { sql } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'
import { empty, every, today } from '../shared/domain'

test.skipIf(!process.env.SUNWARD_TEST_DATABASE)(
  '目标顺序、并发冲突、删除与恢复均保留计划和已完成的记录',
  async () => {
    process.env.DATABASE_URL = process.env.SUNWARD_TEST_DATABASE
    const { db, readSpace, pool } = await import('../server/db')
    const { command } = await import('../server/commands')
    const owner = 'goals-' + randomUUID()
    const state = () => db.transaction((tx) => readSpace(tx, owner))
    const names = async () => (await state()).goals.map((g) => g.id)
    try {
      await db.execute(sql`insert into sw_spaces(owner,prefs) values (${owner},'{}')`)
      const previous = ['a', 'b', 'c']
      for (const id of previous)
        await command(owner, randomUUID(), 'goal', { id, name: id, category: 3, archived: false, metric: '' })
      const ids = ['c', 'a', 'b']
      const order = randomUUID()
      await command(owner, order, 'orderGoals', { ids, previous })
      await command(owner, order, 'orderGoals', { ids, previous })
      expect(await names()).toEqual(ids)
      await expect(command(owner, randomUUID(), 'orderGoals', { ids, previous })).rejects.toMatchObject({
        statusCode: 409,
      })
      await command(owner, randomUUID(), 'undo', { command: order })
      expect(await names()).toEqual(previous)
      await command(owner, randomUUID(), 'orderGoals', { ids, previous })
      await command(owner, randomUUID(), 'goal', {
        id: 'c',
        name: '规律活动',
        category: 3,
        archived: false,
        metric: '出门',
      })
      expect(await names()).toEqual(ids)
      await command(owner, randomUUID(), 'create', {
        items: [{ ...empty(today(), 3, 'c'), name: '走走', days: every }],
      })
      const task = (await state()).tasks[0]
      await command(owner, randomUUID(), 'task', { ...task, status: 2, real: 22, first: '看到晚霞' })
      const del = randomUUID()
      await expect(command(owner, randomUUID(), 'deleteGoal', { id: 'c' })).rejects.toThrow('接收目标')
      await expect(command(owner, randomUUID(), 'deleteGoal', { id: 'c', transferTo: 'c' })).rejects.toThrow(
        '接收目标',
      )
      await command(owner, del, 'deleteGoal', { id: 'c', transferTo: 'a' })
      expect(await names()).toEqual(['a', 'b'])
      const transferred = await state()
      expect(transferred.tasks[0]).toMatchObject({ goal: 'a', first: '看到晚霞', real: 22, status: 2 })
      expect(transferred.plans[0]).toMatchObject({ goal: 'a', paused: false })
      await command(owner, randomUUID(), 'undo', { command: del })
      expect(await names()).toEqual(ids)
      const restored = await state()
      expect(restored.tasks).toHaveLength(1)
      expect(restored.tasks[0]).toMatchObject({ goal: 'c', first: '看到晚霞', real: 22, status: 2 })
      expect(restored.plans[0]).toMatchObject({ goal: 'c', paused: false })
      const replace = randomUUID()
      await command(owner, replace, 'deleteGoal', { id: 'c', newGoalName: '新生活' })
      const moved = await state()
      const target = moved.goals.find((g) => g.name === '新生活')!
      expect(moved.tasks[0].goal).toEqual(target.id)
      expect(moved.plans[0].goal).toEqual(target.id)
      await command(owner, randomUUID(), 'undo', { command: replace })
      expect((await state()).tasks[0].goal).toEqual('c')
      await expect(
        db.execute(sql`update sw_tasks set data=data || '{"goal":"absent"}'::jsonb where owner=${owner}`),
      ).rejects.toBeDefined()
    } finally {
      for (const table of ['sw_commands', 'sw_tasks', 'sw_plans', 'sw_goals', 'sw_spaces'])
        await db.execute(sql`delete from ${sql.identifier(table)} where owner=${owner}`)
      await pool.end()
    }
  },
)
