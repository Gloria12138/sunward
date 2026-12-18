// SPDX-License-Identifier: MIT
export const range = (n: number) => Array.from({ length: n }, (_, i) => i)
export const roll = (n: number) => Math.floor(Math.random() * n)
export function shuffled<T>(items: T[]) {
  const a = items.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = roll(i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
// Directions are clockwise, starting with up.
export function neighbor(i: number, d: number, n: number) {
  const x = (i % n) + [0, 1, 0, -1][d],
    y = Math.floor(i / n) + [-1, 0, 1, 0][d]
  return x < 0 || y < 0 || x >= n || y >= n ? -1 : y * n + x
}
export const adjacent = (i: number, j: number, n: number) => range(4).some((d) => neighbor(i, d, n) === j)
export function swap(b: number[], i: number, j: number) {
  const next = b.slice()
  next[i] = b[j]
  next[j] = b[i]
  return next
}

export function matches(b: number[]) {
  const cells = new Set<number>()
  for (let i = 0; i < 49; i++)
    for (const step of [1, 7]) {
      if (step === 1 && i % 7 >= 5) continue
      if (b[i] === b[i + step] && b[i] === b[i + 2 * step]) {
        cells.add(i)
        cells.add(i + step)
        cells.add(i + step * 2)
      }
    }
  return [...cells]
}
export function possible(b: number[]) {
  for (let i = 0; i < 49; i++)
    for (const d of [1, 2]) {
      const j = neighbor(i, d, 7)
      if (j >= 0 && b[i] !== b[j] && matches(swap(b, i, j)).length) return [i, j]
    }
  return []
}
export function garden() {
  for (;;) {
    const board: number[] = []
    for (let i = 0; i < 49; i++) {
      let v = roll(6)
      while (
        (i % 7 >= 2 && board[i - 1] === v && board[i - 2] === v) ||
        (board[i - 7] === v && board[i - 14] === v)
      )
        v = (v + 1) % 6
      board.push(v)
    }
    if (possible(board).length) return board
  }
}
export function cascade(board: number[], a: number, b: number) {
  if (!adjacent(a, b, 7)) return
  let next = swap(board, a, b)
  let hit = matches(next)
  if (!hit.length) return
  let points = 0
  const frames: { board: number[]; hit: number[] }[] = []
  while (hit.length) {
    frames.push({ board: next, hit })
    points += hit.length * 10 * frames.length
    const copy = next.slice()
    for (let x = 0; x < 7; x++) {
      let to = x + 42
      for (let i = x + 42; i >= 0; i -= 7)
        if (!hit.includes(i)) {
          copy[to] = next[i]
          to -= 7
        }
      for (; to >= 0; to -= 7) copy[to] = roll(6)
    }
    next = copy
    hit = matches(next)
  }
  const reshuffled = !possible(next).length
  return { board: reshuffled ? garden() : next, frames, points, reshuffled }
}

// First move protects its surrounding eight cells. -1 denotes a reef.
export const around = (i: number) =>
  range(64).filter(
    (j) =>
      j !== i && Math.abs(Math.floor(i / 8) - Math.floor(j / 8)) <= 1 && Math.abs((i % 8) - (j % 8)) <= 1,
  )
export function island(first: number) {
  const safe = [first, ...around(first)]
  const mines = shuffled(range(64).filter((i) => !safe.includes(i))).slice(0, 10)
  return range(64).map((i) => (mines.includes(i) ? -1 : around(i).filter((j) => mines.includes(j)).length))
}
export function reveal(board: number[], marks: number[], i: number) {
  const next = marks.slice()
  if (marks[i] === 2) return next
  const queue = marks[i] === 1 ? around(i) : [i]
  if (marks[i] === 1 && queue.filter((j) => marks[j] === 2).length !== board[i]) return next
  while (queue.length) {
    const cell = queue.pop()!
    if (next[cell]) continue
    next[cell] = 1
    if (board[cell] === 0) queue.push(...around(cell))
  }
  return next
}
export const completeSlide = (board: number[]) => board.every((v, i) => v === (i + 1) % 9)
export function puzzle() {
  const board = range(9).map((i) => (i + 1) % 9)
  let at = 8,
    prev = -1
  for (let step = 0; step < 120 || completeSlide(board); step++) {
    const dirs = range(4)
      .map((d) => neighbor(at, d, 3))
      .filter((j) => j >= 0 && j !== prev)
    const next = dirs[roll(dirs.length)]
    board[at] = board[next]
    board[next] = 0
    prev = at
    at = next
  }
  return board
}

// A random spanning tree keeps every star and the exit reachable. A set bit is an open edge.
export function makeMaze(n = 11) {
  const paths = Array<number>(n * n).fill(0)
  const stack = [0]
  while (stack.length) {
    const i = stack[stack.length - 1]
    const d = shuffled(range(4)).find((d) => {
      const j = neighbor(i, d, n)
      return j > 0 && !paths[j]
    })
    if (d === undefined) {
      stack.pop()
      continue
    }
    const j = neighbor(i, d, n)
    paths[i] |= 1 << d
    paths[j] |= 1 << ((d + 2) % 4)
    stack.push(j)
  }
  return paths
}
export function route(paths: number[], start: number, stars: number[]) {
  const queue = [start],
    from = new Map([[start, -1]])
  for (const i of queue) {
    if (stars.length ? stars.includes(i) : i === paths.length - 1) {
      const result = []
      for (let j = i; j !== start; j = from.get(j)!) result.push(j)
      return result.reverse()
    }
    for (let d = 0; d < 4; d++) {
      const j = neighbor(i, d, Math.sqrt(paths.length))
      if (paths[i] & (1 << d) && !from.has(j)) {
        queue.push(j)
        from.set(j, i)
      }
    }
  }
  return []
}
export function plant(board: number[]) {
  const free = range(25).filter((i) => !board[i]),
    copy = board.slice()
  if (free.length) copy[free[roll(free.length)]] = roll(10) === 0 ? 2 : 1
  return copy
}
export function merge(board: number[], d: number) {
  const next = Array<number>(25).fill(0)
  let points = 0
  for (let row = 0; row < 5; row++) {
    const indices = range(5).map((c) => [c * 5 + row, row * 5 + 4 - c, (4 - c) * 5 + row, row * 5 + c][d])
    const values = indices.map((i) => board[i]).filter(Boolean)
    let k = 0
    for (let i = 0; i < values.length; i++) {
      let rank = values[i]
      if (rank === values[i + 1]) {
        rank++
        points += 2 ** rank
        i++
      }
      next[indices[k++]] = rank
    }
  }
  return next.some((v, i) => v !== board[i]) ? { board: next, points } : undefined
}

const axes = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
]
function streak(board: number[], cell: number, player: number, [dx, dy]: number[]) {
  let open = 0
  const line = [cell]
  for (const step of [-1, 1]) {
    let x = cell % 13,
      y = Math.floor(cell / 13)
    while (true) {
      x += step * dx
      y += step * dy
      if (x < 0 || x >= 13 || y < 0 || y >= 13) break
      const i = y * 13 + x
      if (board[i] !== player) {
        if (!board[i]) open++
        break
      }
      line.push(i)
    }
  }
  return { line, open }
}
export function five(board: number[], at: number) {
  return axes.map((axis) => streak(board, at, board[at], axis).line).find((line) => line.length >= 5)
}
export function replyMove(board: number[]) {
  function strength(cell: number, player: number) {
    return axes.reduce((s, axis) => {
      const { line, open } = streak(board, cell, player, axis)
      if (line.length >= 5) return s + 10000000
      return (
        s + (open === 0 ? 0 : (open === 2 ? [0, 3, 35, 3000, 100000] : [0, 1, 8, 100, 6000])[line.length])
      )
    }, 0)
  }
  let best = -Infinity,
    move = -1
  board.forEach((value, i) => {
    if (value) return
    const score =
      strength(i, 2) * 1.15 +
      strength(i, 1) -
      0.1 * (Math.abs((i % 13) - 6) + Math.abs(Math.floor(i / 13) - 6))
    if (score > best) {
      move = i
      best = score
    }
  })
  return move
}

export const peers = (i: number, j: number) =>
  i % 9 === j % 9 ||
  Math.floor(i / 9) === Math.floor(j / 9) ||
  (Math.floor(i / 27) === Math.floor(j / 27) && Math.floor((i % 9) / 3) === Math.floor((j % 9) / 3))
const group = (i: number) => 3 * Math.floor(i / 27) + Math.floor((i % 9) / 3)
// Stop at a second solution. Choose the empty square with the fewest candidates.
export function solutions(board: number[]) {
  const rows = Array(9).fill(0),
    cols = rows.slice(),
    boxes = rows.slice()
  const empty: number[] = []
  function toggle(i: number, bit: number) {
    rows[Math.floor(i / 9)] ^= bit
    cols[i % 9] ^= bit
    boxes[group(i)] ^= bit
  }
  const used = (i: number) => rows[Math.floor(i / 9)] | cols[i % 9] | boxes[group(i)]
  for (const [i, n] of board.entries()) {
    if (!n) empty.push(i)
    else if (used(i) & (1 << n)) return 0
    else toggle(i, 1 << n)
  }
  function solve(k: number): number {
    if (k === empty.length) return 1
    let index = k,
      min = 10,
      bits = 0
    for (let p = k; p < empty.length; p++) {
      const available = 1022 & ~used(empty[p])
      if (!available) return 0
      let count = 0
      for (let x = available; x; x &= x - 1) count++
      if (count < min) {
        min = count
        bits = available
        index = p
      }
      if (count === 1) break
    }
    ;[empty[index], empty[k]] = [empty[k], empty[index]]
    let found = 0
    for (let mask = bits; mask && found < 2; mask &= mask - 1) {
      const bit = mask & -mask
      toggle(empty[k], bit)
      found += solve(k + 1)
      toggle(empty[k], bit)
    }
    ;[empty[index], empty[k]] = [empty[k], empty[index]]
    return Math.min(found, 2)
  }
  return solve(0)
}
export function sudoku() {
  const order = () => shuffled(range(3)).flatMap((g) => shuffled(range(3)).map((i) => g * 3 + i))
  const col = order(),
    digits = shuffled(range(9)).map((i) => i + 1)
  const solution = order().flatMap((r) => col.map((c) => digits[(r * 3 + Math.floor(r / 3) + c) % 9]))
  const board = solution.slice(),
    fixed = range(81).map(() => 1)
  let left = 43
  for (const i of shuffled(range(81))) {
    board[i] = 0
    if (solutions(board) !== 1) board[i] = solution[i]
    else {
      fixed[i] = 0
      if (--left === 0) break
    }
  }
  return { board, fixed, solution, notes: range(81).map(() => 0) }
}
