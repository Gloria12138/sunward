import { test, expect, type Page } from '@playwright/test'
import { register } from './account'

function assistant(p: Page) {
  const btn = (name: string) => p.getByRole('button', { name, exact: true })
  const input = p.getByRole('textbox', { name: '输入消息' })
  async function send(text: string) {
    await input.fill(text)
    await input.press('Enter')
  }
  return { btn, input, send }
}

test('历史对话保留勾选和草稿，确认后只留文字，删除记录不删除看板内容', async ({ page: p, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const user = await register(p.request)
  const { btn, send, input } = assistant(p)
  const goal = '帮我创建几个目标：社区花园、户外生活（每天散步30分钟）'
  const task = '每天晚上七点健身一小时'
  await p.goto('/')
  await btn('AI 助手').click()
  await send(goal)
  await p.getByLabel('同时创建全部安排').check()
  await btn('新对话').click()
  await expect(p.locator('.goalPreview')).toHaveCount(0)
  await send(task)
  await expect(p.locator('.aiDraft')).toHaveCount(1)
  await expect
    .poll(() => p.evaluate(() => Object.keys(localStorage).filter((k) => k.includes(':draft:chat:')).length))
    .toBe(2)
  const state = await p.evaluate(() => JSON.stringify(localStorage))
  expect(state).not.toContain('社区花园')
  expect(state).not.toContain(task)
  await p.reload()
  await btn('AI 助手').click()
  await expect(p.locator('.aiDraft')).toContainText('19:00')
  await btn('历史对话').click()
  await expect(p.locator('.historyItem')).toHaveCount(2)
  const search = p.getByRole('searchbox', { name: '搜索历史对话' })
  await search.fill('花园')
  await expect(p.locator('.historyItem')).toHaveCount(1)
  await btn('打开对话 ' + goal).click()
  await expect(p.getByLabel('同时创建全部安排')).toBeChecked()
  await btn('确认创建 2 个目标').click()
  await expect(p.locator('.aiDraft,.goalOptions')).toHaveCount(0)
  await expect(input).toBeVisible()
  const result = '已创建 2 个目标和 1 项安排，可在目标看板查看。'
  await expect(p.locator('.chatMessage .answer')).toHaveText(result)
  await btn('复制回复').click()
  await expect.poll(() => p.evaluate(() => navigator.clipboard.readText())).toBe(result)
  await btn('历史对话').click()
  await btn('打开对话 ' + task).click()
  await expect(p.locator('.aiDraft')).toContainText('19:00')
  await btn('确认创建 1 项').click()
  await expect(p.locator('.chatMessage .answer')).toContainText('创建 1 项定时任务')
  await expect(p.locator('.aiDraft')).toHaveCount(0)
  await p.reload()
  await btn('AI 助手').click()
  await expect(p.locator('.aiDraft')).toHaveCount(0)
  await expect(p.locator('.chatMessage .answer')).toContainText('创建 1 项定时任务')
  await btn('历史对话').click()
  await btn('删除对话 ' + task).click()
  await btn('确认删除').click()
  await expect(p.locator('.historyItem')).toHaveCount(1)
  await p.reload()
  await btn('AI 助手').click()
  await expect(p.locator('.chatMessage .answer')).toHaveText(result)
  await btn('历史对话').click()
  await expect(p.locator('.historyItem')).toHaveCount(1)
  const data = await (await p.request.get('/api/state', { headers: { 'x-sunward': user } })).json()
  expect(data.plans).toHaveLength(2)
  await p.request.post('/api/logout', { headers: { 'x-sunward': user }, data: {} })
  await register(p.request)
  await p.reload()
  await btn('AI 助手').click()
  await btn('历史对话').click()
  await expect(p.locator('.historyItem')).toHaveCount(0)
})

test('体验空间支持中文选字、回车发送、Shift 换行，刷新后清空', async ({ page: p }) => {
  const { btn, send, input } = assistant(p)
  await p.setViewportSize({ width: 320, height: 700 })
  await p.goto('/?demo=1')
  await btn('AI 助手').click()
  await input.fill('明天英语学习')
  await input.dispatchEvent('compositionstart')
  await input.press('Enter')
  await input.dispatchEvent('compositionend')
  await expect(p.locator('.chatMessage')).toHaveCount(0)
  await input.fill('明天英语学习')
  await input.press('Shift+Enter')
  await expect(input).toHaveValue('明天英语学习\n')
  await expect(p.locator('.chatMessage')).toHaveCount(0)
  await send('每天健身一小时')
  await expect(p.locator('.aiDraft')).toHaveCount(1)
  await btn('新对话').click()
  await btn('新对话').click()
  await btn('历史对话').click()
  await expect(p.locator('.historyItem')).toHaveCount(1)
  await btn('打开对话 每天健身一小时').click()
  await expect(p.locator('.aiDraft')).toHaveCount(1)
  expect(await p.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0)
  await p.reload()
  await btn('AI 助手').click()
  await btn('历史对话').click()
  await expect(p.locator('.historyItem')).toHaveCount(0)
})

test('切换对话不串流，跨会话隔离上下文，确认后清除思考与清单', async ({ page: p }) => {
  await register(p.request)
  const { btn, send } = assistant(p)
  await p.route('**/api/session', async (route) => {
    const res = await route.fetch()
    const config = await res.json()
    await route.fulfill({
      response: res,
      json: {
        ...config,
        providers: [
          { id: 'public', name: '向晴免费 AI', model: 'GLM-4.7-Flash', url: '' },
          ...config.providers,
        ],
      },
    })
  })
  let finish!: () => void
  const first = new Promise<void>((resolve) => {
    finish = resolve
  })
  const requests: { history: string[]; titles: string[] }[] = []
  const q = '明天晚上六点散步半小时'
  await p.route('**/api/public-chat', async (route) => {
    const req = route.request().postDataJSON()
    requests.push(req)
    const isFirst = req.text === q
    if (isFirst) await first
    const result = {
      engine: '测试模型',
      intent: 'tasks',
      reply: '',
      items: [{ title: isFirst ? '散步' : '慢跑', category: '健康', step: '穿鞋' }],
      thought: '仅本页显示',
    }
    await route.fulfill({ json: result })
  })
  await p.goto('/')
  await btn('AI 助手').click()
  await send(q)
  await expect.poll(() => requests.length).toBe(1)
  await btn('新对话').click()
  await send('明天晚上七点慢跑一小时')
  await expect(p.locator('.aiDraft')).toContainText('慢跑')
  finish()
  await btn('历史对话').click()
  await expect(p.locator('.historyList')).not.toContainText('正在回复')
  await btn('返回对话').click()
  await expect(p.locator('.aiDraft')).toContainText('慢跑')
  await btn('历史对话').click()
  await btn('打开对话 ' + q).click()
  await expect(p.locator('.aiDraft')).toContainText('散步')
  await expect(p.locator('.thoughtBox')).toHaveCount(1)
  await btn('确认创建 1 项').click()
  await expect(p.locator('.aiDraft,.thoughtBox')).toHaveCount(0)
  await expect(p.locator('.chatMessage .answer')).toContainText('创建 1 项任务')
  await send('明天上午八点阅读一小时')
  await expect.poll(() => requests.length).toBe(3)
  expect(requests[1]).toMatchObject({ history: [], titles: [] })
  expect(requests[2].history[0]).toBe(q)
  expect(requests[2].history).toHaveLength(2)
  expect(requests[2].titles).toEqual([])
  await expect(p.locator('.aiDraft')).toHaveCount(1)
  await p.reload()
  await btn('AI 助手').click()
  await expect(p.locator('.thoughtBox')).toHaveCount(0)
  await expect(p.locator('.chatMessage .answer')).toHaveCount(2)
})
