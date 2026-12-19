import { lifePayloads } from './life.ts'
import { DateTime } from 'luxon'
import { Type as T, type Static } from '@sinclair/typebox'
export const labels = ['求职', '工作', '学习', '健康', '生活'] as const
export const columns = ['待开始', '进行中', '已完成']
export const zone = 'Asia/Shanghai'
export const today = () => DateTime.now().setZone(zone).toISODate()!
export const date = (d: string) => DateTime.fromISO(d, { zone })
export const offset = (d: string, n: number) => date(d).plus({ days: n }).toISODate()!
export const dateLabel = (d: string) => date(d).setLocale('zh-CN').toFormat('M月d日 ccc')
export const timeNow = () => DateTime.now().setZone(zone).toFormat('HH:mm')
export const daysOfWeek = ['一', '二', '三', '四', '五', '六', '日']
export const every = [1, 2, 3, 4, 5, 6, 7]
export const frequencies = (a: number[]) =>
  a.length === 0
    ? '单次'
    : a.length === 7
      ? '每天'
      : a.join() === '1,2,3,4,5'
        ? '周一至周五'
        : a.join() === '6,7'
          ? '周末'
          : '每周' + a.map((n) => daysOfWeek[n - 1]).join('、')
export const prompts = [
  ['进展或投递结果', '正在等什么？', '下次跟进'],
  ['完成了多少？', '遇到了什么问题？', '下一步'],
  ['学到了什么？', '交付物与验证结果', '下一步练习'],
  ['今天的感受', '具体活动', '下次想做什么？'],
  ['想留下的回忆', '还有什么想说的？', '下一步'],
]
const id = T.String({ maxLength: 90, pattern: '^[a-zA-Z0-9._-]+$' })
const day = T.String({ pattern: '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$' })
const hour = T.String({ pattern: '^([01][0-9]|2[0-3]):[0-5][0-9]$' })
const time = T.Union([hour, T.Literal('')])
const minutes = T.Integer({ minimum: 0, maximum: 1440 })
const text = T.String({ maxLength: 4000 })
const name = T.String({ maxLength: 120, minLength: 1, pattern: '\\S' })
const category = T.Integer({ minimum: 0, maximum: 4 })
const state = T.Integer({ minimum: 0, maximum: 2 })
const fields = {
  name,
  category,
  goal: id,
  day,
  time,
  minutes,
  days: T.Array(T.Integer({ minimum: 1, maximum: 7 }), { maxItems: 7, uniqueItems: true }),
  generate: hour,
  end: T.Union([day, T.Literal('')]),
  remind: time,
  next: text,
}
export const draftSchema = T.Object(fields)
export type Draft = Static<typeof draftSchema>
export const empty = (day = today(), category = 4, goal = ''): Draft => ({
  name: '',
  day,
  category,
  goal,
  time: '',
  minutes: 0,
  days: [],
  end: '',
  generate: '00:00',
  remind: '',
  next: '',
})
export const goalSchema = T.Object({
  id,
  name,
  category,
  archived: T.Boolean(),
  metric: T.String({ maxLength: 200 }),
})
export type Goal = Static<typeof goalSchema> & { position?: number; completedOn?: string; winId?: string }
export type GoalInput = Pick<Goal, 'name' | 'category' | 'metric'>
export const goalNameKey = (value: string) =>
  value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
export function goalBatchIssue(items: (GoalInput & { steps?: GoalStep[] })[], goals: Goal[]) {
  if (items.length > 50) return '一次最多创建 50 个目标。'
  if (items.reduce((n, g) => n + (g.steps?.length ?? 0), 0) > 15)
    return '一次最多附带 15 项安排，请减少安排或只创建目标。'
  const names = new Set(goals.filter((g) => !g.archived).map((g) => goalNameKey(g.name)))
  for (const item of items) {
    const key = goalNameKey(item.name)
    if (!key) return '请填写自定义目标的名称，或移除空白目标。'
    if (item.name.length > 120 || item.metric.length > 200)
      return '目标名称最多 120 个字，描述最多 200 个字。'
    if (names.has(key)) return '「' + item.name.trim() + '」已存在，请换个名称或取消重复选择。'
    names.add(key)
  }
}
export const planSchema = T.Object({
  ...fields,
  id,
  paused: T.Boolean(),
  version: T.Integer(),
  deleted: T.Boolean(),
})
export type Plan = Static<typeof planSchema>
export const taskSchema = T.Object({
  ...fields,
  id,
  status: state,
  rank: T.Number(),
  version: T.Integer(),
  routine: T.String({ maxLength: 90 }),
  occurrence: T.String({ maxLength: 10 }),
  deleted: T.Boolean(),
  skipped: T.Boolean(),
  real: T.Union([minutes, T.Null()]),
  first: text,
  second: text,
  link: T.String({ maxLength: 1500 }),
  count: T.Integer({ minimum: 0, maximum: 999999 }),
  total: T.Integer({ minimum: 0, maximum: 999999 }),
  reported: T.Boolean(),
  step: text,
  jobId: T.Optional(id),
  follow: T.Union([day, T.Literal('')]),
  doneAt: T.String({ maxLength: 40 }),
  entries: T.Array(T.Object({ at: T.String({ maxLength: 40 }), note: text }), { maxItems: 100 }),
})
export type Task = Static<typeof taskSchema>
export const newTask = (d: Draft, id: string, rank: number = Date.now()): Task => ({
  ...d,
  id,
  status: 0,
  rank,
  version: 0,
  routine: '',
  occurrence: '',
  deleted: false,
  skipped: false,
  real: null,
  first: '',
  second: '',
  link: '',
  count: 0,
  total: 0,
  reported: false,
  step: '',
  follow: '',
  doneAt: '',
  entries: [],
})
const theme = T.Union([T.Literal('jade'), T.Literal('coast'), T.Literal('apricot'), T.Literal('iris')])
export type Prefs = { name: string; quote: boolean; custom: string; theme?: Static<typeof theme> }
export type AIProvider = {
  id: string
  name: string
  url: string
  model: string
  backup?: boolean
  backups?: string[]
}
export function fallbackNote(service?: AIProvider) {
  const names = service?.backups ?? (service?.backup ? ['阿里云百炼'] : [])
  return names.length ? '，服务不可用时可转至' + names.join('、') : ''
}
export const publicLimits = { daily: 10, guest: 3, rpm: 5 }
export type AISettings = {
  providers: AIProvider[]
  provider: string
  model: string
  revision: string
  configured: boolean
  unsupported?: boolean
  verifiedImageModel?: string
  available: boolean
}
export type Snapshot = {
  tasks: Task[]
  plans: Plan[]
  goals: Goal[]
  prefs: Prefs
  today: string
  worker: string
  aiRevision: string
  model: string
}
export function occurs(p: Draft, d: string) {
  return d >= p.day && (!p.end || d <= p.end) && p.days.includes(date(d).weekday)
}
export function preview(p: Draft, from: string, howMany = 3) {
  if (!p.days.length) return [p.day]
  let cur = from > p.day ? from : p.day
  const list: string[] = []
  for (
    let i = 0;
    i < howMany * 7 + 1 && cur && list.length < howMany && (!p.end || cur <= p.end);
    i++, cur = offset(cur, 1)
  ) {
    if (occurs(p, cur)) list.push(cur)
  }
  return list
}
export function instance(p: Plan, d: string) {
  return { ...newTask(p, p.id + '.' + d, Date.parse(d)), day: d, routine: p.id, occurrence: d, days: [] }
}
export function goalHasLinks(s: Pick<Snapshot, 'tasks' | 'plans'>, id: string) {
  return (
    s.tasks.some((item) => item.goal === id && !item.deleted) ||
    s.plans.some((item) => item.goal === id && !item.deleted)
  )
}
export function groupByGoal(s: Snapshot) {
  const groups = new Map(s.goals.filter((g) => !g.archived).map((g) => [g.id, [] as Task[]]))
  for (const t of s.tasks) if (!t.deleted && !t.skipped) groups.get(t.goal)?.push(t)
  for (const tasks of groups.values())
    tasks.sort((a, b) => {
      if (a.status !== b.status) return a.status - b.status
      if (a.status !== 2) return byRank(a, b)
      return completionTime(b) - completionTime(a) || byRank(a, b)
    })
  return groups
}
function completionTime(t: Task) {
  // Older imports may only contain the planned day.
  return t.doneAt ? Date.parse(t.doneAt) : date(t.day).toMillis()
}
function byRank(a: Task, b: Task) {
  return a.rank - b.rank || a.id.localeCompare(b.id)
}
export function activeTasks(s: Pick<Snapshot, 'tasks' | 'goals'>) {
  const archived = new Set(s.goals.filter((g) => g.archived).map((g) => g.id))
  return s.tasks.filter((t) => !archived.has(t.goal))
}
export function goalWin(goal: Goal, tasks: Task[], note: string, day: string) {
  const progress = tasks.filter((t) => t.goal === goal.id && !t.deleted && !t.skipped)
  const summary = progress.length
    ? '完成 ' + progress.filter((t) => t.status === 2).length + ' / ' + progress.length + ' 件任务'
    : ''
  return {
    id: crypto.randomUUID(),
    version: 0,
    day,
    color: 0,
    title: ('完成目标 · ' + goal.name).slice(0, 120),
    body: [goal.metric, summary, note.trim()].filter(Boolean).join('\n'),
  }
}
export function board(s: Snapshot, d: string) {
  const items = activeTasks(s).filter((t) => t.day === d && !t.deleted && !t.skipped)
  if (d > s.today)
    for (const p of s.plans)
      if (
        !p.deleted &&
        !p.paused &&
        occurs(p, d) &&
        !s.tasks.some((t) => t.routine === p.id && t.occurrence === d)
      )
        items.push(instance(p, d))
  return items.sort(byRank)
}
export const cleanTitle = (s: string) => s.replace(/[\s，。！、,!?：:]/g, '').toLowerCase()
export const sameSchedule = (a: Draft, b: Draft) =>
  cleanTitle(a.name) === cleanTitle(b.name) &&
  a.time === b.time &&
  a.days.join() === b.days.join() &&
  (!a.days.length ? a.day === b.day : (!a.end || a.end >= b.day) && (!b.end || b.end >= a.day))
export type GoalStep = Omit<Draft, 'category' | 'goal'>
export type GoalSuggestion = GoalInput & { steps: GoalStep[] }
export type Proposal = {
  thought?: string
  goals?: GoalSuggestion[]
  id: string
  items: Draft[]
  message: string
  engine: string
}
export const idSchema = id
export const payloads = {
  ...lifePayloads,
  goal: goalSchema,
  startGoal: T.Object({
    goal: T.Pick(goalSchema, ['name', 'category', 'metric']),
    steps: T.Array(T.Pick(draftSchema, ['day', 'name', 'minutes', 'next']), { minItems: 1, maxItems: 15 }),
  }),
  createGoals: T.Object({
    items: T.Array(
      T.Object({
        name,
        category,
        metric: goalSchema.properties.metric,
        steps: T.Optional(T.Array(T.Omit(draftSchema, ['goal', 'category']), { maxItems: 15 })),
      }),
      { minItems: 1, maxItems: 50 },
    ),
    allowSimilar: T.Optional(T.Boolean()),
  }),
  completeGoal: T.Object({ id, note: T.String({ maxLength: 1000 }) }),
  orderGoals: T.Object({
    ids: T.Array(id, { uniqueItems: true }),
    previous: T.Array(id, { uniqueItems: true }),
  }),
  deleteGoal: T.Object({ id, transferTo: T.Optional(id), newGoalName: T.Optional(name) }),
  create: T.Object({
    items: T.Array(draftSchema, { minItems: 1, maxItems: 15 }),
    jobId: T.Optional(id),
    status: T.Optional(state),
    allowSimilar: T.Optional(T.Boolean()),
  }),
  task: taskSchema,
  plan: planSchema,
  prefs: T.Object({
    theme: T.Optional(theme),
    name: T.String({ maxLength: 32 }),
    quote: T.Boolean(),
    custom: T.String({ maxLength: 120 }),
  }),
  undo: T.Object({ command: id }),
  chat: T.Object({
    revision: T.Optional(T.String({ maxLength: 40 })),
    text: T.String({ minLength: 1, maxLength: 1000 }),
    items: T.Array(T.Object({ ...fields, goal: T.Union([id, T.Literal('')]) }), { maxItems: 15 }),
    history: T.Array(T.String({ maxLength: 1500 }), { maxItems: 8 }),
  }),
}
export type Payload<K extends keyof typeof payloads> = Static<(typeof payloads)[K]>
export function validateDraft(d: Draft) {
  if (!date(d.day).isValid || (d.end && (!date(d.end).isValid || d.end < d.day)))
    return '请检查开始和结束日期'
  d.name = d.name.trim()
  d.days.sort((a, b) => a - b)
  if (d.days.length && !preview(d, d.day, 1).length) return '这段时间内没有匹配的重复日期'
  if (d.days.length && d.remind && d.remind < d.generate) return '提醒时间要晚于或等于生成时间'
}
