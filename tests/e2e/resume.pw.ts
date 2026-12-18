import { test, expect, type Page } from '@playwright/test'
import { register, submit } from './account'
const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const field = (p: Page, name: string) => p.getByLabel(name, { exact: true })
test('体验空间从成长轨迹带入证据，JD 生成独立版本，手动同步并保留母版', async ({ page: p }) => {
  const writes: string[] = []
  p.on('request', (r) => {
    if (r.method() === 'POST' || r.url().includes('api/resumes')) writes.push(r.url())
  })
  await p.goto('/?demo=1#growth')
  await p.locator('.storyRow').filter({ hasText: '练习 SQL 表连接' }).getByText('用于简历').first().click()
  await btn(p, '插入简历（1）').click()
  await expect(field(p, '项目与学习成果正文')).toHaveValue(/inactive-customers/)
  await btn(p, '保存版本').click()
  await p.locator('.cvSideLinks').getByText('求职管理中心').click()
  const card = p.locator('.jobCard').filter({ hasText: '小岛协作' }).first()
  await card.getByText('定制简历').click()
  await expect(field(p, '岗位描述 JD')).toHaveValue(/新手引导/)
  await btn(p, '生成岗位版').click()
  await expect(field(p, '简历版本名')).toHaveValue(/小岛协作/)
  await field(p, '姓名').fill('独立版本')
  await btn(p, '保存版本').click()
  await btn(p, '设为投递简历').click()
  await btn(p, '确认更新').click()
  await p.locator('.cvSideLinks').getByText('求职管理中心').click()
  await expect(card.locator('.jobResumeName')).toContainText('小岛协作')
  await card.getByText('定制简历').click()
  await expect(field(p, '姓名')).toHaveValue('独立版本')
  await p.locator('.cvFiles').click()
  await p.locator('.cvOpen').filter({ hasText: '产品经理 · 通用版' }).click()
  await expect(field(p, '姓名')).toHaveValue('林小禾')
  await p.reload()
  await expect(field(p, '项目与学习成果正文')).toHaveCount(0)
  await expect(field(p, '姓名')).toHaveValue('林小禾')
  expect(writes).toEqual([])
})
test('登录后草稿和保存的简历隔离，拒绝跨账号读取、旧版覆盖和越权删除', async ({ page: p }) => {
  const first = await register(p.request)
  await p.goto('/#more')
  await btn(p, 'AI 简历工作室').click()
  await field(p, '姓名').fill('个人草稿')
  await field(p, '工作经历正文').fill('负责订单履约模块设计和验收。')
  await expect
    .poll(() => p.evaluate(() => Object.keys(localStorage).find((k) => k.endsWith(':draft:resume-studio'))))
    .toBeTruthy()
  await p.waitForTimeout(150)
  expect(JSON.stringify(await p.context().storageState())).not.toContain('个人草稿')
  await p.reload()
  await expect(field(p, '姓名')).toHaveValue('个人草稿')
  await btn(p, '保存版本').click()
  await expect(p.locator('.cvInfo')).toContainText('已保存')
  await p.reload()
  await expect(field(p, '工作经历正文')).toHaveValue('负责订单履约模块设计和验收。')
  const list = (id: string) => p.request.get('/api/resumes', { headers: { 'x-sunward': id } })
  const [saved] = await (await list(first)).json()
  expect(saved.person).toBe('个人草稿')
  expect((await submit(p.request, first, 'resumes', { ...saved, version: 0 })).status()).toBe(409)
  const state = await p.request.get('/api/state', { headers: { 'x-sunward': first } })
  expect(await state.text()).not.toContain('个人草稿')
  const second = await register(p.request)
  expect((await list(first)).status()).toBe(401)
  expect(await (await list(second)).json()).toEqual([])
  expect((await submit(p.request, second, 'resumes/delete', saved)).status()).toBe(409)
  await p.reload()
  await expect(field(p, '姓名')).toHaveValue('')
})
test('手机上导出真实多页 PDF、可编辑 Word，重导入保留中英文内容', async ({ page: p }) => {
  await p.setViewportSize({ width: 375, height: 812 })
  await p.goto('/?demo=1#resume')
  await expect(field(p, '姓名')).toHaveValue('林小禾')
  await field(p, '项目经历正文').fill('完成 SQL 练习并核对数据。\n'.repeat(70) + '最后一行交付成果')
  await btn(p, '预览与导出').click()
  const canvas = p.locator('.cvPreview canvas')
  await expect(canvas).toBeVisible({ timeout: 12000 })
  await expect
    .poll(() =>
      canvas.evaluate((el) => {
        const c = el as HTMLCanvasElement
        const pix = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
        return c.height > c.width && pix.some((value, i) => i % 4 === 0 && value < 150 && pix[i + 3] === 255)
      }),
    )
    .toBe(true)
  await btn(p, '下一页').click()
  await expect(p.locator('.cvExportBar')).toContainText('2 /')
  const paths: string[] = []
  for (const fmt of ['PDF', 'Word']) {
    const w = p.waitForEvent('download')
    await btn(p, '导出 ' + fmt).click()
    const f = await w
    const file = test.info().outputPath(f.suggestedFilename())
    await f.saveAs(file)
    paths.push(file)
  }
  await p.keyboard.press('Escape')
  for (const file of paths) {
    await btn(p, '导入简历').click()
    await field(p, '上传已有简历').setInputFiles(file)
    await expect(p.getByRole('dialog')).toHaveCount(0)
    await expect(field(p, '姓名')).toHaveValue('林小禾')
    await expect(field(p, '项目经历正文')).toHaveValue(/完成 SQL 练习[\s\S]*最后一行交付成果/)
    expect(await p.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
  }
})
test('确认后仅发送选中经历与脱敏 JD，采纳前不更改原文，拒绝虚构指标', async ({ page: p, baseURL }) => {
  let calls = 0
  await p.route('https://api.deepseek.com/**', async (r) => {
    const headers = {
      'access-control-allow-origin': baseURL!,
      'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers': 'authorization, content-type',
    }
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers })
    const body = r.request().postDataJSON()
    const input = JSON.parse(body.messages[1].content)
    expect(JSON.stringify(input)).not.toMatch(/林小禾|xiaohe@example|13812345678|不可发送/)
    const original = input.lines.find((l: { text: string }) => l.text.includes('和 12'))
    const other = input.lines.find((l: { text: string }) => l.text.includes('负责团队'))
    const content = JSON.stringify({
      summary: '优先展示用户研究',
      edits: [
        { id: original.id, text: '访谈 12 位管理员，推动邀请流程从 5 步精简至 3 步。', why: '突出用户访谈' },
        { id: other.id, text: '将转化率提升 50%', why: '没有证据' },
      ],
    })
    calls++
    return r.fulfill({ headers, json: { choices: [{ message: { content } }] } })
  })
  await p.goto('/?demo=1#resume')
  const input = field(p, '岗位描述 JD')
  await input.fill('熟悉用户访谈，联系人 13812345678')
  await field(p, '个人优势正文').fill('不可发送，含联系方式 xiaohe@example.com')
  await btn(p, '按岗位 AI 优化').click()
  await btn(p, '配置 API Key').click()
  await p.getByLabel('模型服务').selectOption('deepseek')
  await p.locator('input[type=password]').fill('dummy-credential')
  await btn(p, '保存配置').click()
  await expect(p.locator('.cvPrivacy')).toContainText('DeepSeek')
  expect(calls).toBe(0)
  await btn(p, '确认发送并优化').click()
  await expect(p.locator('.cvWarn')).toContainText('已拦下 1 条')
  expect(calls).toBe(1)
  await expect(p.locator('.cvPaper textarea').nth(2)).toHaveValue(/团队管理员/)
  await p.getByText('已核实，采纳此条').click()
  await btn(p, '生成岗位版（1）').click()
  await expect(field(p, '工作经历正文')).toHaveValue(/访谈 12 位管理员/)
  await expect(field(p, '工作经历正文')).not.toHaveValue(/50%/)
})
