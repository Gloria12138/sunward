import { date, offset, type Task } from './domain.ts'
export const periods = ['日', '周', '月', '季度', '年', '全部', '自定义'] as const
export const units = ['day', 'week', 'month', 'quarter', 'year'] as const
export function rangeFor(mode: number, anchor: string, first: string, last: string) {
  if (mode === 5) return { start: '', end: '' }
  if (mode === 6) return { start: first, end: last }
  const day = date(anchor),
    unit = units[mode]
  return { start: day.startOf(unit).toISODate()!, end: day.endOf(unit).toISODate()! }
}
export function nextPeriod(mode: number, anchor: string, step: number) {
  const unit = units[mode]
  return date(anchor)
    .startOf(unit)
    .plus({ [unit]: step })
    .toISODate()!
}
export function spanLabel(start: string, end: string) {
  if (!start && !end) return '全部时间'
  if (!start || !end || start > end) return '请选择有效的时间范围'
  const fmt = (s: string) => s.replaceAll('-', '.')
  return start === end ? fmt(start) : fmt(start) + ' — ' + fmt(end)
}
export const recorded = (t: Task) => !t.deleted && !t.skipped
export function outcomeDay(t: Task) {
  return t.status === 2 && t.doneAt ? date(t.doneAt).toISODate() || t.day : t.day
}
export function sevenDays(today: string, tasks: Task[]) {
  const counts = new Map<string, number>()
  for (const t of tasks)
    if (recorded(t) && t.status === 2) {
      const day = outcomeDay(t)
      counts.set(day, (counts.get(day) || 0) + 1)
    }
  return Array.from({ length: 7 }, (_, i) => {
    const day = offset(today, i - 6)
    return { day, count: counts.get(day) || 0 }
  })
}
