import { test, expect, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { register, submit } from './account'
import { empty, today, every, offset } from '../../shared/domain'
import { rounds, type Job } from '../../shared/life'
import { newRound } from '../../shared/jobs'
const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const state = async (page: Page, id: string) =>
  (await page.request.get('/api/state', { headers: { 'x-sunward': id } })).json()
test('固定和取消只影响更多功能，刷新保留，切换账号隔离', async ({ page: p }) => {
  await register(p.request)
  await p.goto('/#more')
  await expect(p.locator('nav .pinTool')).toHaveCount(0)
  await expect(p.locator('.toolSlot .pinTool')).toHaveCount(11)
  await btn(p, '固定到侧栏 定时任务').click()
  await btn(p, '固定到侧栏 求职管理中心').click()
  await expect(p).toHaveURL(/#more$/)
  await p.reload()
  await expect(p.locator('nav .pinnedRow .navItem')).toHaveText(['定时任务', '求职管理中心'])
  await p.locator('nav').getByText('求职管理中心').click()
  await expect(p.locator('nav .active')).toHaveText('求职管理中心')
  await btn(p, '取消固定 求职管理中心').click()
  await expect(p.locator('nav .active')).toHaveText('更多功能')
  await btn(p, '更多功能').click()
  await p.locator('.toolSlot').getByLabel('取消固定 定时任务').click()
  await expect(p.locator('nav .navItem')).toHaveText(['首页', '目标看板', '成长轨迹', '更多功能'])
  await btn(p, '固定到侧栏 轻松一下').click()
  await register(p.request)
  await p.reload()
  await expect(p.locator('.toolSlot')).toHaveCount(11)
  await expect(p.locator('nav .pinnedRow')).toHaveCount(0)
})
test('目标完成会暂停计划、写入成就，重试不重复，撤销一起恢复', async ({ page: p }) => {
  const user = await register(p.request)
  const d = { ...empty(today(), 3, 'g3'), name: '快走半小时', days: every, minutes: 30 }
  expect((await submit(p.request, user, 'create', { items: [d] })).ok()).toBeTruthy()
  await p.goto('/#board')
  const complete = btn(p, '确认完成目标 健康生活')
  await complete.click()
  await p.getByLabel('给自己的成就留言').fill('体力进步了')
  await btn(p, '完成并归档').click()
  await expect(complete).toHaveCount(0)
  const after = await state(p, user)
  expect(after.wins).toHaveLength(1)
  expect(after.wins[0].body).toContain('体力进步了')
  expect(after.plans[0].paused).toBe(true)
  expect(after.tasks[0].status).toBe(0)
  expect((await submit(p.request, user, 'completeGoal', { id: 'g3', note: '' })).status()).toBe(409)
  await btn(p, '撤销').click()
  await expect(complete).toBeVisible()
  const restored = await state(p, user)
  expect(restored.plans[0].paused).toBe(false)
  expect(restored.wins).toHaveLength(0)
  const key = randomUUID()
  for (let i = 0; i < 2; i++)
    expect(
      (await submit(p.request, user, 'completeGoal', { id: 'g3', note: '再次完成' }, key)).ok(),
    ).toBeTruthy()
  await p.goto('/#wins')
  await p.reload()
  await expect(p.getByText('完成目标 · 健康生活', { exact: true })).toHaveCount(1)
  const archived = (await state(p, user)).goals.find((g: { id: string }) => g.id === 'g3')
  expect(archived.completedOn).toBe(today())
  expect((await submit(p.request, user, 'goal', { ...archived, archived: false })).ok()).toBeTruthy()
  expect((await submit(p.request, user, 'completeGoal', { id: 'g3', note: '' })).ok()).toBeTruthy()
  expect((await state(p, user)).wins).toHaveLength(1)
})
test('四轮面试编辑、首页和跟进日期联动，错误时间及重复轮次无法提交', async ({ page: p }) => {
  const user = await register(p.request),
    d = today()
  await p.goto('/#jobs')
  await btn(p, '新增岗位').click()
  await p.getByLabel('公司名称').fill('青禾科技')
  await p.getByLabel('岗位名称').fill('产品经理')
  await p.getByLabel('求职阶段').selectOption('2')
  await p.getByLabel('投递日期').fill(offset(d, -4))
  for (let i = 0; i < 4; i++) {
    await btn(p, rounds[i]).click()
    await p.getByLabel('面试日期').fill(offset(d, i + 1))
    await p.getByLabel('面试时间').fill('10:30')
    await p.getByLabel('本轮笔记').fill('笔记' + i)
  }
  await btn(p, '保存岗位').click()
  const open = btn(p, '编辑面试安排 青禾科技')
  await expect(open).toContainText('HR 面')
  await p.reload()
  await open.click()
  await expect(p.getByLabel('本轮笔记')).toHaveValue('笔记0')
  await p.getByLabel('本轮进展').selectOption('已取消')
  await btn(p, '二轮').click()
  await p.getByLabel('面试时间').fill('16:10')
  await btn(p, '保存岗位').click()
  await expect(open).toContainText('16:10')
  await btn(p, '首页').click()
  await expect(p.locator('.nextRow').filter({ hasText: '二轮面试' })).toContainText('16:10')
  await p.goto('/#jobs')
  await btn(p, '创建跟进任务').click()
  await expect(p.getByLabel('任务名称')).toHaveValue('二轮面试 · 青禾科技 产品经理')
  await expect(p.locator('input[type=time]').first()).toHaveValue('16:10')
  const job: Job = (await state(p, user)).jobs[0]
  expect(job.interviews).toHaveLength(4)
  const slot = { ...newRound(0), day: d }
  for (const interviews of [
    [slot, slot],
    [{ ...slot, day: '2027-02-29' }],
    [{ ...slot, day: '', time: '11:30' }],
    [{ ...slot, day: offset(d, -8) }],
  ]) {
    expect((await submit(p.request, user, 'job', { ...job, interviews })).status()).toBe(400)
  }
})
test('多模态截图直连，返回结果仅填入草稿，修改和确认后才写入', async ({ page: p, baseURL }) => {
  test.skip(process.env.TEST_AI_GATEWAY !== '1' || baseURL !== 'http://127.0.0.1:4328')
  const user = await register(p.request)
  const secret = randomUUID(),
    bodies: string[] = []
  let transmitted = false
  p.on('request', (r) => {
    if (r.url().includes('/api/')) bodies.push(JSON.stringify(r.headers()) + (r.postData() || ''))
  })
  await p.route('https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions', async (route) => {
    const req = route.request(),
      headers = {
        'access-control-allow-origin': baseURL!,
        'access-control-allow-headers': 'authorization, content-type',
        'access-control-allow-methods': 'POST, OPTIONS',
      }
    if (req.method() === 'OPTIONS') return route.fulfill({ headers, status: 204 })
    const body = req.postDataJSON(),
      parts = body.messages[1].content
    expect(req.headers().authorization).toBe('Bearer ' + secret)
    expect(parts[0].text).toBe('补充两面时间')
    expect(parts[1].image_url.url).toMatch(/^data:image\/jpeg;base64,/)
    expect(body.model).toBe('qwen3-vl-flash')
    transmitted = true
    const result = {
      id: 'overwrite',
      stage: 5,
      company: '青禾科技',
      role: '高级产品经理',
      place: '杭州',
      salary: '18-24K·14薪',
      skills: ['SQL', '分析'],
      education: '本科',
      experience: '3-5年',
      source: 'BOSS直聘',
      scale: '100-499人',
      description: '梳理用户需求',
      link: 'javascript:alert(1)',
      interviews: [{ round: 1, day: offset(today(), 3), time: '14:00' }],
    }
    return route.fulfill({ headers, json: { choices: [{ message: { content: JSON.stringify(result) } }] } })
  })
  await p.goto('/#jobs')
  const shot = p.locator('.lifeIntro')
  const screenshot = await shot.screenshot()
  await btn(p, 'AI 识别').click()
  await p
    .getByLabel('上传职位截图')
    .setInputFiles({ name: 'jd.png', mimeType: 'image/png', buffer: screenshot })
  await expect(p.getByAltText('招聘截图 1')).toBeVisible()
  await expect(btn(p, '开始识别')).toBeEnabled()
  await btn(p, '配置 API Key').click()
  await p.getByLabel('模型服务').selectOption('bailian')
  await p.locator('input[type=password]').fill(secret)
  await btn(p, '保存配置').click()
  await p.getByLabel('本次视觉模型').selectOption('qwen3-vl-flash')
  await p.getByLabel('岗位文字或补充说明').fill('补充两面时间')
  await btn(p, '开始识别').click()
  await expect(p.getByLabel('公司名称')).toHaveValue('青禾科技')
  expect(transmitted).toBeTruthy()
  expect((await state(p, user)).jobs).toHaveLength(0)
  await expect(p.getByLabel('技能标签')).toHaveValue('SQL、分析')
  await expect(p.getByLabel('招聘链接')).toHaveValue('')
  await p.getByLabel('岗位名称').fill('产品经理')
  await btn(p, '保存岗位').click()
  await expect(p.locator('.jobName')).toContainText('产品经理')
  const saved = (await state(p, user)).jobs[0]
  expect(saved.stage).toBe(2)
  expect(saved.id).not.toBe('overwrite')
  expect(saved.scale).toBe('100-499人')
  expect(saved.interviews[0].round).toBe(1)
  expect(bodies.join('')).not.toContain(secret)
  expect(bodies.join('')).not.toContain('data:image/')
})
