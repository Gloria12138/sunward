import { test, expect, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { register } from './account'
const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const snapshot = async (p: Page, user: string) =>
  (await p.request.get('/api/state', { headers: { 'x-sunward': user } })).json()

test('从岗位看板和列表生成各自的技能地图，不触发额外写入或自动请求模型', async ({ page: p }) => {
  const calls: string[] = []
  p.on('request', (r) => {
    if (r.method() === 'POST') calls.push(r.url())
  })
  await p.goto('/?demo=1#jobs')
  const card = p.locator('.jobCard').filter({ hasText: '小岛协作' })
  await card.getByText('技能地图').click()
  await expect(p).toHaveURL(/#skills$/)
  await expect(p.getByLabel('从求职管理中心带入')).toHaveValue('island')
  await expect(p.getByLabel('学习目标', { exact: true })).toHaveValue(/产品经理 · 效率工具/)
  await expect(p.getByLabel('学习 用户研究')).toBeChecked()
  await expect(p.getByLabel('岗位描述或学习想法')).not.toHaveValue(/林老师/)
  await p.reload()
  await expect(p.getByLabel('学习 用户研究')).toBeChecked()
  await p.goBack()
  await btn(p, '列表').click()
  await p.locator('.jobCard').filter({ hasText: '松间科技' }).getByText('技能地图').click()
  await expect(p.getByLabel('从求职管理中心带入')).toHaveValue('pine')
  await expect(p.getByLabel('学习目标', { exact: true })).toHaveValue(/数据产品经理/)
  await expect(p.locator('.skillSteps')).toBeVisible()
  await btn(p, '返回更多功能').click()
  await btn(p, '职业技能地图').click()
  await expect(p.getByLabel('岗位描述或学习想法')).toHaveValue('')
  await expect(p.locator('.skillSteps')).toHaveCount(0)
  expect(calls).toEqual([])
})

test('JD 截图上传、粘贴、拖放和视觉模型直连，允许核对后创建学习目标', async ({ page: p, baseURL }) => {
  test.skip(process.env.TEST_AI_GATEWAY !== '1' || baseURL !== 'http://127.0.0.1:4328')
  const user = await register(p.request),
    secret = randomUUID()
  const backend: string[] = []
  const requests: { model: string; instructions: string; types: string[]; note: string; auth: boolean }[] = []
  p.on('request', (r) => {
    if (r.url().includes('/api/')) backend.push(JSON.stringify(r.headers()) + (r.postData() || ''))
  })
  await p.route('https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions', async (route) => {
    const r = route.request()
    const headers = {
      'access-control-allow-origin': baseURL!,
      'access-control-allow-headers': 'authorization, content-type',
      'access-control-allow-methods': 'POST, OPTIONS',
    }
    if (r.method() === 'OPTIONS') return route.fulfill({ headers, status: 204 })
    const body = r.postDataJSON(),
      parts = body.messages[1].content
    requests.push({
      model: body.model,
      instructions: body.messages[0].content,
      types: parts.slice(1).map((i: { image_url: { url: string } }) => i.image_url.url.slice(0, 23)),
      note: parts[0].text,
      auth: r.headers().authorization === 'Bearer ' + secret,
    })
    const answer =
      requests.length === 1
        ? {}
        : {
            role: '运营分析师',
            skills: ['SQL', 'Excel'],
            company: '不应建档',
            contact: '不应保存',
            learningGoal: '独立制作一份运营周报',
            lessons: [
              { skill: 'SQL', exercise: '用两张表计算复购率' },
              { skill: 'Excel', exercise: '制作动态透视表' },
            ],
          }
    return route.fulfill({ headers, json: { choices: [{ message: { content: JSON.stringify(answer) } }] } })
  })
  await p.goto('/#skills')
  const png = await p.locator('.jdDrop').screenshot()
  const upload = p.getByLabel('上传职位截图')
  await upload.setInputFiles({ name: 'job1.png', mimeType: 'image/png', buffer: png })
  const photos = p.locator('.jdPhotos img')
  await expect(photos).toHaveCount(1)
  await expect(btn(p, '识别截图并生成技能地图')).toBeEnabled()
  await p.getByLabel(/岗位文字或补充说明/).focus()
  for (const event of ['paste', 'drop', 'paste']) {
    await p.evaluate(
      ({ image, event }) => {
        const dt = new DataTransfer()
        const buffer = Uint8Array.from(atob(image), (c) => c.charCodeAt(0))
        dt.items.add(new File([buffer], 'more.png', { type: 'image/png' }))
        if (event === 'paste')
          document.activeElement!.dispatchEvent(
            new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }),
          )
        else
          document
            .querySelector('.jdDrop')!
            .dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }))
      },
      { image: png.toString('base64'), event },
    )
    if (event === 'drop') await expect(photos).toHaveCount(3)
    else await expect(photos.nth(1)).toBeVisible()
  }
  await expect(p.getByRole('alert')).toContainText('最多附 3 张')
  await btn(p, '移除截图 2').click()
  await expect(photos).toHaveCount(2)
  await btn(p, '配置 API Key').click()
  await p.getByLabel('模型服务').selectOption('bailian')
  await p.locator('input[type=password]').fill(secret)
  await btn(p, '保存配置').click()
  await p.getByLabel('本次视觉模型').selectOption('qwen3-vl-flash')
  expect(requests).toHaveLength(0)
  await btn(p, '识别截图并生成技能地图').click()
  await expect(p.getByRole('alert')).toContainText('没有读到')
  expect(requests[0].note).toBe('识别此招聘截图')
  await p.getByLabel(/岗位文字或补充说明/).fill('重点练习复购分析')
  await expect(photos).toHaveCount(2)
  await btn(p, '识别截图并生成技能地图').click()
  const goal = p.getByLabel('学习目标', { exact: true })
  await expect(goal).toHaveValue('独立制作一份运营周报')
  expect(requests).toHaveLength(2)
  expect(requests[1]).toMatchObject({
    model: 'qwen3-vl-flash',
    auth: true,
    note: '重点练习复购分析',
    types: ['data:image/jpeg;base64,', 'data:image/jpeg;base64,'],
  })
  expect(requests[1].instructions).toContain('learningGoal')
  await expect(photos).toHaveCount(0)
  await expect(p.getByLabel('练习 1', { exact: true })).toHaveValue('用两张表计算复购率')
  expect((await snapshot(p, user)).tasks).toHaveLength(0)
  await goal.fill('一周掌握运营报表')
  await btn(p, '创建学习目标和 2 项任务').click()
  await expect(p.locator('.goalBoard.selectedGoal')).toContainText('一周掌握运营报表')
  const saved = await snapshot(p, user)
  expect(saved.tasks).toHaveLength(2)
  expect(saved.tasks[1].next).toBe('制作动态透视表')
  expect(saved.jobs).toHaveLength(0)
  for (const s of [secret, 'data:image/', '重点练习复购分析', '不应保存'])
    expect(backend.join('')).not.toContain(s)
})

test('默认设置下只粘贴截图，技能地图和岗位识别均可提交，截图不上传', async ({ page: p }) => {
  test.setTimeout(65000)
  const paste = async (png: Buffer, target = 'body') =>
    p.evaluate(
      ({ image, target }) => {
        const dt = new DataTransfer()
        const buf = Uint8Array.from(atob(image), (c) => c.charCodeAt(0))
        dt.items.add(new File([buf], 'JD.png', { type: 'image/png' }))
        document
          .querySelector(target)!
          .dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }))
      },
      { image: png.toString('base64'), target },
    )
  const fixture = await p.context().newPage()
  await fixture.setViewportSize({ width: 620, height: 460 })
  await fixture.setContent(
    '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><body style="font:24px/1.7 PingFang SC,sans-serif; padding:24px;color:#182537"><strong style="font-size:32px">数据分析师　18-25K</strong><p>公司：青禾科技<br>地点：杭州　　3-5年　　本科</p><b>岗位职责</b><br>使用 SQL 进行数据分析，制作运营周报。<br>使用 Python 清洗数据。<br><b>任职要求</b><br>熟练使用 Excel 和数据透视表。</body></html>',
  )
  await fixture.evaluate(() => document.fonts.ready)
  const shot = await fixture.screenshot()
  await fixture.close()
  const calls: string[] = []
  p.on('request', (r) => {
    if (r.method() === 'POST') calls.push(r.url())
  })
  await p.goto('/?demo=1#skills')
  await p.locator('.jdDrop').waitFor()
  await paste(shot)
  await expect(p.getByAltText('招聘截图 1')).toBeVisible()
  await expect(p.locator('.skillLayout textarea').first()).toHaveValue('')
  await btn(p, '识别截图并生成技能地图').click()
  await expect(p.getByLabel('学习 SQL', { exact: true })).toBeChecked({ timeout: 24000 })
  await p.goto('/?demo=1#jobs')
  await btn(p, 'AI 识别').click()
  await p.locator('.jdImport textarea').waitFor()
  await paste(shot, '.jdImport textarea')
  await expect(p.getByAltText('招聘截图 1')).toBeVisible()
  await expect(p.locator('.jdImport textarea')).toHaveValue('')
  await btn(p, '开始识别').click()
  await expect(p.getByLabel('薪资范围', { exact: true })).toHaveValue(/18-25K/, { timeout: 24000 })
  expect(calls).toEqual([])
})
