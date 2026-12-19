import { test, expect } from '@playwright/test'
import { register } from './account'

test('手机上分开复制消息、思考与任务清单，后续请求不包含思考内容', async ({ page: p, context }) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await register(p.request)
  await p.route('**/api/session', async (route) => {
    const response = await route.fetch()
    const config = await response.json()
    await route.fulfill({
      response,
      json: {
        ...config,
        providers: [
          { id: 'public', name: '向晴免费 AI', model: 'GLM-4.7-Flash', url: '' },
          ...config.providers,
        ],
      },
    })
  })
  const requests: object[] = []
  const detail = '将散步放在傍晚。'
  const input = '明天晚上六点散步半小时'
  await p.route('**/api/public-chat', async (route) => {
    const req = route.request().postDataJSON()
    requests.push(req)
    const result = {
      engine: '智谱 · glm-4.7-flash',
      intent: 'tasks',
      reply: '',
      items: [{ title: '散步', step: '穿好鞋', category: '健康' }],
    }
    if (!req.thinking) return route.fulfill({ json: result })
    await route.fulfill({
      contentType: 'application/x-ndjson',
      body: [{ delta: detail }, { result: { ...result, thought: detail } }]
        .map((o) => JSON.stringify(o))
        .join('\n'),
    })
  })
  await p.goto('/')
  const btn = (name: string) => p.getByRole('button', { name, exact: true })
  const read = () => p.evaluate(() => navigator.clipboard.readText())
  const send = async (s: string) => {
    const box = p.locator('.composer textarea')
    await box.fill(s)
    await box.press('Enter')
  }
  await btn('AI 助手').click()
  await send(input)
  await expect(p.locator('.thoughtText')).toHaveText(detail)
  await p.getByText('模型思考过程', { exact: true }).click()
  await expect(p.locator('.thoughtText')).toBeHidden()
  await btn('复制思考过程').click()
  await expect.poll(read).toBe(detail)
  await btn('复制我的消息').click()
  await expect.poll(read).toBe(input)
  await btn('复制回复').click()
  await expect.poll(read).toContain('健康生活')
  await btn('复制全部对话').click()
  await expect.poll(read).toContain(input)
  expect(await read()).toContain('穿好鞋')
  expect(await read()).not.toContain(detail)
  await btn('深度思考').click()
  await send('每天早上散步')
  await expect(btn('复制回复')).toHaveCount(2)
  expect(JSON.stringify(requests[1])).not.toContain(detail)
  expect(requests[1]).not.toHaveProperty('thinking')
  await expect(p.locator('.thoughtBox')).toHaveCount(1)
  await btn('新对话').click()
  await expect(p.locator('.thoughtBox')).toHaveCount(0)
  await expect(btn('复制全部对话')).toHaveCount(0)
})
