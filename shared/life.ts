import { Type as T, type Static } from '@sinclair/typebox'

const id = T.String({ pattern: '^[a-zA-Z0-9._-]{1,90}$' })
const date = T.String({ pattern: '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$' })
const maybeDate = T.Union([date, T.Literal('')])
const line = T.String({ maxLength: 120 })
const required = T.String({ maxLength: 120, pattern: '\\S' })
const memo = T.String({ maxLength: 4000 })
const record = { id, version: T.Integer({ minimum: 0 }) }
export const stages = ['准备投递', '已投递', '面试中', '等待结果', '已获 Offer', '已结束'] as const
const clock = T.String({ pattern: '^$|^([01][0-9]|2[0-3]):[0-5][0-9]$' })
export const rounds = ['一轮', '二轮', '三轮', 'HR 面'] as const
const interviewSlot = T.Object({
  round: T.Integer({ minimum: 0, maximum: 3 }),
  day: maybeDate,
  time: clock,
  place: line,
  note: T.String({ maxLength: 1000 }),
  result: T.Union([
    T.Literal('待面试'),
    T.Literal('待反馈'),
    T.Literal('通过'),
    T.Literal('未通过'),
    T.Literal('已取消'),
  ]),
})
export type Interview = Static<typeof interviewSlot>
const job = T.Object({
  ...record,
  company: required,
  role: required,
  stage: T.Integer({ minimum: 0, maximum: stages.length - 1 }),
  salary: line,
  place: line,
  link: T.String({ maxLength: 1500 }),
  resume: line,
  contact: line,
  applied: maybeDate,
  follow: maybeDate,
  interview: maybeDate,
  time: clock,
  interviews: T.Optional(T.Array(interviewSlot, { maxItems: 4 })),
  source: T.Optional(line),
  experience: T.Optional(line),
  education: T.Optional(line),
  jobType: T.Optional(line),
  address: T.Optional(line),
  industry: T.Optional(line),
  funding: T.Optional(line),
  scale: T.Optional(line),
  recruiter: T.Optional(line),
  skills: T.Optional(T.String({ maxLength: 500 })),
  benefits: T.Optional(T.String({ maxLength: 500 })),
  description: T.Optional(memo),
  details: memo,
  review: memo,
  next: line,
})
const win = T.Object({
  ...record,
  title: required,
  day: date,
  body: memo,
  color: T.Integer({ minimum: 0, maximum: 4 }),
})
const letter = T.Object({
  id,
  title: required,
  day: date,
  body: T.String({ maxLength: 8000, pattern: '\\S' }),
})
export const moods = ['开心', '平静', '一般', '低落', '焦虑'] as const
export type Mood = { day: string; feeling: number; note: string; version: number }
export const lifePayloads = {
  mood: T.Object({
    day: date,
    version: record.version,
    feeling: T.Union([T.Integer({ minimum: 0, maximum: moods.length - 1 }), T.Null()]),
    note: T.String({ maxLength: 300 }),
  }),
  job,
  win,
  letter,
  removeRecord: T.Object({
    ...record,
    kind: T.Union([T.Literal('job'), T.Literal('win'), T.Literal('letter')]),
  }),
  timer: T.Object({
    task: id,
    revision: T.String({ maxLength: 60 }),
    action: T.Union([
      T.Literal('start'),
      T.Literal('pause'),
      T.Literal('resume'),
      T.Literal('finish'),
      T.Literal('discard'),
    ]),
    minutes: T.Optional(T.Integer({ minimum: 0, maximum: 180 })),
    note: T.Optional(T.String({ maxLength: 500 })),
    complete: T.Optional(T.Boolean()),
  }),
}
export type JobDraft = Static<typeof job>
export type Job = JobDraft & { history: { stage: number; day: string }[] }
export type Win = Static<typeof win>
export type Letter = Omit<Static<typeof letter>, 'body'> & { body?: string; sent: string; version: number }
export type Timer = { task: string; since: number | null; elapsed: number; minutes: number; revision: string }
export type Session = {
  id: string
  task: string
  day: string
  seconds: number
  category: number
  name: string
  note: string
}
export type Extras = {
  moods: Mood[]
  jobs: Job[]
  wins: Win[]
  letters: Letter[]
  timer: Timer | null
  sessions: Session[]
  serverTime: number
}
export const elapsedMs = (timer: Timer, now: number) =>
  Math.min(
    (timer.minutes || 1440) * 60000,
    timer.elapsed + (timer.since === null ? 0 : Math.max(0, now - timer.since)),
  )
export function duration(seconds: number) {
  if (seconds < 60) return seconds + ' 秒'
  const m = Math.floor(seconds / 60)
  return (
    (m >= 60 ? Math.floor(m / 60) + ' 小时 ' : '') +
    (m % 60 ? (m % 60) + ' 分钟' : '') +
    (seconds % 60 ? ' ' + (seconds % 60) + ' 秒' : '')
  )
}
export const stageOf = (n: number) => (n === 0 ? 0 : n < 5 ? 1 : n < 15 ? 2 : n < 35 ? 3 : n < 75 ? 4 : 5)
export const treeNames = ['初芽', '新叶', '抽枝', '繁茂', '开花', '结果']
