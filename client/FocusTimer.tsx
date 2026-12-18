import { useState, useEffect, useMemo } from 'react'
import { Play, Pause, Check, Timer as TimerIcon, Minimize2, Hourglass } from 'lucide-react'
import { type Task } from '../shared/domain'
import { duration, elapsedMs, type Timer } from '../shared/life'
import { useApp } from './store'
import { Sheet, Button, IconButton, Tag } from './ui'

function clock(seconds: number) {
  const parts = [Math.floor(seconds / 60), seconds % 60]
  if (seconds >= 3600) parts.splice(0, 1, Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60)
  return parts.map((x) => String(x).padStart(2, '0')).join(':')
}
function useClock(timer: Timer | null) {
  const { query, data } = useApp()
  const delta = useMemo(() => data.serverTime - query.dataUpdatedAt, [data.serverTime])
  const [, tick] = useState(0)
  useEffect(() => {
    if (!timer?.since) return
    const id = window.setInterval(() => tick((n) => n + 1), 350)
    return () => clearInterval(id)
  }, [timer?.since])
  const elapsed = timer ? elapsedMs(timer, Date.now() + delta) : 0
  const cap = (timer?.minutes || 1440) * 60000
  const ended = elapsed >= cap
  const text = clock(timer?.minutes ? Math.ceil((cap - elapsed) / 1000) : Math.floor(elapsed / 1000))
  const state = ended ? '时间到' : timer?.since === null ? '已暂停' : '专注中'
  return {
    state,
    ended,
    text,
    elapsed,
    progress: timer?.minutes ? elapsed / cap : (elapsed % 3600000) / 3600000,
  }
}
export function FocusButton({ task, full = false }: { task: Task; full?: boolean }) {
  const { data, setSheet } = useApp()
  const own = data.timer?.task === task.id
  const open = () => setSheet({ type: 'timer', id: task.id })
  const label = own ? '查看专注' : '开始专注'
  if (full)
    return (
      <Button onClick={open}>
        <TimerIcon />
        {label}
      </Button>
    )
  return (
    <IconButton
      label={label + ' ' + task.name}
      className={'startClock' + (own ? ' running' : '')}
      onClick={open}
    >
      <TimerIcon />
    </IconButton>
  )
}
export function MiniTimer({ timer }: { timer: Timer }) {
  const { data, setSheet } = useApp()
  const { state, text, ended } = useClock(timer)
  return (
    <button
      className={'miniTimer row' + (ended ? ' end' : '')}
      onClick={() => setSheet({ type: 'timer', id: timer.task })}
    >
      <TimerIcon />
      <span>{data.tasks.find((t) => t.id === timer.task)?.name}</span>
      {state}
      <b>{text}</b>
    </button>
  )
}
export function FocusTimer({ id }: { id: string }) {
  const { data, save, setSheet, busy } = useApp()
  const timer = data.timer
  const task = data.tasks.find((t) => t.id === (timer?.task ?? id))
  const [choice, choose] = useState(25),
    [custom, setCustom] = useState('15'),
    [note, write] = useState(''),
    [complete, toggle] = useState(false),
    [error, fail] = useState(''),
    [confirm, ask] = useState(false)
  const { state, text, ended, elapsed, progress } = useClock(timer)
  const minutes = choice === -1 ? Number(custom) : choice
  const valid = Number.isInteger(minutes) && minutes <= 180 && (choice === 0 || minutes > 0)
  const close = () => {
    if (!busy && (!note.trim() || window.confirm('收起后计时会保留，未保存的心得将丢失。仍要收起吗？')))
      setSheet(null)
  }
  async function send(action: 'start' | 'finish' | 'pause' | 'resume' | 'discard') {
    if (busy) return
    fail('')
    try {
      await save(
        'timer',
        {
          task: timer?.task ?? id,
          revision: timer?.revision ?? '',
          action,
          ...(action === 'start' ? { minutes } : action === 'finish' ? { note, complete } : {}),
        },
        action === 'finish'
          ? '专注已记入成长轨迹' + (complete ? '，任务已完成' : '')
          : action === 'discard'
            ? '已放弃本次计时'
            : '',
      )
      if (action === 'finish' || action === 'discard') setSheet(null)
    } catch (e) {
      fail((e as Error).message)
    }
  }
  return (
    <Sheet
      title={
        <>
          <TimerIcon />
          专注模式
        </>
      }
      cls="timerDialog"
      close={close}
    >
      <div className="timerBody">
        {timer && timer.task !== id && (
          <p className="softHint">还有一项专注没有结束。请先保存或放弃它，再开始另一项。</p>
        )}
        {task && <Tag n={task.category} />}
        <h2>{task?.name ?? '任务已移除'}</h2>
        <p className="hint">{task?.next || data.goals.find((g) => g.id === task?.goal)?.name}</p>
        <div className="clockFace">
          <svg viewBox="0 0 200 200" aria-hidden="true">
            <circle cx="100" cy="100" r="94" fill="none" stroke="#e1efe8" strokeWidth="5" />
            <circle
              cx="100"
              cy="100"
              r="94"
              pathLength="100"
              strokeDasharray={(timer ? progress * 100 : 100) + ' 100'}
              strokeLinecap="round"
              fill="none"
              stroke="#27836b"
              strokeWidth="5"
              transform="rotate(-90 100 100)"
            />
          </svg>
          <strong role="timer">{timer ? text : clock(valid ? minutes * 60 : 0)}</strong>
          <small>{timer ? state : choice === 0 ? '正向计时' : '倒计时'}</small>
        </div>
        {!timer ? (
          <>
            <div className="filterRow timeOptions">
              {[
                [25, '25 分钟'],
                [45, '45 分钟'],
                [-1, '自定义'],
                [0, '正计时'],
              ].map(([n, label]) => (
                <button key={n} aria-pressed={choice === n} onClick={() => choose(+n)}>
                  {label}
                </button>
              ))}
            </div>
            {choice === -1 && (
              <label className="row customTimer">
                <input
                  aria-label="自定义分钟"
                  min={1}
                  max={180}
                  type="number"
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                />
                分钟（1 – 180）
              </label>
            )}
            <Button disabled={!valid || !task || busy} variant="default" onClick={() => send('start')}>
              <Play />
              开始专注
            </Button>
            <p className="hint">开始后，任务会移至进行中。切换页面和刷新都不会中断计时。</p>
          </>
        ) : (
          <>
            <div className="row wrap timerActions">
              {!ended && (
                <Button disabled={busy} onClick={() => send(timer.since ? 'pause' : 'resume')}>
                  {timer.since ? (
                    <>
                      <Pause />
                      暂停
                    </>
                  ) : (
                    <>
                      <Play />
                      继续
                    </>
                  )}
                </Button>
              )}
              <Button
                variant="default"
                disabled={busy || elapsed < 1000 || !task}
                onClick={() => send('finish')}
              >
                <Check />
                结束并记录
              </Button>
              <IconButton label="收起计时器" onClick={close}>
                <Minimize2 />
              </IconButton>
            </div>
            <p className="hint" aria-live="polite">
              {ended
                ? '这次专注已结束，记下你的收获吧。'
                : '已专注 ' + duration(Math.floor(elapsed / 1000)) + '，保存后按累计整分钟计入任务。'}
            </p>
            <textarea
              rows={2}
              maxLength={500}
              placeholder="这段时间，推进了什么？（选填）"
              value={note}
              onChange={(e) => write(e.target.value)}
            />
            {task?.status !== 2 && (
              <label className="inlineCheck">
                <input type="checkbox" checked={complete} onChange={(e) => toggle(e.target.checked)} />
                同时将任务标为已完成
              </label>
            )}
            {confirm ? (
              <div className="row timerActions">
                <Button size="sm" onClick={() => ask(false)}>
                  取消
                </Button>
                <Button size="sm" disabled={busy} variant="danger" onClick={() => send('discard')}>
                  确认放弃本次计时
                </Button>
              </div>
            ) : (
              <button className="hint row" onClick={() => ask(true)}>
                <Hourglass />
                放弃本次计时
              </button>
            )}
          </>
        )}
        {error && (
          <p className="warning" role="alert">
            {error}
          </p>
        )}
      </div>
    </Sheet>
  )
}
