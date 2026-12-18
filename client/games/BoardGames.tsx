import { useState, useEffect, useRef } from 'react'
import { Eraser, Eye, Flag as FlagIcon, Lightbulb, Pencil, Pickaxe, Star, Mountain, Map } from 'lucide-react'
import {
  adjacent,
  around,
  cascade,
  completeSlide,
  five,
  island,
  merge,
  neighbor,
  peers,
  plant,
  possible,
  range,
  replyMove,
  reveal,
  route,
  swap,
} from './rules'
import { Piece, blossoms, Landscape } from './Art'
import { Directions, useKeys, useSwipe } from './Controls'
import type { Round, PlayProps } from './round'
type Props<I extends Round['id']> = { game: Round & { id: I }; commit: PlayProps['commit'] }
function Garden({ game: g, commit }: Props<'bloom'>) {
  const [focus, select] = useState(-1),
    [hint, show] = useState<number[]>([]),
    [message, say] = useState('')
  const [frame, setFrame] = useState<{ board: number[]; hit: number[] }>()
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  function exchange(i: number, j: number) {
    if (i < 0 || j < 0 || frame || g.result) return
    const step = cascade(g.board, i, j)
    show([])
    select(-1)
    if (!step) {
      say('没有连成三个，换个方向试试。')
      return
    }
    const moves = g.moves + 1,
      score = g.score + step.points
    commit({
      ...g,
      moves,
      score,
      board: step.board,
      result: score >= 1200 ? 'won' : moves >= 24 ? 'lost' : undefined,
    })
    let k = 0
    function animate() {
      const f = step?.frames[k++]
      setFrame(f)
      if (f) timer.current = window.setTimeout(animate, 255)
    }
    animate()
    say(
      (step.frames.length > 1 ? step.frames.length + ' 连消 · ' : '') +
        '+' +
        step.points +
        ' 分' +
        (step.reshuffled ? ' · 已自动重排' : ''),
    )
  }
  const swipe = useSwipe((d, i) => exchange(i, neighbor(i, d, 7)))
  return (
    <>
      <div className="arena garden" {...swipe}>
        {(frame?.board || g.board).map((v, i) => (
          <button
            data-cell={i}
            key={i}
            aria-label={blossoms[v] + ' ' + (i + 1)}
            aria-pressed={focus === i}
            className={frame?.hit.includes(i) ? 'popping' : hint.includes(i) ? 'suggest' : ''}
            onClick={() => {
              if (frame) return
              if (focus >= 0 && adjacent(focus, i, 7)) exchange(focus, i)
              else {
                show([])
                say('')
                select(i === focus ? -1 : i)
              }
            }}
          >
            <Piece v={v} />
          </button>
        ))}
      </div>
      <div className="gameTools">
        <span role="status">{message || '目标 1,200 分'}</span>
        <button
          disabled={!!frame}
          onClick={() => {
            select(-1)
            show(possible(g.board))
            say('交换亮起的两格')
          }}
        >
          <Lightbulb />
          提示
        </button>
      </div>
    </>
  )
}
function Pairs({ game: g, commit }: Props<'pairs'>) {
  const [turned, flip] = useState<number[]>(g.first === undefined ? [] : [g.first])
  useEffect(() => {
    if (turned.length === 2) {
      const t = setTimeout(() => flip([]), 850)
      return () => clearTimeout(t)
    }
  }, [turned])
  return (
    <div className="arena pairs">
      {g.board.map((v, i) => {
        const done = g.found.includes(i),
          up = turned.includes(i) || done
        return (
          <button
            key={i}
            data-cell={i}
            aria-label={`第 ${i + 1} 张 · ${up ? blossoms[v] : '未翻开'}`}
            className={done ? 'found' : up ? 'flipped' : ''}
            onClick={() => {
              if (up || turned.length === 2) return
              if (!turned.length) {
                flip([i])
                commit({ ...g, first: i })
                return
              }
              const same = g.board[turned[0]] === v,
                found = same ? [...g.found, ...turned, i] : g.found
              flip(same ? [] : [...turned, i])
              commit({
                ...g,
                found,
                first: undefined,
                moves: g.moves + 1,
                result: found.length === 16 ? 'won' : undefined,
              })
            }}
          >
            {up ? <Piece v={v} /> : <span>?</span>}
          </button>
        )
      })}
    </div>
  )
}
function Slide({ game: g, commit }: Props<'slide'>) {
  const [preview, toggle] = useState(false)
  const hole = g.board.indexOf(0)
  const place = (i: number) => {
    if (i < 0 || preview || !adjacent(i, hole, 3)) return
    const board = swap(g.board, i, hole)
    commit({ ...g, board, moves: g.moves + 1, result: completeSlide(board) ? 'won' : undefined })
  }
  useKeys(['arrowup', 'arrowright', 'arrowdown', 'arrowleft'], (key) =>
    place(neighbor(hole, ['arrowup', 'arrowright', 'arrowdown', 'arrowleft'].indexOf(key), 3)),
  )
  return (
    <>
      <div className="arena slidePuzzle">
        {preview || g.result ? (
          <svg viewBox="0 0 300 300">
            <Landscape />
          </svg>
        ) : (
          g.board.map((v, i) =>
            v ? (
              <button key={v} data-cell={i} aria-label={'移动拼片 ' + v} onClick={() => place(i)}>
                <svg viewBox={`${((v - 1) % 3) * 100} ${Math.floor((v - 1) / 3) * 100} 100 100`}>
                  <Landscape />
                </svg>
                <b>{v}</b>
              </button>
            ) : (
              <span key="blank" className="hole" data-cell={i} />
            ),
          )
        )}
      </div>
      <div className="gameTools">
        <button aria-pressed={preview} onClick={() => toggle(!preview)}>
          <Eye />
          {preview ? '返回拼图' : '查看原图'}
        </button>
      </div>
    </>
  )
}
function Mines({ game: g, commit }: Props<'mines'>) {
  const [flag, setFlag] = useState(false)
  const [tip, info] = useState('')
  function play(i: number, mark: boolean) {
    const copy = { ...g, marks: g.marks.slice(), moves: g.moves + 1 }
    info('')
    if (mark) {
      if (g.marks[i] === 1) return
      if (!g.marks[i] && g.marks.filter((n) => n === 2).length >= 10) return info('旗子已用完，可取消标记。')
      copy.marks[i] = g.marks[i] ? 0 : 2
    } else {
      if (g.marks[i] === 2) return info('先取消旗子再揭开。')
      if (!g.board.length) copy.board = island(i)
      if (g.marks[i] === 1 && around(i).filter((j) => g.marks[j] === 2).length !== g.board[i])
        return info('周围的旗子数量还不符合提示。')
      copy.marks = reveal(copy.board, copy.marks, i)
      copy.score = copy.marks.filter((n) => n === 1).length
      if (copy.marks.some((n, j) => n === 1 && copy.board[j] === -1)) {
        copy.result = 'lost'
        copy.score = copy.marks.filter((n, j) => n === 1 && copy.board[j] >= 0).length
      } else if (copy.score === 54) copy.result = 'won'
    }
    commit(copy)
  }
  return (
    <>
      <div className="arena mines">
        {g.marks.map((mark, i) => {
          const n = g.board[i],
            reef = !!g.result && n === -1
          return (
            <button
              key={i}
              data-cell={i}
              aria-label={`第 ${i + 1} 格，${reef ? '暗礁' : mark === 2 ? '旗子' : mark === 1 ? n : '未揭开'}`}
              className={reef ? 'reef' : mark === 1 ? 'open n' + n : mark === 2 ? 'marked' : ''}
              onClick={() => play(i, flag)}
              onContextMenu={(e) => {
                e.preventDefault()
                play(i, true)
              }}
            >
              {reef ? <Mountain /> : mark === 2 ? <FlagIcon /> : mark === 1 ? n || '' : ''}
            </button>
          )
        })}
      </div>
      <div className="gameTools">
        <button aria-pressed={!flag} onClick={() => setFlag(false)}>
          <Pickaxe />
          揭开
        </button>
        <button aria-pressed={flag} onClick={() => setFlag(true)}>
          <FlagIcon />
          插旗
        </button>
      </div>
      {tip && <small role="status">{tip}</small>}
    </>
  )
}
function Five({ game: g, commit }: Props<'five'>) {
  function put(at: number) {
    if (g.board[at]) return
    const board = g.board.slice()
    board[at] = 1
    const moves = g.moves + 1
    const win = five(board, at)
    if (win || !board.includes(0))
      return commit({ ...g, board, moves, result: win ? 'won' : 'draw', line: win || [], last: at })
    const last = replyMove(board)
    board[last] = 2
    const line = five(board, last)
    commit({ ...g, board, moves, last, line: line || [], result: line ? 'lost' : undefined })
  }
  return (
    <div className="arena five">
      {g.board.map((v, i) => (
        <button
          key={i}
          data-cell={i}
          className={(g.line.includes(i) ? 'winStone ' : '') + (i === g.last ? 'latest' : '')}
          aria-label={`第 ${Math.floor(i / 13) + 1} 行 ${(i % 13) + 1} 列 ${['空位', '黑子', '白子'][v]}`}
          onClick={() => put(i)}
        >
          {v ? (
            <i className={v === 1 ? 'black' : 'white'} />
          ) : [42, 48, 84, 120, 126].includes(i) ? (
            <em />
          ) : null}
        </button>
      ))}
    </div>
  )
}

function Sudoku({ game: g, commit }: Props<'sudoku'>) {
  const [at, select] = useState(() => g.board.indexOf(0))
  const [notes, pencil] = useState(false)
  const [tip, say] = useState('')
  function write(n: number, index = at, hint = false) {
    if (index < 0 || g.fixed[index]) return
    const board = g.board.slice(),
      marks = g.notes.slice()
    if (notes && n && !hint && !board[index]) marks[index] ^= 1 << n
    else {
      board[index] = n
      marks[index] = 0
      if (n) for (const i of range(81)) if (peers(index, i)) marks[i] &= ~(1 << n)
    }
    const solved = board.every((v, i) => v === g.solution[i])
    say(!solved && board.every(Boolean) ? '还有冲突，请检查红色数字。' : hint ? '已提示一格' : '')
    commit({ ...g, notes: marks, board, moves: g.moves + 1, result: solved ? 'won' : undefined })
  }
  const arrows = ['arrowup', 'arrowright', 'arrowdown', 'arrowleft']
  useKeys([...arrows, ...range(10).map(String), 'backspace', 'delete'], (key) => {
    if (arrows.includes(key)) {
      const next = neighbor(at, arrows.indexOf(key), 9)
      if (next >= 0) select(next)
    } else write(Number(key) || 0)
  })
  return (
    <>
      <div className="arena sudoku">
        {g.board.map((v, i) => {
          const wrong = v && g.board.some((other, j) => i !== j && v === other && peers(i, j))
          return (
            <button
              key={i}
              data-cell={i}
              data-given={!!g.fixed[i]}
              aria-label={`第 ${Math.floor(i / 9) + 1} 行 ${(i % 9) + 1} 列 ${v || '空白'}`}
              aria-pressed={at === i}
              className={[
                g.fixed[i] ? 'fixedNum' : '',
                wrong ? 'conflict' : '',
                at >= 0 && peers(at, i) ? 'peer' : '',
                v && v === g.board[at] ? 'same' : '',
              ].join(' ')}
              onClick={() => {
                select(i)
                say('')
              }}
            >
              {v || (
                <span className="pencilMarks">
                  {range(9).map((n) => (
                    <i key={n}>{g.notes[i] & (1 << (n + 1)) ? n + 1 : ''}</i>
                  ))}
                </span>
              )}
            </button>
          )
        })}
      </div>
      <div className="digits">
        {range(9).map((n) => (
          <button key={n} onClick={() => write(n + 1)}>
            {n + 1}
          </button>
        ))}
      </div>
      <div className="gameTools">
        <button aria-pressed={notes} onClick={() => pencil(!notes)}>
          <Pencil />
          铅笔
        </button>
        <button onClick={() => write(0)}>
          <Eraser />
          擦除
        </button>
        <button
          onClick={() => {
            const i = g.solution[at] !== g.board[at] ? at : g.board.findIndex((v, i) => v !== g.solution[i])
            if (i >= 0) {
              select(i)
              write(g.solution[i], i, true)
            }
          }}
        >
          <Lightbulb />
          提示
        </button>
      </div>
      {tip && <small role="status">{tip}</small>}
    </>
  )
}
function Maze({ game: g, commit }: Props<'maze'>) {
  const [hint, toggle] = useState(false)
  const steps = hint ? route(g.board, g.at, g.stars) : []
  function move(d: number) {
    if (!(g.board[g.at] & (1 << d))) return
    const at = neighbor(g.at, d, 11),
      stars = g.stars.filter((i) => i !== at)
    const trail = g.trail.includes(at) ? g.trail.slice(0, g.trail.indexOf(at) + 1) : [...g.trail, at]
    commit({
      ...g,
      at,
      stars,
      trail,
      moves: g.moves + 1,
      result: at === 120 && !stars.length ? 'won' : undefined,
    })
  }
  return (
    <>
      <Directions move={move}>
        <div className="arena maze">
          {g.board.map((v, i) => (
            <span
              key={i}
              className={
                g.at === i ? 'current' : steps.includes(i) ? 'shine' : g.trail.includes(i) ? 'trail' : ''
              }
              style={{ borderTopWidth: v & 1 ? 0 : 2, borderLeftWidth: v & 8 ? 0 : 2 }}
            >
              {i === g.at ? (
                <i />
              ) : g.stars.includes(i) ? (
                <Star fill="currentColor" />
              ) : i === 120 ? (
                <FlagIcon />
              ) : null}
            </span>
          ))}
        </div>
      </Directions>
      <div className="gameTools">
        {g.at === 120 && g.stars.length > 0 && <small>还差 {g.stars.length} 颗星</small>}
        <button aria-pressed={hint} onClick={() => toggle(!hint)}>
          <Map />
          {hint ? '隐藏路线' : '提示路线'}
        </button>
      </div>
    </>
  )
}
function Merge({ game: g, commit }: Props<'merge'>) {
  function move(d: number) {
    const result = merge(g.board, d)
    if (!result) return
    const board = plant(result.board)
    const lost = !board.includes(0) && range(4).every((i) => !merge(board, i))
    commit({
      ...g,
      board,
      score: g.score + result.points,
      moves: g.moves + 1,
      result: board.includes(9) ? 'won' : lost ? 'lost' : undefined,
    })
  }
  return (
    <Directions move={move}>
      <div className="arena seeds">
        {g.board.map((v, i) => (
          <span key={i + ':' + v} data-level={v}>
            {v > 0 && (
              <>
                {v}
                {v === 9 ? (
                  <svg viewBox="0 0 40 40">
                    <path d="M20 21V39" stroke="#744f35" strokeWidth="4" />
                    <circle cy="18" cx="20" r="16" fill="#a5df78" />
                    <circle cy="12" cx="17" r="8" fill="#d6f294" />
                  </svg>
                ) : (
                  <Piece v={2} />
                )}
              </>
            )}
          </span>
        ))}
      </div>
    </Directions>
  )
}
export function BoardGames({ game, commit }: PlayProps) {
  switch (game.id) {
    case 'bloom':
      return <Garden game={game} commit={commit} />
    case 'slide':
      return <Slide game={game} commit={commit} />
    case 'pairs':
      return <Pairs game={game} commit={commit} />
    case 'five':
      return <Five game={game} commit={commit} />
    case 'mines':
      return <Mines game={game} commit={commit} />
    case 'sudoku':
      return <Sudoku game={game} commit={commit} />
    case 'maze':
      return <Maze game={game} commit={commit} />
    case 'merge':
      return <Merge game={game} commit={commit} />
  }
}
