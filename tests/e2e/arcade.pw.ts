import { test, expect, type Page } from '@playwright/test'
import { register } from './account'
import { games, type GameId } from '../../client/games/catalog'
import { neighbor, route } from '../../client/games/rules'
import type { Saved } from '../../client/games/round'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const slot = (id: string, game: GameId) => 'sunward:' + id + ':games:v1:' + game
async function read(page: Page, id: string, game: GameId): Promise<Saved> {
  return page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), slot(id, game))
}
test('轻松一下使用四列三行，体验游戏在页内继续，刷新后清除', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('/api/')) requests.push(new URL(r.url()).pathname)
  })
  await page.goto('/#more')
  await expect(page.locator('.brand small')).toHaveText('陪你过好每一天')
  await button(page, '轻松一下').click()
  const cards = page.locator('.gameCard')
  await expect(cards).toHaveCount(12)
  const grid = await cards.evaluateAll((elements) =>
    elements.map((el) => [el.getBoundingClientRect().x, el.getBoundingClientRect().y]),
  )
  expect(new Set(grid.map((pt) => pt[0])).size).toBe(4)
  expect(new Set(grid.map((pt) => pt[1])).size).toBe(3)
  await button(page, '果园翻翻牌').click()
  await page.locator('.pairs button').first().click()
  await button(page, '关闭游戏').click()
  await expect(cards.nth(2)).toContainText('继续游戏')
  await button(page, '果园翻翻牌').click()
  await expect(page.locator('.pairs .flipped')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await page.reload()
  await expect(cards.nth(2)).not.toContainText('继续游戏')
  expect(await page.evaluate(() => Object.keys(localStorage).length)).toBe(0)
  expect(requests).toEqual(['/api/session', '/api/session'])
  for (const width of [320, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
  await button(page, '随机玩一个').click()
  await expect(page.locator('.arena')).toBeVisible()
})
test('个人空间逐个游玩并重载全部十二局，不上传存档，换号隔离', async ({ page }) => {
  test.setTimeout(65000)
  const user = await register(page.request)
  const posts: string[] = []
  page.on('request', (r) => {
    if (r.method() === 'POST') posts.push(r.url())
  })
  await page.goto('/#relax')
  for (const info of games) {
    await button(page, info.name).click()
    const arena = page.locator('.arena')
    await expect(arena).toBeVisible()
    switch (info.id) {
      case 'bloom': {
        await button(page, '提示').click()
        const cells = await arena
          .locator('.suggest')
          .evaluateAll((list) => list.map((x) => x.getAttribute('data-cell')))
        expect(cells).toHaveLength(2)
        for (const i of cells) await page.locator(`.arena [data-cell="${i}"]`).click()
        break
      }
      case 'jump': {
        await page.keyboard.down('Space')
        await expect(page.locator('.gameTools')).toContainText('松开起跳')
        await page.keyboard.up('Space')
        await expect(page.locator('.gameStats')).toContainText('2 次机会')
        break
      }
      case 'pairs':
        await arena.locator('button').first().click()
        break
      case 'snake':
        await button(page, '开始游戏').click()
        await expect(page.locator('.gameStats')).toContainText('苹果 1 / 18')
        await page.keyboard.press('ArrowDown')
        await button(page, '暂停').click()
        break
      case 'slide': {
        const at = Number(await arena.locator('.hole').getAttribute('data-cell'))
        await page.keyboard.press(at < 6 ? 'ArrowDown' : 'ArrowUp')
        break
      }
      case 'tower':
        await button(page, '开始游戏').click()
        await page.keyboard.press('Space')
        await expect(page.locator('.gameStats')).toContainText('1 / 20 层')
        await button(page, '暂停').click()
        break
      case 'sudoku':
        await button(page, '提示').click()
        break
      case 'mole':
        await button(page, '开始游戏').click()
        await arena.locator('button[aria-label$=地鼠]').click()
        await button(page, '暂停').click()
        await expect(page.locator('.gameStats')).toContainText('1 / 20 分')
        break
      case 'five':
        await arena.locator('button').nth(84).click()
        await expect(arena.locator('i')).toHaveCount(2)
        break
      case 'maze':
        await button(page, '提示路线').click()
        await page.keyboard.press('ArrowRight')
        await page.keyboard.press('ArrowDown')
        break
      case 'merge':
        for (const key of ['ArrowLeft', 'ArrowUp', 'ArrowRight']) await page.keyboard.press(key)
        break
      case 'mines':
        await arena.locator('button').nth(27).click()
        break
    }
    await expect.poll(() => read(page, user, info.id)).toBeTruthy()
    const saved = await read(page, user, info.id)
    expect(saved.game.id).toBe(info.id)
    const stats = await page.locator('.gameStats').innerText()
    await page.reload()
    await button(page, info.name).click()
    await expect(page.locator('.gameStats')).toHaveText(stats.replace(/\n/g, ' '), { useInnerText: true })
    expect(await read(page, user, info.id)).toEqual(saved)
    if (info.id === 'five') {
      await button(page, '悔棋').click()
      await expect(arena.locator('i')).toHaveCount(0)
      await arena.locator('button').nth(84).click()
    }
    await button(page, '返回游戏厅').click()
  }
  await expect(page.locator('.saveBadge')).toHaveCount(12)
  expect(posts).toEqual([])
  await register(page.request)
  await page.reload()
  await expect(page.locator('.gameCard')).toHaveCount(12)
  await expect(page.locator('.saveBadge')).toHaveCount(0)
})
test('走完迷宫，通关后可再来一局，重开需要确认', async ({ page }) => {
  const user = await register(page.request)
  await page.goto('/#relax')
  await button(page, '萤火迷宫').click()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowDown')
  const g = (await read(page, user, 'maze')).game
  if (g.id !== 'maze') throw Error()
  let i = g.at,
    stars = g.stars
  while (i !== 120 || stars.length) {
    const steps = route(g.board, i, stars)
    expect(steps.length).toBeGreaterThan(0)
    for (const next of steps) {
      const d = [0, 1, 2, 3].find((d) => neighbor(i, d, 11) === next)!
      await page.keyboard.press(['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'][d])
      i = next
      stars = stars.filter((j) => j !== next)
    }
  }
  await expect(page.locator('.roundResult')).toContainText('挑战成功')
  await button(page, '再来一局').click()
  await expect(page.locator('.gameStats')).toContainText('通关 1 次')
  await button(page, '重新开始').click()
  await button(page, '确认重开').click()
  await expect(page.locator('.gameStats')).toContainText('0 / 3')
})
test('使用须知可以按功能检索，关闭后保留空间设置输入', async ({ page }) => {
  await page.goto('/')
  await button(page, '空间设置').click()
  await page.getByLabel('怎么称呼你').fill('小月亮')
  await page.getByRole('button', { name: /使用须知/ }).click()
  await expect(page.locator('.manual details')).toHaveCount(19)
  await page.getByLabel('搜索使用说明').fill('简历工作室')
  await expect(page.locator('.manual details')).toContainText('AI 简历工作室')
  await page.getByLabel('搜索使用说明').fill('五子棋')
  await expect(page.locator('.manual details')).toHaveCount(1)
  await expect(page.locator('.manual details')).toContainText('竹林五子棋')
  await page.getByLabel('搜索使用说明').fill('定时任务')
  await expect(page.getByText(/服务停止或电脑休眠/)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByLabel('怎么称呼你')).toHaveValue('小月亮')
})
