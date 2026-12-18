import { test, expect } from '@playwright/test'
import { register } from './account'
for (const demo of [true, false]) {
  test((demo ? '体验' : '个人') + '空间刷新和手动换句一起去重，保留自定义鼓励', async ({ page: p }) => {
    if (!demo) await register(p.request)
    await p.goto('/')
    const words = p.locator('.homeHero .words span')
    const btn = (name: string) => p.getByRole('button', { name, exact: true })
    const seen = new Set<string>()
    for (let i = 0; i < 12; i++) {
      if (i % 3 === 1) await p.reload()
      else if (i) await btn('换一句鼓励').click()
      const text = await words.innerText()
      expect(text).toBeTruthy()
      expect(seen.has(text)).toBe(false)
      seen.add(text)
    }
    if (demo) expect(await p.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0)
    const message = '按我的节奏来就好。'
    await btn('空间设置').click()
    await p.getByLabel('想对自己说的话').fill(message)
    await btn('保存设置').click()
    await expect(words).toHaveText(message)
    await btn('换一句鼓励').click()
    expect(seen.has(await words.innerText())).toBe(false)
    await p.reload()
    if (!demo) await expect(words).toHaveText(message)
    else await expect(words).not.toHaveText(message)
    await btn('空间设置').click()
    await p.getByLabel('显示每日鼓励').uncheck()
    await btn('保存设置').click()
    await expect(words).toHaveCount(0)
  })
}
