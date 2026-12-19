import { example } from './example'
import {
  goalHasLinks,
  empty,
  date,
  goalBatchIssue,
  goalWin,
  instance,
  newTask,
  occurs,
  sameSchedule,
  timeNow,
  today,
  validateDraft,
  type Draft,
  type Payload,
  type payloads,
} from '../shared/domain'
import { jobIssue, normalizeJob } from '../shared/jobs'
import { timerChange } from '../shared/timer'
import { HttpError } from './account'

type State = ReturnType<typeof example>
type Kind = Exclude<keyof typeof payloads, 'chat' | 'undo'>
type Operation = { [K in Kind]: { kind: K; input: Payload<K> } }[Kind]
let state: State | undefined
let undo: { key: string; before: State } | undefined
const id = () => crypto.randomUUID()
function update<T extends { id: string }>(all: T[], item: T) {
  const index = all.findIndex((t) => t.id === item.id)
  if (index === -1) all.push(item)
  else all[index] = item
}
function tick(s: State) {
  s.today = today()
  s.worker = new Date().toISOString()
  s.serverTime = Date.now()
  for (const p of s.plans) {
    if (p.paused || p.deleted || p.generate > timeNow() || !occurs(p, s.today)) continue
    const task = instance(p, s.today)
    if (!s.tasks.some((t) => t.id === task.id)) s.tasks.push({ ...task, version: 1 })
  }
}
function apply(s: State, op: Operation) {
  const { kind, input: v } = op
  const check = (d: Draft) => {
    const problem = validateDraft(d)
    if (problem) throw new HttpError(problem)
    if (!s.goals.some((g) => g.id === d.goal && g.category === d.category))
      throw new HttpError('请选择与任务类型对应的有效目标')
  }
  switch (kind) {
    case 'mood': {
      const old = s.moods.find((m) => m.day === v.day)
      if (!date(v.day).isValid || v.day > s.today) throw new HttpError('请检查心情日期')
      if ((old?.version ?? 0) !== v.version) throw new HttpError('请重新打开这条记录', 409)
      s.moods = s.moods.filter((m) => m.day !== v.day)
      if (v.feeling !== null)
        s.moods.push({ ...v, feeling: v.feeling, note: v.note.trim(), version: v.version + 1 })
      break
    }
    case 'startGoal': {
      apply(s, { kind: 'createGoals', input: { items: [v.goal] } })
      const g = s.goals.at(-1)!
      apply(s, {
        kind: 'create',
        input: { items: v.steps.map((step) => ({ ...empty(step.day, g.category, g.id), ...step })) },
      })
      break
    }
    case 'prefs':
      s.prefs = v
      break
    case 'completeGoal': {
      const goal = s.goals.find((g) => g.id === v.id)
      if (!goal || goal.archived) throw new HttpError('目标已删除或归档')
      if (s.timer && s.tasks.some((t) => t.id === s.timer?.task && t.goal === goal.id))
        throw new HttpError('请先结束本目标正在进行的专注。')
      if (!s.wins.some((w) => w.id === goal.winId)) {
        const win = goalWin(goal, s.tasks, v.note, s.today)
        s.wins.unshift({ ...win, version: 1 })
        goal.winId = win.id
      }
      goal.archived = true
      goal.completedOn = s.today
      for (const p of s.plans) if (p.goal === v.id && !p.deleted) p.paused = true
      break
    }
    case 'createGoals': {
      const issue = goalBatchIssue(v.items, s.goals)
      if (issue) throw new HttpError(issue, 409)
      const drafts: Draft[] = []
      for (const { name, metric, category, steps } of v.items) {
        const goal = id()
        s.goals.push({ id: goal, name: name.trim(), metric: metric.trim(), category, archived: false })
        for (const step of steps ?? []) drafts.push({ ...step, category, goal })
      }
      if (drafts.length) apply(s, { kind: 'create', input: { items: drafts, allowSimilar: v.allowSimilar } })
      break
    }
    case 'goal': {
      if (s.goals.some((g) => g.id === v.id && g.category !== v.category) && goalHasLinks(s, v.id))
        throw new HttpError('目标已关联任务或计划，无法更换类型')
      const old = s.goals.find((g) => g.id === v.id)
      update(s.goals, { ...v, winId: old?.winId, completedOn: v.archived ? old?.completedOn : undefined })
      if (v.archived) for (const p of s.plans) if (p.goal === v.id) p.paused = true
      break
    }
    case 'orderGoals':
      s.goals.sort(
        (a, b) =>
          (a.archived ? Infinity : v.ids.indexOf(a.id)) - (b.archived ? Infinity : v.ids.indexOf(b.id)),
      )
      break
    case 'deleteGoal': {
      const goal = s.goals.find((g) => g.id === v.id)!
      if (goalHasLinks(s, v.id)) {
        let target = v.transferTo
        if (!target && v.newGoalName?.trim()) {
          target = id()
          s.goals.push({
            id: target,
            name: v.newGoalName.trim(),
            category: goal.category,
            metric: '',
            archived: false,
          })
        }
        if (
          !target ||
          !s.goals.some(
            (g) => g.id === target && g.id !== v.id && g.category === goal.category && !g.archived,
          )
        )
          throw new HttpError('请先选择同类型的接收目标')
        for (const item of [...s.tasks, ...s.plans])
          if (item.goal === v.id) {
            item.goal = target
            item.version++
          }
      }
      s.goals = s.goals.filter((g) => g.id !== v.id)
      break
    }
    case 'create':
      for (const item of v.items) {
        check(item)
        const old: Draft[] = item.days.length
          ? s.plans.filter((p) => !p.paused && !p.deleted)
          : s.tasks.filter((t) => !t.deleted && !t.skipped)
        if (!v.allowSimilar && old.some((d) => sameSchedule(d, item)))
          throw new HttpError('已有相似安排「' + item.name + '」，仍要创建吗？', 409)
        if (item.days.length) s.plans.push({ ...item, id: id(), version: 1, paused: false, deleted: false })
        else
          s.tasks.push({
            ...newTask(item, id(), Date.now() + s.tasks.length),
            version: 1,
            jobId: v.jobId,
            status: v.status || 0,
            doneAt: v.status === 2 ? new Date().toISOString() : '',
          })
      }
      break
    case 'plan':
      check(v)
      if (!v.days.length) throw new HttpError('请至少选择一个重复日期')
      update(s.plans, { ...v, version: v.version + 1 })
      break
    case 'task': {
      check(v)
      if ((v.skipped || v.deleted) && s.timer?.task === v.id)
        throw new HttpError('请先结束这项任务的专注计时。')
      if (v.total && v.total < v.count) throw new HttpError('完成项数不能大于总项数')
      if (v.reported && v.category === 2 && (!v.first.trim() || !v.second.trim()))
        throw new HttpError('交付前请补充学习收获和验证结果，也可以只存草稿')
      const old = s.tasks.find((t) => t.id === v.id)
      if (old && old.version !== v.version) throw new HttpError('任务有变化，请重新打开', 409)
      update(s.tasks, {
        ...v,
        version: v.version + 1,
        days: [],
        doneAt: v.status === 2 ? old?.doneAt || new Date().toISOString() : '',
      })
      break
    }
    case 'win':
      if (v.day > s.today) throw new HttpError('成就日期不能晚于今天')
      update(s.wins, { ...v, version: v.version + 1 })
      break
    case 'job': {
      const old = s.jobs.find((j) => j.id === v.id)
      const history = old?.history || []
      if (old?.stage !== v.stage) history.push({ stage: v.stage, day: s.today })
      const problem = jobIssue(v, s.today)
      if (problem) throw new HttpError(problem)
      if ((old?.version ?? 0) !== v.version) throw new HttpError('这条记录已更新，请重新打开。', 409)
      update(s.jobs, { ...normalizeJob(v, s.today), version: v.version + 1, history })
      break
    }
    case 'letter':
      if (v.day <= s.today) throw new HttpError('请选择明天或更晚的开信日期')
      s.letters.unshift({ ...v, sent: s.today, version: 1 })
      break
    case 'removeRecord':
      if (v.kind === 'job') {
        s.jobs = s.jobs.filter((j) => j.id !== v.id)
        for (const t of s.tasks) if (t.jobId === v.id) delete t.jobId
      }
      if (v.kind === 'win') s.wins = s.wins.filter((w) => w.id !== v.id)
      if (v.kind === 'letter') s.letters = s.letters.filter((l) => l.id !== v.id)
      break
    case 'timer': {
      const seconds = s.sessions.reduce((n, x) => n + (x.task === v.task ? x.seconds : 0), 0)
      const result = timerChange(s.timer, v, s.tasks, seconds)
      s.timer = result.timer
      if (result.task) update(s.tasks, result.task)
      if (result.session) s.sessions.unshift(result.session)
      break
    }
  }
}
// No storage adapter or network fallback. Publish a new snapshot only if the whole operation succeeds.
export function demoRequest(kind: string, input: unknown, key: string) {
  state ??= example()
  tick(state)
  if (kind === 'state') {
    const copy = structuredClone(state)
    copy.tasks = copy.tasks.filter((t) => !t.deleted || t.routine)
    copy.plans = copy.plans.filter((p) => !p.deleted)
    for (const l of copy.letters) if (l.day > copy.today) delete l.body
    return copy
  }
  if (kind === 'undo') {
    if (!undo || undo.key !== (input as Payload<'undo'>).command)
      throw new HttpError('操作已变化，请重试', 409)
    state = undo.before
    undo = undefined
    return {}
  }
  const previousCount = state.goals.length
  const next = structuredClone(state)
  apply(next, { kind, input: structuredClone(input) } as Operation)
  undo = [
    'startGoal',
    'createGoals',
    'completeGoal',
    'goal',
    'orderGoals',
    'deleteGoal',
    'prefs',
    'create',
    'task',
    'plan',
  ].includes(kind)
    ? { key, before: state }
    : undefined
  state = next
  return {
    command: undo?.key,
    ids:
      kind === 'startGoal' || kind === 'createGoals' ? next.goals.slice(previousCount).map((g) => g.id) : [],
  }
}
