import { test, expect } from 'vitest'
import { games } from '../client/games/catalog'
import { decode, landing, stack, start, stepSnake } from '../client/games/round'
import {
  around,
  cascade,
  completeSlide,
  five,
  garden,
  island,
  makeMaze,
  matches,
  merge,
  neighbor,
  possible,
  puzzle,
  range,
  replyMove,
  reveal,
  route,
  solutions,
  sudoku,
} from '../client/games/rules'

test('十二个游戏各自恢复有效局面，忽略损坏或错位的存档', () => {
  const ids = games.map((g) => g.id)
  expect(new Set(ids).size).toBe(12)
  for (const id of ids) {
    const slot = { game: start(id), best: 0, wins: 0 }
    expect(decode(JSON.stringify(slot), id)).toEqual(slot)
    expect(decode(JSON.stringify(slot), id === 'tower' ? 'maze' : 'tower')).toBeUndefined()
    expect(decode('{broken', id)).toBeUndefined()
  }
})
test('消除只接受有效交换，掉落和连消后仍有合法操作', () => {
  let b = garden()
  for (let i = 0; i < 100; i++) {
    expect(matches(b)).toEqual([])
    const [a, c] = possible(b)
    expect(cascade(b, 6, 7)).toBeUndefined()
    const step = cascade(b, a, c)!
    expect(step.points).toBeGreaterThanOrEqual(30)
    expect(step.board).toHaveLength(49)
    b = step.board
  }
})
test('每局山湖拼图均从可解排列开始，迷宫全部连通', () => {
  for (let i = 0; i < 15; i++) {
    const b = puzzle()
    expect(completeSlide(b)).toBe(false)
    const inversions = b.reduce((k, v, j) => k + b.slice(j + 1).filter((x) => x && x < v).length, 0)
    expect(inversions % 2).toBe(0)
    const paths = makeMaze()
    const visited = new Set([0])
    for (const p of visited) {
      for (const d of range(4))
        if (paths[p] & (1 << d)) {
          const next = neighbor(p, d, 11)
          expect(paths[next] & (1 << ((d + 2) % 4))).toBeTruthy()
          visited.add(next)
        }
    }
    expect(visited.size).toBe(121)
    expect(route(paths, 0, []).at(-1)).toBe(120)
    expect(route(paths, 3, [45]).at(-1)).toBe(45)
  }
})
test('数独新局具有唯一解，已知格与答案一致', () => {
  for (let i = 0; i < 25; i++) {
    const { board, fixed, solution } = sudoku()
    expect(solutions(board)).toBe(1)
    expect(solutions(solution)).toBe(1)
    expect(board.every((v, j) => (fixed[j] ? v === solution[j] : !v))).toBe(true)
  }
})
test('暗礁不会在第一格及其周围生成，插旗阻止揭开', () => {
  for (const first of range(64)) {
    const b = island(first)
    expect(b.filter((v) => v === -1)).toHaveLength(10)
    expect(b[first]).toBe(0)
    const flags = Array(64).fill(0)
    const marked = around(first)[0]
    flags[marked] = 2
    const next = reveal(b, flags, first)
    expect(next[marked]).toBe(2)
    expect(next.some((v, i) => v === 1 && b[i] < 0)).toBe(false)
  }
})
test('种子合并不重复升级，电脑五子棋拦截连四并优先取胜', () => {
  const b = [1, 1, 1, 1, 0, ...Array(20).fill(0)]
  expect(merge(b, 3)?.board.slice(0, 5)).toEqual([2, 2, 0, 0, 0])
  expect(merge(b, 1)?.board.slice(0, 5)).toEqual([0, 0, 0, 2, 2])
  expect(merge(b, 0)).toBeUndefined()
  const board = Array(169).fill(0)
  board.fill(1, 0, 4)
  expect(replyMove(board)).toBe(4)
  board.fill(2, 13, 17)
  expect(replyMove(board)).toBe(17)
  board[17] = 2
  expect(five(board, 17)).toHaveLength(5)
  const diagonal = Array(169).fill(0)
  for (const i of range(5)) diagonal[i * 14] = 1
  expect(five(diagonal, 28)).toHaveLength(5)
})
test('贪吃蛇不能反向撞头，吃到苹果长大，碰墙结束', () => {
  const g = start('snake')
  if (g.id !== 'snake') throw Error()
  const reversed = stepSnake(g, 3)
  expect(reversed).toMatchObject({ direction: 1, body: [113, 112, 111] })
  expect(stepSnake({ ...g, food: 113 }, 1)).toMatchObject({ score: 1, body: [113, 112, 111, 110] })
  expect(stepSnake({ ...g, body: [119, 118, 117] }, 1).result).toBe('lost')
})
test('蓄力跳跃、叠塔的边界和胜负', () => {
  const jump = start('jump'),
    tower = start('tower')
  if (jump.id !== 'jump' || tower.id !== 'tower') throw Error()
  expect(landing(jump, jump.distance)).toMatchObject({ score: 2, lives: 3 })
  expect(landing({ ...jump, moves: 14 }, jump.distance).result).toBe('won')
  expect(landing({ ...jump, lives: 1 }, 0).result).toBe('lost')
  expect(stack(tower, 90)).toMatchObject({ score: 2, moves: 1 })
  expect(stack(tower, 110)).toMatchObject({
    score: 1,
    blocks: [
      { x: 90, w: 180 },
      { x: 110, w: 160 },
    ],
  })
  expect(stack({ ...tower, blocks: [{ x: 0, w: 60 }] }, 60).result).toBe('lost')
  expect(stack({ ...tower, moves: 19 }, 90).result).toBe('won')
})
