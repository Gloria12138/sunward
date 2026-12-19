import { test, expect, type Page } from '@playwright/test'
import { registerEmpty, submit } from './account'
import { empty, offset, today, type Snapshot } from '../../shared/domain'

const text = `帮我创建几个目标：
1. ai博主
2. 创业项目
3. 面试（复习八股文、刷算法题、agent面试题）
4. 健康（每天出去亲近自然30分钟，每周1、3、6健身）
5.学习（每天学习使用一款ai工具）`
const names = ['ai博主', '创业项目', '面试', '健康', '学习']
const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const state = async (p: Page, user: string): Promise<Snapshot> =>
  (await p.request.get('/api/state', { headers: { 'x-sunward': user } })).json()
async function preview(p: Page) {
  await btn(p, 'AI 助手').click()
  const input = p.locator('.composer textarea')
  await input.fill(text)
  await input.press('Enter')
  await expect(p.locator('.goalPreview strong')).toHaveText(names)
  await expect(p.locator('.chatPanel')).not.toContainText('请选择关联目标')
  await expect(p.locator('.goalStep')).toHaveCount(6)
  await expect(p.locator('.goalStep').nth(4)).toContainText('每周一、三、六')
}
for (const together of [false, true])
  test(
    together ? '勾选后同一批保存目标、任务与计划并可撤销' : '默认只创建目标，保留括号中的描述',
    async ({ page: p }) => {
      const user = await registerEmpty(p.request)
      await p.goto('/')
      await btn(p, '暂时跳过').click()
      await preview(p)
      expect((await state(p, user)).goals).toHaveLength(0)
      if (together) await p.getByLabel('同时创建全部安排').check()
      await btn(p, '确认创建 5 个目标').click()
      await expect(p.locator('.goalBoard .groupName')).toHaveText(names)
      const res = await state(p, user)
      expect(res.goals.map((g) => g.category)).toEqual([1, 1, 0, 3, 2])
      expect(res.goals[3].metric).toBe('每天出去亲近自然30分钟，每周1、3、6健身')
      if (!together) {
        expect(res.plans).toHaveLength(0)
        expect(res.tasks).toHaveLength(0)
        await p.reload()
        await expect(p.locator('.sidebar .goalButton div span')).toHaveText(names)
        await preview(p)
        await expect(btn(p, '确认创建 5 个目标')).toBeDisabled()
        return
      }
      expect(res.plans).toHaveLength(3)
      expect(res.plans[0]).toMatchObject({ goal: res.goals[3].id, minutes: 30, days: [1, 2, 3, 4, 5, 6, 7] })
      expect(res.plans[1]).toMatchObject({ goal: res.goals[3].id, days: [1, 3, 6], name: '健身' })
      expect(res.plans[2]).toMatchObject({ goal: res.goals[4].id, days: [1, 2, 3, 4, 5, 6, 7] })
      expect(res.tasks.filter((t) => t.goal === res.goals[2].id).map((t) => t.name)).toEqual([
        '复习八股文',
        '刷算法题',
        'agent面试题',
      ])
      await btn(p, '撤销').click()
      await expect.poll(async () => (await state(p, user)).goals.length).toBe(0)
      const after = await state(p, user)
      expect(after.tasks).toHaveLength(0)
      expect(after.plans).toHaveLength(0)
    },
  )
test('手机体验空间可以改名、移除、只选一项，不写后端', async ({ page: p }) => {
  const writes: string[] = []
  p.on('request', (r) => {
    if (r.method() === 'POST') writes.push(r.url())
  })
  await p.setViewportSize({ width: 390, height: 844 })
  await p.goto('/?demo=1#board')
  await preview(p)
  await btn(p, '编辑目标 ai博主').click()
  await p.getByLabel('目标名称', { exact: true }).fill('记录 AI 工具')
  await btn(p, '完成编辑').click()
  await btn(p, '移除目标 创业项目').click()
  await p.locator('.goalStep input').first().check()
  await btn(p, '确认创建 4 个目标').click()
  await expect(p.locator('.goalBoard .groupName').filter({ hasText: '记录 AI 工具' })).toBeVisible()
  await expect(p.getByText('复习八股文', { exact: true })).toBeVisible()
  await expect(p.getByText('刷算法题', { exact: true })).toHaveCount(0)
  expect(writes).toEqual([])
})
test('目标和重复计划整体回滚，重试不重复，并可撤销尚未生成实例的计划', async ({ page: p }) => {
  const user = await registerEmpty(p.request)
  const { category, goal, ...step } = empty(offset(today(), 1))
  const item = { name: '散步', metric: '出门', category: 3, steps: [{ ...step, name: '公园', days: [1] }] }
  expect(
    (await submit(p.request, user, 'createGoals', { items: [item, { ...item, name: '重复' }] })).status(),
  ).toBe(409)
  expect((await state(p, user)).goals).toHaveLength(0)
  const key = crypto.randomUUID()
  for (let i = 0; i < 2; i++)
    expect((await submit(p.request, user, 'createGoals', { items: [item] }, key)).ok()).toBe(true)
  expect((await state(p, user)).plans).toHaveLength(1)
  expect((await submit(p.request, user, 'undo', { command: key })).ok()).toBe(true)
  expect((await state(p, user)).goals).toHaveLength(0)
})
