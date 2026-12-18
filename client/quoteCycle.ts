import { encouragements } from './encouragements'

export type QuoteCycle = { order: number[]; position: number }
const size = encouragements.length

function shuffled(ids: number[]) {
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
  }
  return ids
}

function valid(c: unknown): c is QuoteCycle {
  if (!c || typeof c !== 'object') return false
  const { order, position } = c as QuoteCycle
  return (
    Array.isArray(order) &&
    order.length === size &&
    new Set(order).size === size &&
    order.every((id) => Number.isInteger(id) && id >= 0 && id < size) &&
    Number.isInteger(position) &&
    position >= 0 &&
    position <= size
  )
}

export function advanceQuote(previous: unknown): QuoteCycle {
  if (!valid(previous)) return { order: shuffled([...encouragements.keys()]), position: 1 }
  if (previous.position < size) return { order: previous.order, position: previous.position + 1 }
  // Reserve the first 24 draws for lines outside the previous round's final 24.
  const gap = 24
  const early = shuffled(previous.order.slice(0, -gap))
  const rest = shuffled([...early.slice(gap), ...previous.order.slice(-gap)])
  return { order: [...early.slice(0, gap), ...rest], position: 1 }
}
