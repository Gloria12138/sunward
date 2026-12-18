// SPDX-License-Identifier: MIT
import { useEffect, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { ChevronRight, CloudOff, Dices, Gamepad2, Play, RotateCcw, Undo2, X, Trophy } from 'lucide-react'
import { Button, IconButton } from '../ui'
import { local, storage, space } from '../account'
import { games, gameInfo, type GameId } from './catalog'
import { roll } from './rules'
import { canUndo, decode, outcome, start, status, timed, type Round, type Saved } from './round'
import { Cover } from './Art'
import { BoardGames } from './BoardGames'
import { ActionGames } from './ActionGames'
import license from './LICENSE?raw'
import './arcade.css'

const slot = (id: GameId) => storage('games:v1:' + id)
function load(id: GameId) {
  try {
    return decode(local.getItem(slot(id)), id)
  } catch {
    return undefined
  }
}
function newGame(id: GameId): Saved {
  return { game: start(id), best: 0, wins: 0 }
}
function GameDialog({ id, close }: { id: GameId; close: () => void }) {
  const [saved, update] = useState(() => load(id) ?? newGame(id))
  const [failed, warn] = useState(false),
    [confirming, ask] = useState(false)
  const [version, mount] = useState(0)
  const past = saved.history || []
  const info = gameInfo(id),
    g = saved.game
  const done = g.result
  const undo = canUndo(id) && !done
  const scored = ['snake', 'mole', 'bloom', 'tower', 'jump', 'merge'].includes(id)
  const persist = (s: Saved) => {
    update(s)
    try {
      local.setItem(slot(id), JSON.stringify(s))
    } catch {
      warn(true)
    }
  }
  const commit = (next: Round) => {
    if (done || confirming) return
    const history = undo && !next.result ? [...past.slice(-19), g] : undefined
    persist({
      game: next,
      history,
      best: Math.max(saved.best, next.score),
      wins: saved.wins + Number(next.result === 'won'),
    })
  }
  function restart() {
    persist({ ...saved, game: start(id), history: undefined })
    ask(false)
    mount(version + 1)
  }
  function back() {
    const prev = past.at(-1)
    if (prev) {
      persist({ ...saved, game: prev, history: past.slice(0, -1) })
      mount(version + 1)
    }
  }
  return (
    <Dialog.Root open onOpenChange={(open) => !open && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="veil gameVeil" />
        <Dialog.Content
          tabIndex={-1}
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            ;(document.querySelector('.gameDialog') as HTMLElement)?.focus()
          }}
          className="gameDialog"
          onEscapeKeyDown={(e) => {
            if (confirming) {
              e.preventDefault()
              ask(false)
            }
          }}
        >
          <div className="row arcadeHead">
            <Gamepad2 color={info.tone} />
            <Dialog.Title>{info.name}</Dialog.Title>
            <div className="spacer" />
            <IconButton label="关闭游戏" onClick={close}>
              <X />
            </IconButton>
          </div>
          <div className="gameBody">
            <Dialog.Description className="gameHelp">{info.help}</Dialog.Description>
            <div className="row between gameStats">
              <strong>{status(g)}</strong>
              <span className="row">
                <Trophy />
                {scored ? '最佳 ' + saved.best + ' 分' : '通关 ' + saved.wins + ' 次'}
              </span>
            </div>
            <div className="playArea" key={version} inert={confirming || !!done}>
              {timed(id) || id === 'jump' ? (
                <ActionGames game={g} commit={commit} confirming={confirming} />
              ) : (
                <BoardGames game={g} commit={commit} />
              )}
            </div>
            {failed && (
              <div className="warning" role="alert">
                当前浏览器无法写入存档，请检查可用空间或隐私设置。
              </div>
            )}
          </div>
          <div className="row arcadeFoot">
            {confirming ? (
              <>
                <strong>重新开始会覆盖当前进度</strong>
                <div className="spacer" />
                <Button size="sm" onClick={() => ask(false)}>
                  取消
                </Button>
                <Button size="sm" variant="danger" onClick={restart}>
                  确认重开
                </Button>
              </>
            ) : (
              <>
                {done && (
                  <div className={'row roundResult ' + done} role="status">
                    <strong>{outcome[done]}</strong>
                    <Button size="sm" variant="default" onClick={restart}>
                      再来一局
                    </Button>
                  </div>
                )}
                {undo && (
                  <Button size="sm" onClick={back} disabled={!past.length}>
                    <Undo2 />
                    {id === 'five' ? '悔棋' : '退一步'}
                  </Button>
                )}
                {!done && (
                  <Button size="sm" onClick={() => ask(true)}>
                    <RotateCcw />
                    重新开始
                  </Button>
                )}
                <div className="spacer" />
                <Button variant="ghost" size="sm" onClick={close}>
                  返回游戏厅
                  <ChevronRight />
                </Button>
              </>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
export default function Arcade() {
  const [selected, open] = useState<GameId>()
  const [, refresh] = useState(0)
  const trigger = useRef<HTMLElement | null>(null)
  function launch(id: GameId) {
    trigger.current = document.activeElement as HTMLElement
    open(id)
  }
  useEffect(() => {
    const changed = () => refresh((n) => n + 1)
    window.addEventListener('storage', changed)
    return () => window.removeEventListener('storage', changed)
  }, [])
  return (
    <div className="arcade">
      <div className="row between arcadeIntro">
        <span className="row">
          <CloudOff />
          {space === 'demo' ? '体验空间 · 刷新即重置' : '进度按账号自动保存在此浏览器'}
        </span>
        <Button size="sm" onClick={() => launch(games[roll(games.length)].id)}>
          <Dices />
          随机玩一个
        </Button>
      </div>
      <div className="gameShelf">
        {games.map((info) => {
          const saved = load(info.id)
          const g = saved?.game
          const progress =
            g &&
            (g.moves || (g.id === 'mole' && g.left < 30000) || (g.id === 'pairs' && g.first !== undefined))
          return (
            <button className="gameCard" key={info.id} onClick={() => launch(info.id)} aria-label={info.name}>
              <Cover id={info.id} />
              <div className="row">
                <div>
                  <h2>{info.name}</h2>
                  <small>{g && progress ? status(g) : info.tag}</small>
                </div>
                <span className="playIcon" style={{ background: info.sky, color: info.tone }}>
                  <Play fill="currentColor" />
                </span>
              </div>
              {g && !!progress && (
                <span className="saveBadge">{g.result ? outcome[g.result] : '继续游戏'}</span>
              )}
            </button>
          )
        })}
      </div>
      <details className="arcadeLicense">
        <summary>小游戏开源许可 · MIT</summary>
        <p>这 12 款小游戏及配套插画的源码位于 client/games 目录。以下许可仅适用于该目录。</p>
        <pre>{license}</pre>
      </details>
      {selected && (
        <GameDialog
          id={selected}
          close={() => {
            open(undefined)
            requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
          }}
        />
      )}
    </div>
  )
}
