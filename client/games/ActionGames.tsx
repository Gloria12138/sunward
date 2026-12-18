// SPDX-License-Identifier: MIT
import { useEffect, useRef, useState } from 'react'
import { Heart, Play, Pause } from 'lucide-react'
import { Bloom, Brick, Bunny, Cloud, Mole, Piece } from './Art'
import { Directions, useKeys } from './Controls'
import { range } from './rules'
import { landing, moleTargets, stack, stepSnake, type PlayProps, type Round } from './round'

type Props<K extends Round['id']> = {
  game: Round & { id: K }
  commit: PlayProps['commit']
  running: boolean
  toggle: () => void
}
function useClock(active: boolean, advance: (elapsed: number) => void) {
  const callback = useRef(advance)
  callback.current = advance
  useEffect(() => {
    if (!active) return
    let id = 0,
      last = performance.now()
    function frame(now: number) {
      callback.current(Math.min(100, Math.max(0, now - last)))
      last = now
      id = requestAnimationFrame(frame)
    }
    id = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(id)
  }, [active])
}
const wave = (elapsed: number, half: number) => 1 - Math.abs(((elapsed / half) % 2) - 1)
function Jump({ game: g, commit }: Pick<Props<'jump'>, 'game' | 'commit'>) {
  const [phase, change] = useState<'ready' | 'charge' | 'fly'>('ready')
  const [time, update] = useState(0)
  const [reach, aim] = useState(0),
    [message, say] = useState('')
  const timer = useRef(0)
  const power = (t: number) => 55 + 250 * wave(t, 1200)
  const press = () => {
    if (phase !== 'ready' || g.result) return
    timer.current = 0
    update(0)
    change('charge')
    say('')
  }
  const release = () => {
    if (phase !== 'charge') return
    aim(power(timer.current))
    timer.current = 0
    update(0)
    change('fly')
  }
  const cancel = () => {
    change('ready')
    timer.current = 0
    update(0)
  }
  useEffect(() => {
    window.addEventListener('blur', cancel)
    document.addEventListener('visibilitychange', cancel)
    const up = (e: KeyboardEvent) => {
      if (e.key === ' ') release()
    }
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', cancel)
      document.removeEventListener('visibilitychange', cancel)
    }
  })
  useKeys([' '], press)
  const success = Math.abs(reach - g.distance) <= g.width / 2
  const flight = phase === 'fly' ? Math.min(1, time / 590) : 0
  const scroll = success && phase === 'fly' ? Math.max(0, Math.min(1, (time - 590) / 260)) : 0
  const crouch = phase === 'charge' ? wave(time, 1200) : 0
  useClock(phase !== 'ready', (delta) => {
    timer.current += delta
    update(timer.current)
    if (phase === 'fly' && timer.current >= 850) {
      const result = landing(g, reach)
      say(
        !success
          ? reach < g.distance
            ? '差一点，再多蓄些力'
            : '跳远了，轻一些试试'
          : result.score - g.score === 2
            ? '正中云心！+2 分'
            : '成功落地 +1 分',
      )
      cancel()
      commit(result)
    }
  })
  return (
    <>
      <button
        className="arena arcadeTap leap"
        aria-label="按住蓄力，松开跳跃"
        onPointerDown={(e) => {
          if (e.button === 0 && e.isPrimary) {
            e.currentTarget.setPointerCapture(e.pointerId)
            press()
          }
        }}
        onPointerUp={(e) => {
          if (e.isPrimary) release()
        }}
        onPointerCancel={cancel}
        onContextMenu={(e) => e.preventDefault()}
      >
        <svg viewBox="0 0 400 345">
          <circle cx="326" cy="60" r="36" fill="#fff4ad" />
          <g opacity=".7">
            <Cloud x={56} y={82} w={68} />
            <Cloud x={284} y={108} w={58} />
            <Cloud x={147} y={156} w={45} />
          </g>
          {range(3).map((i) => (
            <Heart
              key={i}
              x={22 + i * 26}
              y="20"
              width="20"
              height="20"
              color={i < g.lives ? '#f27777' : '#fff'}
              fill={i < g.lives ? '#f27777' : 'none'}
            />
          ))}
          <Cloud x={62 - scroll * g.distance} y={267} w={98} />
          <Cloud x={62 + g.distance * (1 - scroll)} y={267} w={g.width} />
          <g
            transform={`translate(${62 + flight * reach - scroll * reach} ${225 - 490 * flight * (1 - flight) + (success ? (1 - g.width / 98) * 42 * flight : Math.max(0, time - 590) * 0.55)}) scale(1 ${1 - 0.32 * crouch}) rotate(${flight * (1 - flight) * 40})`}
          >
            <Bunny />
          </g>
          <rect x="41" y="295" width="318" height="14" rx="7" fill="white" />
          <rect x={41 + g.distance - g.width / 2} y="295" width={g.width} height="14" rx="7" fill="#5db983" />
          <rect
            x={38 + (phase === 'fly' ? reach : power(time))}
            y="289"
            width="6"
            height="26"
            rx="3"
            fill="#35526d"
          />
        </svg>
      </button>
      <div className="gameTools" role="status">
        {phase === 'charge'
          ? '松开起跳'
          : phase === 'fly'
            ? '飞向下一片云…'
            : message || '按住画面或空格，瞄准绿色区域'}
      </div>
    </>
  )
}
function Snake({ game: g, commit, running }: Props<'snake'>) {
  const directions = useRef<number[]>([])
  const wait = useRef(0)
  useClock(running, (ms) => {
    wait.current += ms
    const delay = 268 - g.score * 8
    if (wait.current < delay) return
    wait.current -= delay
    commit(stepSnake(g, directions.current.shift() ?? g.direction))
  })
  function steer(d: number) {
    const prev = directions.current.at(-1) ?? g.direction
    if (prev !== d && (prev + 2) % 4 !== d && directions.current.length < 2) directions.current.push(d)
  }
  return (
    <Directions move={steer} disabled={!running}>
      <div className="arena snakePlay">
        {range(225).map((i) => {
          const index = g.body.indexOf(i)
          return (
            <span key={i}>
              {index >= 0 ? (
                <i
                  className={index ? 'snakeBody' : 'snakeHead'}
                  style={
                    index ? { opacity: 1 - index * 0.017 } : { transform: `rotate(${g.direction * 90}deg)` }
                  }
                />
              ) : g.food === i ? (
                <Piece v={8} />
              ) : null}
            </span>
          )
        })}
      </div>
    </Directions>
  )
}
function Tower({ game: g, commit, running, toggle }: Props<'tower'>) {
  const top = g.blocks.at(-1)!
  const timer = useRef(0),
    [t, set] = useState(0)
  const offset = (360 - top.w) * wave(t, Math.max(560, 1520 - g.moves * 52))
  const x = g.moves % 2 === 0 ? offset : 360 - top.w - offset
  const [message, say] = useState('点击画面或按空格落下积木')
  useClock(running, (ms) => {
    timer.current += ms
    set(timer.current)
  })
  const drop = () => {
    if (!running) {
      toggle()
      return
    }
    const next = stack(g, x)
    say(next.score - g.score === 2 ? '完美对齐！+2 分' : '叠稳了 +1 分')
    timer.current = 0
    set(0)
    commit(next)
  }
  useKeys([' '], drop)
  const blocks = g.blocks.slice(-11)
  return (
    <>
      <button className="arena arcadeTap towerPlay" aria-label="落下积木" onClick={drop}>
        <svg viewBox="0 0 360 360">
          <circle cx="282" cy="81" r="48" fill="#fff7cc" />
          <Cloud x={74} y={126} w={75} />
          <Cloud x={248} y={177} w={56} />
          <path d="M0 263Q90 211 184 288Q284 204 360 262V360H0Z" fill="#b4bbb6" />
          <path d="M0 302Q100 242 240 314Q310 268 360 293V360H0Z" fill="#789690" />
          {blocks.map((b, i) => (
            <Brick key={i} {...b} y={330 - i * 21} i={i + g.blocks.length - blocks.length} />
          ))}
          {!g.result && (
            <>
              <path
                d={`M${top.x} 0V310M${top.x + top.w} 0V310`}
                stroke="#91533a"
                strokeDasharray="4 6"
                opacity=".4"
              />
              <Brick x={x} y={295 - blocks.length * 21} w={top.w} i={g.blocks.length} />
            </>
          )}
        </svg>
      </button>
      <small>{message}</small>
    </>
  )
}
function Whack({ game: g, commit, running }: Props<'mole'>) {
  const elapsed = useRef(0),
    refresh = useRef(0)
  const [hit, mark] = useState('')
  function strike(i: number) {
    if (!running || (g.at !== i && g.flower !== i)) return
    const good = g.at === i
    mark(good ? '+1' : '别碰花朵')
    refresh.current = 0
    commit({ ...g, ...moleTargets(i), score: Math.max(0, g.score + (good ? 1 : -1)), moves: g.moves + 1 })
  }
  useClock(running, (ms) => {
    elapsed.current += ms
    refresh.current += ms
    if (elapsed.current < 125) return
    const left = Math.max(0, g.left - elapsed.current)
    elapsed.current = 0
    const targets = refresh.current >= 690 + left / 64 ? moleTargets(g.at) : null
    if (targets) {
      refresh.current = 0
      mark('')
    }
    commit({ ...g, ...targets, left, result: left <= 0 ? (g.score >= 20 ? 'won' : 'lost') : undefined })
  })
  useKeys(
    range(9).map((i) => String(i + 1)),
    (k) => strike(+k - 1),
  )
  return (
    <>
      <div className="arena molePlay">
        {range(9).map((i) => (
          <button
            key={i}
            disabled={!running}
            onClick={() => strike(i)}
            aria-label={`${i + 1} 号洞 · ${i === g.at ? '地鼠' : i === g.flower ? '花朵' : '空'}`}
          >
            <svg viewBox="0 0 100 100">
              <ellipse cx="50" cy="75" rx="45" ry="15" fill="#8eaa5c" />
              <ellipse cx="50" cy="75" rx="40" ry="10" fill="#765237" />
              {i === g.at ? (
                <g className="popMole">
                  <g transform="translate(50 75) scale(.97)">
                    <Mole />
                  </g>
                </g>
              ) : i === g.flower ? (
                <g transform="translate(50 56) scale(1.35)">
                  <PieceFlower />
                </g>
              ) : null}
            </svg>
            <span>{i + 1}</span>
          </button>
        ))}
      </div>
      <small role="status">{hit || '30 秒挑战 · 点击地鼠，避开花朵'}</small>
    </>
  )
}
function PieceFlower() {
  return (
    <>
      <path d="M0 14V0" stroke="#3c9552" strokeWidth="4" />
      <g transform="translate(0 -3)">
        <Bloom v={0} />
      </g>
    </>
  )
}
export function ActionGames({ game: g, commit, confirming }: { confirming: boolean } & PlayProps) {
  const [active, play] = useState(false)
  const running = active && !g.result && !confirming
  const toggle = () => play(!running)
  useEffect(() => {
    function pause() {
      play(false)
    }
    if (confirming) pause()
    window.addEventListener('blur', pause)
    document.addEventListener('visibilitychange', pause)
    return () => {
      window.removeEventListener('blur', pause)
      document.removeEventListener('visibilitychange', pause)
    }
  }, [confirming])
  if (g.id === 'jump') return <Jump game={g} commit={commit} />
  const props = { commit, running, toggle }
  return (
    <>
      {g.id === 'tower' ? (
        <Tower game={g} {...props} />
      ) : g.id === 'mole' ? (
        <Whack game={g} {...props} />
      ) : g.id === 'snake' ? (
        <Snake game={g} {...props} />
      ) : null}
      {!g.result && (
        <div className="gameTools">
          <button
            className="runButton"
            onClick={(e) => {
              toggle()
              if (g.id === 'tower') (e.currentTarget.closest('.gameDialog') as HTMLElement)?.focus()
            }}
          >
            {running ? (
              <>
                <Pause />
                暂停
              </>
            ) : (
              <>
                <Play />
                {g.moves || (g.id === 'mole' && g.left < 30000) ? '继续游戏' : '开始游戏'}
              </>
            )}
          </button>
        </div>
      )}
    </>
  )
}
