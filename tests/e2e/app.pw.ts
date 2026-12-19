import { register, submit } from './account'
import { empty } from '../../shared/domain'
import { test, expect } from '@playwright/test'
test.beforeEach(async ({ page }, info) => {
  if (/持久化|刷新后恢复|跨日任务|按完成时间|目标展开选择/.test(info.title)) {
    const id = await register(page.request)
    if (/刷新后恢复|按完成时间/.test(info.title)) {
      const items = Array.from({ length: 5 }, (_, n) => ({
        ...empty(undefined, n, 'g' + n),
        name: n ? '任务' + n : '筛选 3 个感兴趣的岗位',
      }))
      expect((await submit(page.request, id, 'create', { items })).ok()).toBeTruthy()
    }
  }
  await page.goto('/#board')
  await expect(page.getByRole('heading', { name: '目标看板' })).toBeVisible()
})
test('看板、报告、拖动与撤销', async ({ page }) => {
  const btn = (name: string) => page.getByRole('button', { name, exact: true })
  await btn('练习 SQL 表连接').click()
  await expect(page.getByLabel('学到了什么？')).toHaveValue(/左连接/)
  await btn('保存报告').click()
  await expect(page.locator('.snack')).toContainText('已交付')
  await btn('完成筛选 3 个感兴趣的岗位').click()
  await expect(page.locator('#goal-g0 .groupProgress')).toContainText('6 / 8 完成')
  await btn('撤销').click()
  await expect(page.locator('#goal-g0 .groupProgress')).toContainText('5 / 8 完成')
  const job = page.getByRole('region', { name: '准备产品岗求职' })
  await job
    .getByText('筛选 3 个感兴趣的岗位', { exact: true })
    .dragTo(job.getByRole('region', { name: '进行中' }), { steps: 15 })
  await expect(job.getByRole('region', { name: '进行中' })).toContainText('筛选')
  await expect(page.locator('.snack')).toContainText('已移至进行中')
  // dnd-kit suppresses document clicks for 50 ms after dropping a card.
  await btn('撤销').click({ delay: 80 })
  await expect(job.getByRole('region', { name: '待开始' })).toContainText('筛选')
  await btn('只看一件').click()
  await expect(page.getByText('记下这一小步')).toBeVisible()
})
test('手动建卡、持久化与删除', async ({ page }) => {
  const name = '整理项目笔记 ' + Date.now()
  await page.getByTitle('新建任务（N）').click()
  await page.getByPlaceholder('想做点什么？').fill(name)
  await expect(page.getByLabel('关联目标')).toHaveValue('')
  await page.getByRole('button', { name: '创建任务', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByLabel('关联目标').selectOption('g1')
  await page.getByPlaceholder('想做点什么？').press('Enter')
  await expect(page.getByText(name, { exact: true })).toBeVisible()
  await page.reload()
  await page.getByText(name, { exact: true }).click()
  await page.getByRole('button', { name: '移除任务' }).click()
  await expect(page.getByText(name, { exact: true })).toHaveCount(0)
})
test('模型对话、调整、确认和计划', async ({ page }) => {
  const rnd = String(Date.now()).slice(-4)
  await page.getByText('AI 助手', { exact: true }).click()
  const input = page.locator('.composer textarea')
  await input.fill('从明天起，每天晚上七点健身一小时')
  await input.press('Enter')
  await expect(page.locator('.aiDraft')).toContainText('19:00', { timeout: 29000 })
  await expect(page.locator('.aiDraft')).toContainText('60 分钟')
  await input.fill('健身改成周一三五，其他不变')
  await input.press('Enter')
  await expect(page.locator('.aiDraft')).toContainText('每周一、三、五', { timeout: 26000 })
  await page.getByLabel('编辑这项').click()
  const title = page.getByPlaceholder('想做点什么？')
  await title.fill('健身 ' + rnd)
  await page.getByText('更新预览', { exact: true }).click()
  await page.getByText('确认创建 1 项').click()
  await expect(page.getByText('健身 ' + rnd, { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '撤销', exact: true }).click()
  await expect(page.getByText('健身 ' + rnd, { exact: true })).toHaveCount(0)
})
test('窄屏不溢出且目标与表单可达', async ({ page }) => {
  for (const width of [320, 375, 768, 1024]) {
    await page.setViewportSize({ width, height: 820 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
  await page.setViewportSize({ width: 375, height: 810 })
  await page.getByText('我的目标', { exact: true }).filter({ visible: true }).click()
  await page.getByRole('dialog').getByText('恢复运动习惯').click()
  await expect(page.getByText('去公园走走', { exact: true }).first()).toBeVisible()
  await page.getByTitle('新建任务（N）').click()
  await expect(page.getByLabel('任务名称')).toBeVisible()
})

test('白色目标看板、侧栏定位、拖动排序和刷新后恢复', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  const headings = page.locator('.goalBoard .groupName')
  const labels = page.locator('.sidebar .goalButton div span')
  const original = await labels.allTextContents()
  expect(original.length).toBeGreaterThanOrEqual(5)
  await expect(headings).toHaveText(original)
  await expect(page.locator('.goalBoard').first()).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(page.locator('.goalBoard .lane')).toHaveCount(original.length * 3)
  await labels.last().click()
  await expect(headings.last()).toBeInViewport()
  await expect(headings).toHaveText(original)
  const grips = page.locator('.sidebar .grip')
  await grips.nth(0).dragTo(grips.nth(2), { steps: 20 })
  const updated = [original[1], original[2], original[0], ...original.slice(3)]
  await expect(page.locator('.snack')).toContainText('目标顺序已保存')
  await expect(labels).toHaveText(updated)
  await expect(headings).toHaveText(updated)
  await page.reload()
  await expect(headings).toHaveText(updated)
  await labels.nth(2).dragTo(labels.nth(0), { steps: 20 })
  await expect(page.locator('.snack')).toContainText('目标顺序已保存')
  await expect(labels).toHaveText(original)
  await expect(headings).toHaveText(original)
})
test('空目标、编辑、跨日任务、删除确认和撤销关联', async ({ page }) => {
  const id = Date.now()
  const name = '周末计划 ' + id,
    renamed = '认真生活 ' + id,
    task = '去看画展 ' + id
  const btn = (name: string) => page.getByRole('button', { name, exact: true })
  const group = (name: string) => page.getByRole('region', { name, exact: true })
  await btn('新增目标').click()
  await page.getByLabel('目标名称').fill(name)
  await btn('保存目标').click()
  await expect(group(name).locator('.lane')).toHaveCount(0)
  await btn('展开目标 ' + name).click()
  await expect(group(name).locator('.lane')).toHaveCount(3)
  await btn('折叠目标 ' + name).click()
  await page.locator('.sidebar .goalButton').getByText(name, { exact: true }).click()
  await expect(group(name).locator('.lane')).toHaveCount(3)
  await expect(group(name)).toBeInViewport()
  await btn('管理目标 ' + name).click()
  await page.getByRole('menuitem', { name: '编辑目标' }).click()
  await page.getByLabel('目标名称').fill(renamed)
  await page.getByLabel('怎么知道自己在进步？').fill('每周看一次展览')
  await btn('保存目标').click()
  await expect(group(renamed)).toContainText('每周看一次展览')
  await group(renamed).getByRole('button', { name: '添加任务', exact: true }).click()
  await expect(page.getByLabel('关联目标').locator('option:checked')).toHaveText(renamed)
  await page.getByLabel('任务名称').fill(task)
  await page.getByLabel('计划日期').fill('2098-08-07')
  await btn('创建任务').click()
  await expect(group(renamed)).toContainText(task)
  await page.reload()
  await expect(group(renamed)).toContainText(task)
  await expect(btn('按日查看')).toHaveCount(0)
  await btn('折叠目标 ' + renamed).click()
  await expect(btn(task)).toHaveCount(0)
  await page.locator('.sidebar .goalButton').getByText(renamed, { exact: true }).click()
  await expect(btn(task)).toBeVisible()
  await btn('删除目标 ' + renamed).click()
  await btn('取消').click()
  await expect(group(renamed)).toBeVisible()
  await btn('删除目标 ' + renamed).click()
  await expect(btn('转移并删除')).toBeDisabled()
  await page.getByLabel('转移到').selectOption('g4')
  await btn('转移并删除').click()
  await expect(group(renamed)).toHaveCount(0)
  await expect(group('生活与关系')).toContainText(task)
  await btn('撤销').click()
  await expect(group(renamed)).toContainText(task)
  await btn(task).click()
  await btn('移除任务').click()
  await expect(btn(task)).toHaveCount(0)
  await btn('删除目标 ' + renamed).click()
  await btn('确认删除').click()
  await expect(group(renamed)).toHaveCount(0)
})

test('键盘调整目标顺序与撤销', async ({ page }) => {
  const headings = page.locator('.goalBoard .groupName')
  const original = await headings.allTextContents()
  const first = page.locator('.sidebar .grip').first()
  await first.focus()
  // dnd-kit attaches its keyboard listener asynchronously after keydown.
  await first.press('Space', { delay: 80 })
  await expect(first).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.sidebar [role=status]')).toContainText('移到第 1 位')
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('.sidebar [role=status]')).toContainText('移到第 2 位')
  await page.keyboard.press('Space')
  await expect(page.locator('.snack')).toContainText('目标顺序已保存')
  await expect(headings).toHaveText([original[1], original[0], ...original.slice(2)])
  await page.getByRole('button', { name: '撤销', exact: true }).click()
  await expect(headings).toHaveText(original)
})
test('时钟更新、日常计划仅配置定时任务和必选关联目标', async ({ page }) => {
  await expect(page.locator('.hero,.metrics,.liveClock')).toHaveCount(0)
  await page.getByRole('button', { name: '首页', exact: true }).click()
  const clock = page.locator('.liveClock b')
  await expect(clock).toHaveText(/^\d{2}:\d{2}:\d{2}$/)
  const initial = await clock.innerText()
  await expect(clock).not.toHaveText(initial)
  await expect(page.getByText('按日查看')).toHaveCount(0)
  await page.getByRole('button', { name: '更多功能', exact: true }).click()
  await page.getByRole('button', { name: '定时任务', exact: true }).click()
  await expect(page.getByText('接下来的一周')).toHaveCount(0)
  await expect(page.getByText('已跳过的日常')).toHaveCount(0)
  await expect(page.getByText('去公园走走', { exact: true }).first()).toBeVisible()
  await page.getByTitle('新建定时任务（N）').click()
  await expect(page.getByLabel('关联目标')).toHaveValue('g3')
  await expect(page.getByLabel('关联目标')).toHaveAttribute('required', '')
  await expect(page.getByLabel('重复频率').locator('option[value=n]')).toHaveCount(0)
  await expect(page.getByText('暂不关联')).toHaveCount(0)
  const title = '新建定时任务测试 ' + Date.now()
  await page.getByLabel('任务名称').fill(title)
  await page.getByRole('button', { name: '创建计划', exact: true }).click()
  await expect(page.locator('.planList')).toContainText(title)
  await page.getByRole('button', { name: '目标看板', exact: true }).click()
  await expect(page.getByRole('region', { name: '恢复运动习惯' })).toContainText(title)
  await page.getByRole('button', { name: '撤销', exact: true }).click()
  await expect(page.getByText(title, { exact: true })).toHaveCount(0)
})

test('AI 草稿缺少匹配目标时须先完成关联', async ({ page }) => {
  await page.route('**/api/session', async (route) => {
    const response = await route.fetch()
    const config = await response.json()
    await route.fulfill({
      response,
      json: { ...config, providers: config.providers.filter((p: { id: string }) => p.id === 'rules') },
    })
  })
  const id = await register(page.request)
  await submit(page.request, id, 'deleteGoal', { id: 'g3' })
  await page.reload()
  const btn = (name: string) => page.getByRole('button', { name, exact: true })
  const goal = '散步习惯 ' + Date.now()
  await btn('AI 助手').click()
  await page.locator('.composer textarea').fill('明天下午四点去公园散步二十分钟')
  await page.locator('.composer textarea').press('Enter')
  await expect(btn('确认创建 1 项')).toBeEnabled({ timeout: 26000 })
  await expect(page.locator('.aiDraft.missingGoal')).toContainText('请先绑定目标')
  await btn('确认创建 1 项').click()
  await expect(btn('选择或新建目标')).toBeFocused()
  await btn('选择或新建目标').click()
  await expect(page.getByLabel('关联目标')).toBeFocused()
  await page.getByLabel('新目标名称').fill(goal)
  await btn('新建并关联').click()
  await expect(page.getByLabel('关联目标').locator('option:checked')).toHaveText(goal)
  await btn('更新预览').click()
  await expect(page.locator('.draftSummary, .missingGoal')).toHaveCount(0)
  await expect(btn('确认创建 1 项')).toBeEnabled()
  await btn('确认创建 1 项').click()
  const group = page.getByRole('region', { name: goal, exact: true })
  await expect(group.locator('.slip')).toHaveCount(1)
  await btn('撤销').click()
  await expect(group.locator('.slip')).toHaveCount(0)
  await btn('删除目标 ' + goal).click()
  await btn('确认删除').click()
  await expect(group).toHaveCount(0)
})

test('手机上确认创建会定位到未绑定草稿，补齐前整批都不提交', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const id = await register(page.request)
  await submit(page.request, id, 'deleteGoal', { id: 'g4' })
  await page.route('**/api/session', async (route) => {
    const response = await route.fetch()
    const config = await response.json()
    await route.fulfill({
      response,
      json: { ...config, providers: config.providers.filter((p: { id: string }) => p.id === 'rules') },
    })
  })
  await page.reload()
  const btn = (name: string) => page.getByRole('button', { name, exact: true })
  const writes: string[] = []
  page.on('request', (req) => {
    if (req.method() === 'POST' && req.url().endsWith('/api/create')) writes.push(req.url())
  })
  await btn('AI 助手').click()
  const input = page.locator('.composer textarea')
  await input.fill(
    '创建几个任务：开发游戏原型、Steam EA版商店页文案撰写、开发存档界面、测试项目功能、准备项目说明、调整网站样式、项目开发过程自媒体分享选题规划、第一个技术分享视频脚本录制、整理项目反馈、更新产品介绍、优化网站性能、发布项目日志',
  )
  await input.press('Enter')
  const confirm = btn('确认创建 12 项')
  const cards = page.locator('.aiDraft')
  const missing = page.locator('.aiDraft.missingGoal')
  const summary = page.locator('.draftSummary')
  await expect(confirm).toBeEnabled()
  await expect(cards).toHaveCount(12)
  await expect(missing.locator('strong')).toHaveText([
    'Steam EA版商店页文案撰写',
    '第一个技术分享视频脚本录制',
  ])
  await expect(summary).toContainText('还有 2 项未绑定目标')
  await expect(cards.nth(1)).not.toBeInViewport()
  await confirm.click()
  for (const i of [1, 7]) {
    const card = cards.nth(i)
    const action = card.getByRole('button', { name: '选择或新建目标' })
    await expect(action).toBeFocused()
    await expect(action).toBeInViewport({ ratio: 1 })
    await expect(card).toContainText('请先绑定目标')
    expect(writes).toHaveLength(0)
    if (i === 7) {
      await expect(summary).toContainText('还有 1 项未绑定目标')
      await expect(cards.nth(1)).not.toHaveClass(/missingGoal/)
      await expect(cards.nth(1)).toContainText('创业与项目')
      await btn('定位第 8 项').click()
      await expect(action).toBeFocused()
    }
    await action.click()
    await page.getByLabel('关联目标').selectOption('g1')
    await btn('更新预览').click()
  }
  await expect(summary).toHaveCount(0)
  await expect(missing).toHaveCount(0)
  expect(writes).toHaveLength(0)
  await confirm.click()
  await expect(cards).toHaveCount(0)
  await expect(confirm).toHaveCount(0)
  await expect(page.locator('.chatMessage .answer').last()).toContainText('创建 12 项任务')
  await expect(input).toBeVisible()
  expect(writes).toHaveLength(1)
  const state = await (await page.request.get('/api/state', { headers: { 'x-sunward': id } })).json()
  expect(state.tasks.map((t: { goal: string }) => t.goal)).toEqual(Array(12).fill('g1'))
})

test('每个目标按完成时间显示三条，分开展开，完成与撤销不影响统计', async ({ page }) => {
  // Give two goals recurring history in the reverse order of their scheduled dates.
  await page.route('**/api/state', async (route) => {
    const response = await route.fetch()
    const state = await response.json()
    for (const [goal, category, count] of [
      ['g0', 0, 6],
      ['g1', 1, 4],
      ['g4', 4, 3],
    ] as const) {
      for (let i = 1; i <= count; i++) {
        state.tasks.push({
          ...state.tasks[0],
          goal,
          category,
          id: goal + '.history.' + i,
          name: '历史 ' + goal + ' ' + i,
          day: '2024-02-0' + (9 - i),
          rank: 1000 * i,
          doneAt: '2024-03-0' + i + 'T12:00:00.000Z',
          deleted: false,
          skipped: false,
          status: 2,
          routine: 'history-' + goal,
          first: '按计划完成',
        })
      }
    }
    await route.fulfill({ response, json: state })
  })
  await page.reload()
  const goal = page.getByRole('region', { name: '求职准备', exact: true })
  const lane = goal.getByRole('region', { name: '已完成' })
  const other = page.getByRole('region', { name: '创业与项目' }).getByRole('region', { name: '已完成' })
  const recent = ['历史 g0 6', '历史 g0 5', '历史 g0 4']
  const titles = lane.locator('.cardTitle')
  const more = lane.getByRole('button', { name: /查看更多/ })
  await expect(titles).toHaveText(recent)
  await expect(lane.locator('.qty')).toHaveText('6')
  await expect(goal.locator('.groupProgress')).toContainText('6 / 7 完成')
  await expect(more).toContainText('还有 3 条')
  await expect(page.getByRole('region', { name: '生活与关系' }).getByText('查看更多')).toHaveCount(0)
  await more.click()
  await expect(titles).toHaveText([...recent, '历史 g0 3', '历史 g0 2', '历史 g0 1'])
  await expect(other.locator('.cardTitle')).toHaveCount(3)
  await lane.getByRole('button', { name: '收起', exact: true }).click()
  await expect(titles).toHaveText(recent)
  await goal.getByRole('button', { name: '完成筛选 3 个感兴趣的岗位', exact: true }).click()
  await expect(titles).toHaveText(['筛选 3 个感兴趣的岗位', ...recent.slice(0, 2)])
  await expect(lane.locator('.qty')).toHaveText('7')
  await page.getByRole('button', { name: '撤销', exact: true }).click()
  await expect(titles).toHaveText(recent)
  await page.setViewportSize({ width: 375, height: 815 })
  await more.click()
  await expect(titles).toHaveCount(6)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await page.reload()
  await expect(titles).toHaveText(recent)
})
test('目标展开选择按空间独立保存，包括空目标和从侧栏重新展开', async ({ page }) => {
  const btn = (name: string) => page.getByRole('button', { name, exact: true })
  await btn('展开目标 求职准备').click()
  await page.reload()
  await expect(btn('折叠目标 求职准备')).toBeVisible()
  await btn('切换到体验空间').click()
  await btn('目标看板').click()
  await btn('折叠目标 准备产品岗求职').click()
  await expect(btn('展开目标 准备产品岗求职')).toBeVisible()
  await page.reload()
  await expect(btn('折叠目标 准备产品岗求职')).toBeVisible()
  await btn('返回个人空间').click()
  await btn('目标看板').click()
  await expect(btn('折叠目标 求职准备')).toBeVisible()
  await btn('折叠目标 求职准备').click()
  await page.locator('.sidebar .goalButton').getByText('求职准备', { exact: true }).click()
  await page.reload()
  await expect(btn('折叠目标 求职准备')).toBeVisible()
})
