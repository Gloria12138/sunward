import { test, expect } from '@playwright/test'
import { registerEmpty } from './account'
import type { Snapshot } from '../../shared/domain'

test('已有目标下分别预览、确认和撤销多项任务', async ({ page: p }) => {
  const user = await registerEmpty(p.request)
  const state = async (): Promise<Snapshot> =>
    (await p.request.get('/api/state', { headers: { 'x-sunward': user } })).json()
  const btn = (name: string) => p.getByRole('button', { name, exact: true })
  const ask = async (text: string) => {
    await btn('AI 助手').click()
    const input = p.locator('.composer textarea')
    await input.fill(text)
    await input.press('Enter')
  }
  await p.goto('/')
  await btn('暂时跳过').click()
  await ask('创建两个目标：AI博主、创业项目')
  await btn('确认创建 2 个目标').click()
  await expect(p.locator('.goalBoard .groupName')).toHaveText(['AI博主', '创业项目'])
  await ask('在创业项目下边创建几个任务，开发部署向晴任务管理系统。')
  await expect(p.locator('.aiDraft strong')).toHaveText(['开发向晴任务管理系统', '部署向晴任务管理系统'])
  expect((await state()).tasks).toHaveLength(0)
  await btn('确认创建 2 项').click()
  await expect(p.getByRole('region', { name: '创业项目', exact: true }).locator('.slip')).toHaveCount(2)
  const result = await state()
  expect(result.tasks.map((t) => t.goal)).toEqual([result.goals[1].id, result.goals[1].id])
  await btn('撤销').click()
  await expect.poll(async () => (await state()).tasks.length).toBe(0)
})

test('公共 AI 默认启用，限流切换后正确展示处理方和当日余量', async ({ page: p }) => {
  test.skip(!process.env.TEST_PUBLIC_AI_MOCK || process.env.TEST_BASE_URL !== 'http://127.0.0.1:4399')
  await registerEmpty(p.request)
  await p.goto('/')
  const btn = (name: string) => p.getByRole('button', { name, exact: true })
  await btn('暂时跳过').click()
  await btn('AI 助手').click()
  await expect(p.locator('.aiLabel')).toContainText('向晴免费 AI')
  const input = p.locator('.composer textarea')
  await input.fill('在限流测试中规划几个任务，开发部署向晴任务管理系统')
  await input.press('Enter')
  await expect(p.locator('.chatPanel')).toContainText('请核对目标名称')
  await expect(p.locator('.chatPanel')).toContainText('今日剩余 10/10')
  await input.fill('帮我创建几个任务，开发部署限流测试网站')
  await input.press('Enter')
  await expect(p.locator('.chatPanel')).toContainText('百炼 · qwen3.7-flash')
  await expect(p.locator('.aiDraft')).toHaveCount(3)
  await expect(p.locator('.chatPanel')).toContainText('今日剩余 9/10')
  await btn('配置 API Key').click()
  await btn('查看剩余额度').click()
  await expect(p.getByRole('region', { name: '向晴免费 AI 额度' })).toContainText('今日剩 9 次')
  expect(await p.locator('body').innerText()).not.toContain('mock-bailian')
})
