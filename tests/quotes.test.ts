import { expect, test } from 'vitest'
import { advanceQuote, type QuoteCycle } from '../client/quoteCycle'
import { encouragements } from '../client/encouragements'

test('每日鼓励超过一百条，连续多轮都不漏句，换轮避开最近的句子', () => {
  const size = encouragements.length
  expect(size).toBeGreaterThan(100)
  expect(new Set(encouragements.map((text) => text.replace(/[\s，。！？、]/g, ''))).size).toBe(size)
  let cycle: QuoteCycle | undefined
  let latest: number[] = []
  for (let n = 0; n < 10; n++) {
    const seen = new Set<number>()
    for (let k = 0; k < size; k++) {
      cycle = advanceQuote(cycle)
      const id = cycle.order[cycle.position - 1]
      expect(!!encouragements[id]).toBe(true)
      expect(latest).not.toContain(id)
      latest = [...latest.slice(-23), id]
      seen.add(id)
    }
    expect(seen.size).toBe(size)
  }
})
test('不使用损坏或不符合当前句库的旧顺序', () => {
  for (const data of [
    null,
    {},
    { order: [0], position: 0 },
    { order: encouragements.map(() => 0), position: 5 },
  ]) {
    const next = advanceQuote(data)
    expect(next.position).toBe(1)
    expect(new Set(next.order).size).toBe(encouragements.length)
  }
})
