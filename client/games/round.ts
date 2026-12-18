// SPDX-License-Identifier: MIT
import { gameInfo, type GameId } from './catalog'
import { garden, makeMaze, neighbor, plant, puzzle, range, roll, shuffled, sudoku } from './rules'

type Mode =
  | { id: 'bloom'; board: number[] }
  | { id: 'slide'; board: number[] }
  | { id: 'merge'; board: number[] }
  | { id: 'pairs'; board: number[]; found: number[]; first?: number }
  | { id: 'sudoku'; board: number[]; fixed: number[]; solution: number[]; notes: number[] }
  | { id: 'mines'; board: number[]; marks: number[] }
  | { id: 'maze'; board: number[]; stars: number[]; at: number; trail: number[] }
  | { id: 'five'; board: number[]; last: number; line: number[] }
  | { id: 'snake'; body: number[]; food: number; direction: number }
  | { id: 'jump'; lives: number; distance: number; width: number }
  | { id: 'tower'; blocks: { x: number; w: number }[] }
  | { id: 'mole'; left: number; at: number; flower: number }
export type Round = Mode & { moves: number; score: number; result?: 'won' | 'lost' | 'draw' }
export type PlayProps = { game: Round; commit: (game: Round) => void }
const zeros = (n: number) => Array<number>(n).fill(0)
export const distance = () => 115 + roll(143)
export function moleTargets(prev: number) {
  const [at, flower] = shuffled(range(9).filter((i) => i !== prev))
  return { at, flower }
}
export function start(id: GameId): Round {
  const base = { moves: 0, score: 0 }
  switch (id) {
    case 'bloom':
      return { ...base, id, board: garden() }
    case 'pairs':
      return { ...base, id, board: shuffled([...range(8), ...range(8)]), found: [] }
    case 'slide':
      return { ...base, id, board: puzzle() }
    case 'five':
      return { ...base, id, board: zeros(169), last: -1, line: [] }
    case 'maze':
      return {
        ...base,
        id,
        board: makeMaze(),
        stars: shuffled(range(119).map((n) => n + 1)).slice(0, 3),
        at: 0,
        trail: [0],
      }
    case 'merge':
      return { ...base, id, board: plant(plant(zeros(25))) }
    case 'sudoku':
      return { ...base, id, ...sudoku() }
    case 'mines':
      return { ...base, id, board: [], marks: zeros(64) }
    case 'snake':
      return { ...base, id, body: [112, 111, 110], direction: 1, food: 116 }
    case 'mole':
      return { ...base, id, left: 30000, ...moleTargets(-1) }
    case 'tower':
      return { ...base, id, blocks: [{ x: 90, w: 180 }] }
    case 'jump':
      return { ...base, id, distance: distance(), width: 90, lives: 3 }
  }
}
export type Saved = { game: Round; best: number; wins: number; history?: Round[] }
export const timed = (id: GameId) => ['mole', 'snake', 'tower'].includes(id)
export const canUndo = (id: GameId) => ['slide', 'sudoku', 'merge', 'five', 'maze'].includes(id)
export function stepSnake(g: Round & { id: 'snake' }, direction: number): Round {
  if ((direction + 2) % 4 === g.direction) direction = g.direction
  const head = neighbor(g.body[0], direction, 15)
  const eating = head === g.food,
    tail = eating ? g.body : g.body.slice(0, -1)
  const moves = g.moves + 1
  if (head < 0 || tail.includes(head)) return { ...g, moves, result: 'lost' }
  const body = [head, ...tail],
    score = g.score + Number(eating)
  const food = eating ? shuffled(range(225).filter((i) => !body.includes(i)))[0] : g.food
  return { ...g, direction, body, food, score, moves, result: score >= 18 ? 'won' : undefined }
}
export function landing(g: Round & { id: 'jump' }, reach: number): Round {
  const error = Math.abs(g.distance - reach),
    moves = g.moves + 1
  if (error > g.width / 2)
    return { ...g, moves, lives: g.lives - 1, result: g.lives === 1 ? 'lost' : undefined }
  const score = g.score + (error <= 10 ? 2 : 1)
  const clouds = moves - (3 - g.lives)
  return {
    ...g,
    score,
    moves,
    distance: distance(),
    width: Math.max(46, g.width - 3),
    result: clouds === 15 ? 'won' : undefined,
  }
}
export function stack(g: Round & { id: 'tower' }, x: number): Round {
  const top = g.blocks.at(-1)!,
    moves = g.moves + 1
  const gap = Math.abs(top.x - x)
  if (gap >= top.w) return { ...g, moves, result: 'lost' }
  const perfect = gap <= 7
  const block = perfect ? top : { x: Math.max(top.x, x), w: top.w - gap }
  return {
    ...g,
    blocks: [...g.blocks, block],
    moves,
    score: g.score + (perfect ? 2 : 1),
    result: moves >= 20 ? 'won' : undefined,
  }
}
export function status(g: Round): string {
  switch (g.id) {
    case 'bloom':
      return `${g.score} 分 · 剩 ${24 - g.moves} 步`
    case 'jump':
      return `${g.moves - 3 + g.lives} / 15 朵 · ${g.lives} 次机会`
    case 'pairs':
      return `${g.found.length / 2} / 8 对 · ${g.moves} 次`
    case 'snake':
      return `苹果 ${g.score} / 18`
    case 'tower':
      return `${g.blocks.length - 1} / 20 层 · ${g.score} 分`
    case 'sudoku':
      return `已填 ${g.board.filter(Boolean).length} / 81 格`
    case 'mole':
      return `${g.score} / 20 分 · ${Math.ceil(g.left / 1000)} 秒`
    case 'maze':
      return `星星 ${3 - g.stars.length} / 3 · ${g.moves} 步`
    case 'mines':
      return `已开 ${g.score} / 54 · 旗 ${g.marks.filter((n) => n === 2).length} / 10`
    case 'slide':
      return `已移动 ${g.moves} 步`
    case 'five':
      return `执黑 · 第 ${g.moves} 手`
    case 'merge':
      return `最高 ${Math.max(...g.board)} 级 · ${g.score} 分`
  }
}
export const outcome = { won: '挑战成功', lost: '本局结束', draw: '棋逢对手' }
export function decode(value: string | null, id: GameId): Saved | undefined {
  if (!value) return
  try {
    const saved: Saved = JSON.parse(value),
      g = saved.game
    if (
      !g ||
      g.id !== id ||
      !Number.isInteger(g.moves) ||
      g.moves < 0 ||
      !Number.isFinite(g.score) ||
      !Number.isFinite(saved.best) ||
      !Number.isInteger(saved.wins)
    )
      return
    if (g.result && !Object.hasOwn(outcome, g.result)) return
    if (!gameInfo(id)) return
    switch (g.id) {
      case 'snake':
        if (!Array.isArray(g.body) || !g.body.length) return
        break
      case 'tower':
        if (!Array.isArray(g.blocks) || !g.blocks.at(-1)?.w) return
        break
      case 'jump':
        if (!g.distance || !g.width) return
        break
      case 'mole':
        if (!Number.isFinite(g.left)) return
        break
      case 'mines':
        if (![0, 64].includes(g.board.length) || g.marks.length !== 64) return
        break
      default: {
        const sizes = { bloom: 49, pairs: 16, sudoku: 81, maze: 121, merge: 25, slide: 9, five: 169 }
        if (!Array.isArray(g.board) || g.board.length !== sizes[g.id]) return
        if (g.id === 'maze' && (!Array.isArray(g.stars) || !Array.isArray(g.trail))) return
        if (g.id === 'pairs' && !Array.isArray(g.found)) return
        if (g.id === 'five' && !Array.isArray(g.line)) return
        if (g.id === 'sudoku' && [g.notes, g.solution, g.fixed].some((a) => a.length !== 81)) return
      }
    }
    if (
      saved.history &&
      (!Array.isArray(saved.history) || saved.history.length > 20 || saved.history.some((h) => h.id !== id))
    )
      delete saved.history
    return saved
  } catch {
    return
  }
}
