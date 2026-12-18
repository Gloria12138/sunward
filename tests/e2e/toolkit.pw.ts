import { test, expect, type Page } from '@playwright/test'
import { register, registerEmpty, submit } from './account'
import { today, offset } from '../../shared/domain'
const state = async (p: Page, id: string) =>
  (await p.request.get('/api/state', { headers: { 'x-sunward': id } })).json()
const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const chooseMood = async (p: Page, name: string) => {
  await p.locator('.homeHero .todayMood').click()
  await p.getByRole('menuitemradio', { name, exact: true }).click()
  await expect(p.locator('.homeHero .todayMood')).toHaveAccessibleName('今日心情，' + name)
}
const openCalendar = async (p: Page) => {
  await p.locator('.homeHero .todayMood').click()
  await p.getByRole('menuitem', { name: '心情日历', exact: true }).click()
}
test('首页心情可以改、补记和删除，拒绝未来日期与过期版本，账号独立', async ({ page: p }) => {
  const id = await register(p.request)
  await p.goto('/#home')
  await chooseMood(p, '平静')
  await openCalendar(p)
  await p.locator('.moodEntry textarea').fill('今天去了公园')
  await btn(p, '保存心情').click()
  await expect(p.locator('.monthCells button[aria-current=date] i')).toBeVisible()
  await p.reload()
  await expect(p.locator('.moodEntry textarea')).toHaveValue('今天去了公园')
  await btn(p, '首页').click()
  await chooseMood(p, '开心')
  const m = (await state(p, id)).moods[0]
  expect(m).toMatchObject({ day: today(), note: '今天去了公园', feeling: 0, version: 3 })
  expect((await submit(p.request, id, 'mood', { ...m, version: 1 })).status()).toBe(409)
  expect(
    (await submit(p.request, id, 'mood', { ...m, day: offset(today(), 1), version: 0 })).ok(),
  ).toBeFalsy()
  await openCalendar(p)
  await btn(p, '上个月').click()
  await p.locator('.monthCells button').first().click()
  await btn(p, '低落').click()
  await btn(p, '保存心情').click()
  await expect(btn(p, '删除心情')).toBeVisible()
  await btn(p, '删除心情').click()
  await btn(p, '确认删除').click()
  await expect(btn(p, '删除心情')).toHaveCount(0)
  expect((await state(p, id)).moods).toHaveLength(1)
  expect((await state(p, await registerEmpty(p.request))).moods).toEqual([])
})
test('目标与步骤一起入库，单次撤销，异常回滚', async ({ page: p }) => {
  const id = await registerEmpty(p.request)
  const step = { day: today(), name: '尝试摄影', minutes: 20, next: '拍一张逆光照片' }
  const goal = { category: 4, name: '自己的爱好', metric: '' }
  const failed = await submit(p.request, id, 'startGoal', {
    goal,
    steps: [step, { ...step, day: '2025-02-30' }],
  })
  expect(failed.ok()).toBeFalsy()
  expect((await state(p, id)).goals).toHaveLength(0)
  await p.goto('/#surprise')
  await btn(p, '暂时跳过').click()
  await btn(p, '光影摄影').click()
  const first = await p.locator('.ideaBody h2').innerText()
  await btn(p, '换一个').click()
  await expect(p.locator('.ideaBody h2')).not.toHaveText(first)
  const name = await p.locator('.ideaBody h2').innerText()
  await btn(p, '加入今日任务').click()
  await expect(btn(p, '已加入 · 查看')).toBeVisible()
  const info = await state(p, id)
  expect(info.tasks).toHaveLength(1)
  expect(info.tasks[0]).toMatchObject({ name, goal: info.goals[0].id, day: today() })
  await btn(p, '撤销').click()
  await expect(btn(p, '加入今日任务')).toBeVisible()
  expect((await state(p, id)).goals).toHaveLength(0)
  expect((await state(p, id)).tasks).toHaveLength(0)
})
test('技能地图根据 JD 拆学习任务，用户选择节奏后写入看板', async ({ page: p }) => {
  const id = await register(p.request)
  await p.goto('/#skills')
  await p.getByLabel('岗位描述或学习想法').fill('熟悉 PostgreSQL，Python 数据分析，熟练使用 Excel。')
  await btn(p, '生成技能地图').click()
  await p.getByLabel('学习目标', { exact: true }).fill('练习数据分析')
  await p.getByLabel('学习 Excel').uncheck()
  await p.getByLabel('节奏').selectOption('2')
  await p.getByLabel('练习 1', { exact: true }).fill('选择一组数据做查询')
  await btn(p, '创建学习目标和 3 项任务').click()
  await expect(p.locator('.goalBoard.selectedGoal')).toContainText('练习数据分析')
  await p.reload()
  await expect(p.locator('.goalBoard').filter({ hasText: '练习数据分析' }).locator('.cardTitle')).toHaveCount(
    3,
  )
  const info = await state(p, id)
  expect(info.tasks.map((t: { day: string }) => t.day)).toEqual([
    today(),
    offset(today(), 2),
    offset(today(), 4),
  ])
  expect(info.tasks[0]).toMatchObject({ category: 2, next: '选择一组数据做查询', goal: info.goals.at(-1).id })
})
test('四种风格预览和保存，关闭可回退，手柄可排序，固定的在前', async ({ page: p }) => {
  await register(p.request)
  await p.goto('/#more')
  const html = p.locator('html'),
    tools = p.locator('.toolCard h2')
  await expect(html).toHaveAttribute('data-theme', 'jade')
  await btn(p, '空间设置').click()
  for (const name of ['coast', 'iris', 'apricot']) {
    await p.locator('.sample.' + name).click()
    await expect(html).toHaveAttribute('data-theme', name)
  }
  await p.keyboard.press('Escape')
  await expect(html).toHaveAttribute('data-theme', 'jade')
  await btn(p, '空间设置').click()
  await p.locator('.sample.iris').click()
  await btn(p, '保存设置').click()
  await expect(p.locator('.panel')).toHaveCount(0)
  await expect(html).toHaveAttribute('data-theme', 'iris')
  const sort = async (name: string) => {
    await btn(p, '拖动功能 ' + name).press('Space', { delay: 90 })
    const position = p.locator('[aria-live=assertive]').last()
    await expect(position).toHaveText('第 1 位')
    await p.keyboard.press('ArrowRight')
    await expect(position).toHaveText('第 2 位')
    await p.keyboard.press('Space')
    await expect(position).toHaveText('排序结束')
  }
  await sort('定时任务')
  await expect(tools.first()).toHaveText('待安排')
  await btn(p, '固定到侧栏 心情日历').click()
  await btn(p, '固定到侧栏 轻松一下').click()
  await expect(tools.first()).toHaveText('心情日历')
  await sort('心情日历')
  await expect(tools.first()).toHaveText('轻松一下')
  await p.reload()
  await expect(html).toHaveAttribute('data-theme', 'iris')
  await expect(tools.nth(0)).toHaveText('轻松一下')
  await expect(tools.nth(1)).toHaveText('心情日历')
  await expect(tools.nth(2)).toHaveText('待安排')
  await expect(p.locator('.pinnedRow .navItem')).toHaveText(['轻松一下', '心情日历'])
  await register(p.request)
  await p.reload()
  await expect(html).toHaveAttribute('data-theme', 'jade')
  await expect(tools.first()).toHaveText('定时任务')
})
test('手机体验空间能从求职卡片创建目标，指南可切换，所有体验改动不写后端', async ({ page: p }) => {
  const writes: string[] = []
  p.on('request', (req) => {
    if (req.method() === 'POST') writes.push(req.url())
  })
  await p.setViewportSize({ width: 375, height: 812 })
  await p.goto('/?demo=1#skills')
  await p.getByLabel('从求职管理中心带入').selectOption({ index: 1 })
  await btn(p, '生成技能地图').click()
  await p.getByLabel('学习目标', { exact: true }).fill('我的临时练习')
  await p.getByRole('button', { name: /创建学习目标和/ }).click()
  await expect(p.locator('.goalBoard.selectedGoal')).toContainText('我的临时练习')
  await p.goto('/?demo=1#benefits')
  await btn(p, '电脑办理').click()
  await expect(p.locator('.routeGuide')).toContainText('个人登录')
  await btn(p, '线下窗口').click()
  await expect(p.locator('.routeGuide')).toContainText('12333')
  expect(
    await p
      .locator('.benefits a')
      .evaluateAll((nodes) => nodes.every((a) => new URL(a.getAttribute('href')!).host.endsWith('.gov.cn'))),
  ).toBeTruthy()
  await p.goto('/?demo=1#home')
  await chooseMood(p, '开心')
  await p.reload()
  await expect(p.locator('.homeHero .todayMood')).toHaveAccessibleName('记录今日心情')
  expect(writes).toEqual([])
})
