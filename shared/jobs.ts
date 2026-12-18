import { date, timeNow } from './domain.ts'
import { rounds, type Interview, type JobDraft } from './life.ts'

export function newRound(round: number): Interview {
  return { round, day: '', time: '', place: '', note: '', result: '待面试' }
}
export function interviewList(j: JobDraft): Interview[] {
  // Only jobs saved before the timeline was introduced lack this array.
  if (j.interviews) return [...j.interviews].sort((a, b) => a.round - b.round)
  return j.interview || j.time ? [{ ...newRound(0), day: j.interview, time: j.time }] : []
}
export function upcomingRounds(j: JobDraft, today: string, now = timeNow()) {
  return interviewList(j)
    .filter(
      (r) => r.result === '待面试' && (r.day > today || (r.day === today && (!r.time || r.time >= now))),
    )
    .sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time))
}
export function normalizeJob(j: JobDraft, day: string) {
  const interviews = interviewList(j)
  if (j.stage === 2 && !interviews.length) interviews.push(newRound(0))
  const next = upcomingRounds(j, day)[0] ?? interviews.findLast((r) => r.day)
  return {
    ...j,
    company: j.company.trim(),
    role: j.role.trim(),
    interviews,
    interview: next?.day || '',
    time: next?.time || '',
  }
}
export function jobIssue(j: JobDraft, today: string) {
  if (!j.company.trim() || !j.role.trim()) return '请填写公司和岗位名称'
  if (j.link && !/^https?:\/\/[^\s]+$/i.test(j.link)) return '请填写以 https:// 或 http:// 开头的岗位链接'
  const rows = interviewList(j)
  if ([j.applied, j.follow, ...rows.map((r) => r.day)].some((d) => d && !date(d).isValid))
    return '请检查日期是否有效'
  if (j.applied > today) return '投递日期不能晚于今天'
  if (new Set(rows.map((r) => r.round)).size !== rows.length) return '面试轮次不能重复'
  let lastDay = j.applied,
    lastTime = ''
  for (const r of rows) {
    if (r.time && !r.day) return '请选择' + rounds[r.round] + '的面试日期'
    if (!r.day || r.result === '已取消') continue
    if (r.day < lastDay || (lastDay === r.day && r.time && lastTime > r.time))
      return '请检查投递日期和各轮面试的先后顺序'
    lastDay = r.day
    lastTime = r.time
  }
}
