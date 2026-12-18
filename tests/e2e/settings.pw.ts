import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { keyPages } from '../../client/modelAccess'
import { platforms, screenshotModel } from '../../shared/domestic'
import { register, headers, credentials } from './account'

test('密钥仅浏览器加密保存、直连服务商、刷新、替换与移除', async ({ page, baseURL }) => {
  test.skip(
    process.env.TEST_AI_GATEWAY !== '1' || baseURL !== 'http://127.0.0.1:4328',
    '仅适用于专用本地测试环境',
  )
  const id = await register(page.request)
  const state = () =>
    page.evaluate(() => Object.entries(localStorage).find(([k]) => k.endsWith(':ai'))?.[1] || '')
  const apiPayloads: string[] = []
  page.on('request', (r) => {
    if (r.url().startsWith(baseURL + '/api/'))
      apiPayloads.push(JSON.stringify(r.headers()) + (r.postData() || '') + r.url())
  })
  const old = await page.request.get('/api/ai-settings', { headers: { 'x-sunward': id } })
  expect(old.status()).toBe(404)
  let expected = randomUUID()
  const calls: string[] = []
  await page.route('https://api.deepseek.com/**', async (route) => {
    const req = route.request()
    const headers = {
      'access-control-allow-origin': baseURL!,
      'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers': 'authorization, content-type',
    }
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (!req.url().endsWith('/chat/completions') || req.headers().authorization !== 'Bearer ' + expected)
      return route.fulfill({ status: 401, headers })
    const data = req.postDataJSON()
    expect(data.model).toBe('deepseek-flash')
    expect(data.response_format.type).toBe('json_object')
    const input = JSON.parse(data.messages[1].content)
    calls.push(input.原话)
    const content = JSON.stringify({
      intent: 'tasks',
      reply: '',
      items: [{ title: '散步', category: '健康', step: '换双舒服的鞋子' }],
    })
    return route.fulfill({ headers, json: { choices: [{ message: { content } }] } })
  })
  const btn = (name: string) => page.getByRole('button', { name, exact: true })
  await page.goto('/')
  await btn('空间设置').click()
  await page.locator('.aiConfigEntry').click()
  const input = page.locator('input[type=password]')
  const service = page.getByLabel('模型服务')
  await service.selectOption('deepseek')
  await input.fill('wrong-dummy')
  await btn('测试连接').click()
  await expect(page.getByText(/直连测试失败/)).toBeVisible()
  await input.fill(expected)
  await btn('测试连接').click()
  await expect(page.getByText(/连接成功/)).toBeVisible()
  expect(calls).toEqual(['明天散步 20 分钟'])
  expect(await state()).toBe('')
  await btn('保存配置').click()
  await expect(input).toHaveCount(0)
  const saved = await state()
  expect(JSON.parse(saved).provider).toBe('deepseek')
  expect(JSON.stringify(await page.context().storageState())).not.toContain(expected)
  expect(apiPayloads.join('')).not.toContain(expected)
  expect(calls).toHaveLength(1)
  await page.reload()
  await btn('AI 助手').click()
  await expect(page.locator('.aiLabel')).toContainText('DeepSeek · deepseek-flash')
  await expect(page.locator('.chatPanel')).toContainText('会发给所选服务')
  const chat = page.locator('.composer textarea')
  await chat.fill('明天散步半小时')
  await chat.press('Enter')
  await expect(page.locator('.aiDraft')).toContainText('30 分钟')
  await expect(page.locator('.chatPanel')).toContainText('本次处理 · DeepSeek · deepseek-flash')
  expect(calls.at(-1)).toBe('明天散步半小时')
  await btn('配置 API Key').click()
  await expect(input).toHaveValue('')
  await service.selectOption('bailian')
  await expect(btn('保存配置')).toBeDisabled()
  await service.selectOption('deepseek')
  expected = randomUUID()
  await input.fill(expected)
  await btn('保存配置').click()
  await expect(input).toHaveCount(0)
  expect(await state()).not.toBe(saved)
  await btn('配置 API Key').click()
  await btn('测试连接').click()
  await expect(page.getByText(/连接成功/)).toBeVisible()
  await btn('移除 API Key').click()
  await btn('确认移除').click()
  await expect(page.locator('.aiLabel')).not.toContainText('DeepSeek')
  expect(apiPayloads.join('')).not.toContain(expected)
  expect(apiPayloads.join('')).not.toContain('/api/chat')
  expect(await state()).toBe('')
})

test('体验只在内存，首页与成长轨迹同步，刷新后示例恢复', async ({ page }) => {
  const paths: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('/api/')) paths.push(new URL(r.url()).pathname)
  })
  const btn = (name: string) => page.getByRole('button', { name, exact: true })
  await page.goto('/')
  await expect(page.locator('.demoNote')).toContainText('刷新后恢复示例')
  const tree = page.locator('.growthTree')
  const initial = await tree.getAttribute('aria-label')
  await page.locator('.homeTree').click()
  await expect(page.locator('.growthBanner .growthTree')).toHaveAttribute('aria-label', initial!)
  await btn('目标看板').click()
  await btn('完成筛选 3 个感兴趣的岗位').click()
  await btn('首页').click()
  await expect(tree).not.toHaveAttribute('aria-label', initial!)
  await btn('AI 助手').click()
  await btn('配置 API Key').click()
  await page.getByLabel('模型服务').selectOption('bailian')
  await page.locator('input[type=password]').fill(randomUUID())
  await btn('保存配置').click()
  await expect(page.locator('.aiLabel')).toContainText('百炼')
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0)
  await page.reload()
  await expect(tree).toHaveAttribute('aria-label', initial!)
  await btn('AI 助手').click()
  await expect(page.locator('.aiLabel')).not.toContainText('百炼')
  expect(paths).toEqual(['/api/session', '/api/session'])
})
test('浏览器注册、退出、登录，账号间配置独立', async ({ page }) => {
  const btn = (name: string) => page.getByRole('button', { name, exact: true })
  const form = async (data: ReturnType<typeof credentials>, register: boolean) => {
    await page.locator('.demoNote button').click()
    if (register) await btn('注册新账号').click()
    await page.locator('[name=username]').fill(data.username)
    await page.locator('[name=password]').fill(data.password)
    if (register) await page.locator('[name=confirm]').fill(data.password)
    await btn(register ? '注册并登录' : '登录').click()
    await expect(page.getByRole('dialog', { name: '今天，想从哪里开始？' })).toBeVisible()
    await btn('暂时跳过').click()
    await expect(page.locator('.greeting')).toContainText(data.username)
  }
  const first = credentials(),
    second = credentials()
  const logout = async () => {
    await btn('空间设置').click()
    await page.getByRole('button', { name: /退出登录/ }).click()
    await expect(page.locator('.demoNote')).toBeVisible()
  }
  await page.goto('/')
  await form(first, true)
  await btn('AI 助手').click()
  await btn('配置 API Key').click()
  await page.getByLabel('模型服务').selectOption('bailian')
  await page.locator('input[type=password]').fill(randomUUID())
  await btn('保存配置').click()
  await expect(page.locator('.aiLabel')).toContainText('百炼')
  await page.keyboard.press('Escape')
  await logout()
  await form(second, true)
  await btn('AI 助手').click()
  await expect(page.locator('.aiLabel')).not.toContainText('百炼')
  await page.keyboard.press('Escape')
  await logout()
  await form(first, false)
  await btn('AI 助手').click()
  await expect(page.locator('.aiLabel')).toContainText('百炼')
})
test('本地模型超过额度，刷新后仍返回指定提示', async ({ page }) => {
  const config = await (await page.request.get('/api/session', { headers })).json()
  test.skip(!config.providers.some((p: { id: string }) => p.id === 'local') || config.rpm > 6)
  const id = await register(page.request)
  const quota = async () =>
    (await page.request.get('/api/local-quota', { headers: { 'x-sunward': id } })).json()
  expect(await quota()).toMatchObject({ dayLeft: config.daily, minuteLeft: config.rpm })
  const post = () =>
    page.request.post('/api/chat', {
      headers: { 'x-sunward': id },
      data: { text: '明天去散步', items: [], history: [] },
    })
  for (let i = 0; i < Math.min(config.daily, config.rpm); i++) {
    const result = await post()
    expect(result.status()).toBe(200)
    expect((await result.json()).intent).toMatch(/tasks|chat/)
  }
  const used = Math.min(config.daily, config.rpm)
  const left = { dayLeft: config.daily - used, minuteLeft: config.rpm - used }
  expect(await quota()).toMatchObject(left)
  expect(await quota()).toMatchObject(left)
  const jdDenied = await page.request.post('/api/recognize-job', {
    headers: { 'x-sunward': id },
    data: { text: '公司：向晴' },
  })
  expect(jdDenied.status()).toBe(429)
  expect(await jdDenied.json()).toEqual({ message: '已超出限制' })
  const denied = await post()
  expect(denied.status()).toBe(429)
  expect(await denied.json()).toEqual({ message: '已超出限制' })
  await page.goto('/')
  await page.reload()
  await page.getByRole('button', { name: 'AI 助手', exact: true }).click()
  await page.locator('.composer textarea').fill('明天散步20分钟')
  await page.locator('.composer textarea').press('Enter')
  await expect(page.locator('.bubble.answer').last()).toHaveText('已超出限制')
  await expect(page.locator('.aiDraft')).toHaveCount(0)
})

test('模型能力随配置更新，文字和识图共用密钥，测试识图需点按钮且只发送测试图', async ({
  page: p,
  baseURL,
}) => {
  const btn = (name: string) => p.getByRole('button', { name, exact: true })
  const secret = randomUUID()
  let probes = 0
  const requests: { auth: boolean; model: string; isImage: boolean }[] = []
  // Read the code as drawn to the test canvas to emulate a provider that sees the image.
  await p.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (...args) {
      if (/^\d{6}$/.test(args[0]) && this.canvas.width === 432)
        document.documentElement.dataset.testCode = args[0]
      draw.apply(this, args)
    }
  })
  await p.route('https://dashscope.aliyuncs.com/**', async (route) => {
    const req = route.request()
    const headers = {
      'access-control-allow-origin': baseURL!,
      'access-control-allow-headers': 'authorization, content-type',
      'access-control-allow-methods': 'POST, OPTIONS',
    }
    if (req.method() === 'OPTIONS') return route.fulfill({ headers, status: 204 })
    const body = req.postDataJSON()
    const last = body.messages.at(-1).content
    const isImage = Array.isArray(last)
    requests.push({ auth: req.headers().authorization === 'Bearer ' + secret, model: body.model, isImage })
    let content = JSON.stringify({
      intent: 'tasks',
      reply: '',
      items: [{ title: '散步', category: '健康', step: '去公园' }],
    })
    if (isImage) {
      const code = await p.locator('html').getAttribute('data-test-code')
      expect(code).toMatch(/^\d{6}$/)
      expect(last[0].text).not.toContain(code)
      expect(last[1].image_url.url).toMatch(/^data:image\/png;base64,/)
      content = ++probes === 1 ? '无法读取' : code!
    }
    return route.fulfill({ headers, json: { choices: [{ message: { content } }] } })
  })
  await p.goto('/?demo=1#jobs')
  await btn('AI 识别').click()
  await expect(p.locator('.jdDrop')).toContainText('未配置 API Key')
  const shot = await p.locator('.jdDrop').screenshot()
  await p.getByLabel('上传职位截图').setInputFiles({ name: 'jd.png', mimeType: 'image/png', buffer: shot })
  await expect(p.locator('.jobService')).toContainText('浏览器本地文字识别')
  await btn('配置 API Key').click()
  const caps = p.getByRole('region', { name: '模型能力' })
  const service = p.getByLabel('模型服务')
  const key = p.locator('input[type=password]')
  await expect(caps).toContainText('仅文字')
  await expect(caps).toContainText('图片不上传')
  await service.selectOption('deepseek')
  await expect(caps).toContainText('支持图片识别')
  await p.getByLabel('模型名称').selectOption('deepseek-v4-pro')
  await expect(caps).toContainText('仅文字')
  await expect(btn('测试识图')).toHaveCount(0)
  await service.selectOption('moonshot')
  await p.getByLabel('模型名称').selectOption('kimi-k3')
  await expect(caps).toContainText('识图待验证')
  await service.selectOption('bailian')
  await expect(caps).toContainText('qwen-plus')
  await expect(caps).toContainText('qwen3-vl-plus')
  await expect(caps).toContainText('共用同一个 API Key')
  await key.fill(secret)
  expect(requests).toHaveLength(0)
  await btn('测试连接').click()
  await expect(p.getByRole('status').filter({ hasText: '文字连接成功' })).toBeVisible()
  await expect(caps).not.toContainText('识图已验证')
  await btn('测试识图').click()
  await expect(p.getByRole('alert')).toContainText('未正确读出')
  await expect(caps).not.toContainText('识图已验证')
  await btn('测试识图').click()
  await expect(caps).toContainText('识图已验证')
  await btn('保存配置').click()
  await expect(p.getByLabel('本次视觉模型')).toHaveValue('qwen3-vl-plus')
  await expect(p.locator('.jobService')).toContainText('已通过识图测试')
  await btn('配置 API Key').click()
  await expect(caps).toContainText('识图已验证')
  await key.fill(randomUUID())
  await expect(caps).not.toContainText('识图已验证')
  expect(requests).toEqual([
    { auth: true, model: 'qwen-plus', isImage: false },
    { auth: true, model: 'qwen3-vl-plus', isImage: true },
    { auth: true, model: 'qwen3-vl-plus', isImage: true },
  ])
})

test('国内平台限定，免费选项靠前，所有默认型号都能通过对应的接口提交测试', async ({ page: p, baseURL }) => {
  const btn = (name: string) => p.getByRole('button', { name, exact: true })
  const sent: string[] = []
  const key = randomUUID()
  await p.route('https://**/*', async (route) => {
    const req = route.request()
    const headers = {
      'access-control-allow-origin': baseURL!,
      'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers': 'authorization, content-type',
    }
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    const body = req.postDataJSON()
    expect(req.headers().authorization).toBe('Bearer ' + key)
    sent.push(req.url() + ' ' + body.model)
    const content = JSON.stringify({
      intent: 'tasks',
      reply: '',
      items: [{ title: '散步', category: '健康', step: '穿鞋' }],
    })
    await route.fulfill({ headers, json: { choices: [{ message: { content } }] } })
  })
  await p.goto('/?demo=1#home')
  await btn('AI 助手').click()
  await btn('配置 API Key').click()
  const providers = p.getByLabel('模型服务'),
    models = p.getByLabel('模型名称')
  const listed = await providers
    .locator('option')
    .evaluateAll((els) => els.map((o) => (o as HTMLOptionElement).value))
  expect(listed).toEqual([
    ...(listed.includes('local') ? ['local'] : []),
    'rules',
    ...platforms.map((p) => p.id),
  ])
  for (const platform of platforms) {
    await providers.selectOption(platform.id)
    await expect(models).toHaveValue(platform.model)
    const link = p.getByRole('link', { name: '获取 ' + platform.credential, exact: true })
    await expect(link).toHaveAttribute('href', keyPages[platform.id])
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(
      await models.locator('option').evaluateAll((els) => els.map((o) => (o as HTMLOptionElement).value)),
    ).toEqual(platform.models.map((m) => m.id))
    const vision = screenshotModel(platform.id, platform.model)
    if (vision) await expect(p.locator('.modelCaps')).toContainText(vision)
    await p.locator('input[type=password]').fill(key)
    await btn('测试连接').click()
    await expect(p.getByText(/文字连接成功/)).toBeVisible()
    expect(sent.at(-1)).toBe(platform.url + '/chat/completions ' + platform.model)
  }
  expect(sent).toHaveLength(platforms.length)
})

test('旧服务或不在清单的模型不再启用，用户可清除旧配置', async ({ page: p }) => {
  await register(p.request)
  const btn = (name: string) => p.getByRole('button', { name, exact: true })
  await p.goto('/')
  await btn('AI 助手').click()
  await btn('配置 API Key').click()
  await p.getByLabel('模型服务').selectOption('bailian')
  await p.locator('input[type=password]').fill(randomUUID())
  await btn('保存配置').click()
  await expect(p.getByLabel('模型服务')).toHaveCount(0)
  await p.evaluate(() => {
    const k = Object.keys(localStorage).find((k) => k.endsWith(':ai'))!
    const saved = JSON.parse(localStorage.getItem(k)!)
    localStorage.setItem(k, JSON.stringify({ ...saved, model: 'unlisted-model' }))
  })
  await p.reload()
  await btn('AI 助手').click()
  await expect(p.locator('.aiLabel')).not.toContainText('unlisted-model')
  await btn('配置 API Key').click()
  await expect(p.getByText(/旧配置不在国内模型清单/)).toBeVisible()
  await btn('移除 API Key').click()
  await btn('确认移除').click()
  await expect(p.getByLabel('模型服务')).toHaveCount(0)
  expect(await p.evaluate(() => Object.keys(localStorage).some((k) => k.endsWith(':ai')))).toBe(false)
})

test('获取密钥打开新页且不携带表单信息，切换型号时额度更新', async ({ page: p, context }) => {
  await p.setViewportSize({ width: 375, height: 812 })
  await p.goto('/?demo=1#home')
  const btn = (name: string) => p.getByRole('button', { name, exact: true })
  await btn('AI 助手').click()
  await btn('配置 API Key').click()
  const services = p.getByLabel('模型服务')
  await services.waitFor()
  if (await services.locator('[value=local]').count()) {
    await btn('查看剩余额度').click()
    await expect(p.getByRole('region', { name: '本地模型免费额度' })).toContainText('今日剩')
    await btn('刷新额度').click()
    await expect(p.getByRole('region', { name: '本地模型免费额度' })).toContainText('每分钟额度剩')
  }
  await services.selectOption('rules')
  await expect(p.locator('.credentialLabel')).toHaveCount(0)
  await services.selectOption('zhipu')
  const quota = p.getByRole('region', { name: '免费额度与限制' })
  await expect(quota).toContainText('200K')
  const key = randomUUID()
  await p.getByLabel('API Key', { exact: true }).fill(key)
  const calls: string[] = []
  await context.route('https://**/*', (r) => {
    calls.push(r.request().url())
    expect(r.request().headers().referer).toBeUndefined()
    expect(JSON.stringify(r.request().headers())).not.toContain(key)
    return r.fulfill({ body: 'simulated portal', contentType: 'text/html' })
  })
  const open = context.waitForEvent('page')
  await p.getByRole('link', { name: '获取 API Key' }).click()
  const portal = await open
  await portal.waitForLoadState()
  expect(portal.url()).toBe('https://bigmodel.cn/usercenter/proj-mgmt/apikeys')
  expect(await portal.evaluate(() => window.opener === null)).toBe(true)
  await portal.close()
  await expect(p.getByLabel('API Key', { exact: true })).toHaveValue(key)
  await p.getByLabel('模型名称').selectOption('glm-4.6v-flash')
  await expect(quota).toContainText('128K')
  await p.getByLabel('模型名称').selectOption('glm-5')
  await expect(quota).toHaveCount(0)
  await services.selectOption('modelscope')
  await expect(p.locator('input[type=password]')).toHaveValue('')
  await expect(quota).toContainText('200 魔粒')
  await expect(p.getByRole('link', { name: '获取 Access Token' })).toHaveAttribute(
    'href',
    keyPages.modelscope,
  )
  await services.selectOption('spark')
  await expect(quota).toContainText('4,096')
  await expect(p.getByRole('link', { name: '获取 APIPassword' })).toHaveAttribute('href', keyPages.spark)
  expect(calls).toEqual([keyPages.zhipu])
})
