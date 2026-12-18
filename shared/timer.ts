import { elapsedMs, type Timer, type Session } from './life.ts'
import { today, type Payload, type Task } from './domain.ts'
const error = (message: string, statusCode = 400) => Object.assign(new Error(message), { statusCode })
export function timerChange(
  active: Timer | null | undefined,
  v: Payload<'timer'>,
  tasks: Task[],
  prev: number,
): { timer: Timer | null; session?: Session; task?: Task } {
  const task = tasks.find((t) => t.id === v.task && !t.deleted && !t.skipped)
  const now = Date.now()
  if (v.action === 'start') {
    if (active) throw error('当前已有一项专注，请先结束它。', 409)
    if (!task || task.status === 2) throw error('请选择一张未完成的任务卡片', 409)
    const timer: Timer = {
      task: task.id,
      since: now,
      elapsed: 0,
      minutes: v.minutes ?? 25,
      revision: crypto.randomUUID(),
    }
    return { timer, task: task.status === 0 ? { ...task, status: 1, version: task.version + 1 } : undefined }
  }
  if (!active || active.task !== v.task || active.revision !== v.revision)
    throw error('计时状态已更新，请确认后重试。', 409)
  const elapsed = elapsedMs(active, now)
  if (v.action === 'pause' || v.action === 'resume') {
    if ((v.action === 'pause') === (active.since === null)) throw error('计时已更新，请重试', 409)
    return {
      timer: {
        ...active,
        elapsed,
        since: v.action === 'resume' ? now : null,
        revision: crypto.randomUUID(),
      },
    }
  }
  if (v.action === 'discard') return { timer: null }
  if (!task) throw error('原任务已移除，可放弃本次计时。', 409)
  const seconds = Math.floor(elapsed / 1000)
  if (!seconds) throw error('请至少专注一秒再保存')
  const session: Session = {
    id: crypto.randomUUID(),
    task: task.id,
    name: task.name,
    category: task.category,
    day: today(),
    seconds,
    note: v.note?.trim() ?? '',
  }
  const minutes = Math.floor((prev + seconds) / 60) - Math.floor(prev / 60)
  const real = (task.real ?? 0) + minutes
  if (real > 1440) throw error('累计时长超过 1440 分钟，请先调整任务的实际投入。')
  const done = v.complete || task.status === 2
  const at = new Date(now).toISOString()
  return {
    timer: null,
    session,
    task: {
      ...task,
      status: done ? 2 : 1,
      real: minutes ? real : task.real,
      version: task.version + 1,
      doneAt: done ? task.doneAt || at : '',
      entries: session.note ? [...task.entries, { at, note: session.note }].slice(-100) : task.entries,
    },
  }
}
