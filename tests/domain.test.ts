import { test, expect } from 'vitest'
import {
  empty,
  preview,
  instance,
  offset,
  board,
  type Plan,
  type Snapshot,
  today,
  frequencies,
} from '../shared/domain'
import { converse, extract } from '../shared/chat'
const start = '2026-12-17'
test('每周一三五按日历跨年，截止日包含当天', () => {
  const d = { ...empty('2026-12-30'), days: [1, 3, 5], end: '2027-01-04' }
  expect(preview(d, start, 4)).toEqual(['2026-12-30', '2027-01-01', '2027-01-04'])
  expect(frequencies(d.days)).toEqual('每周一、三、五')
})
test('跳过和改期不会在原日期生成第二次', () => {
  const p: Plan = { ...empty(start), days: [5], id: 'test', version: 1, deleted: false, paused: false }
  const day = offset(start, 1)
  const s: Snapshot = {
    plans: [p],
    tasks: [],
    today: start,
    model: '',
    aiRevision: '',
    worker: '',
    prefs: { quote: true, name: '', custom: '' },
    goals: [],
  }
  expect(board(s, day)).toHaveLength(1)
  s.tasks = [{ ...instance(p, day), skipped: true }]
  expect(board(s, day)).toHaveLength(0)
  s.tasks = [{ ...instance(p, day), day: offset(day, 1) }]
  expect(board(s, day)).toHaveLength(0)
  expect(board(s, offset(day, 1))).toHaveLength(1)
})
test('明天晚上七点、半小时和显式提醒', () => {
  expect(extract('明天晚上七点提醒我散步半小时', empty(start), start)).toMatchObject({
    day: '2026-12-18',
    time: '19:00',
    minutes: 30,
    remind: '19:00',
  })
  expect(extract('每周一三五下午三点半学习一个半小时', empty(start), start)).toMatchObject({
    time: '15:30',
    minutes: 90,
    days: [1, 3, 5],
  })
  expect(extract('下周一上午9:15复习20分钟', empty(start), start)).toMatchObject({
    day: '2026-12-21',
    time: '09:15',
    minutes: 20,
  })
})
test('把开始日、时长和周频率应用到正确的任务，支持后续调整', async () => {
  const a = await converse(
    {
      text: '从明天开始，每天早上八点去公园散步半小时，晚上七点健身一个小时，周一三五学习两个小时 Java。',
      items: [],
      history: [],
    },
    [],
  )
  expect(a.items.map((x) => x.name)).toEqual(['去公园散步', '健身', '学习 Java'])
  expect(a.items.map((x) => x.minutes)).toEqual([30, 60, 120])
  expect(a.items.map((x) => x.time)).toEqual(['08:00', '19:00', ''])
  expect(a.items.map((x) => x.days.length)).toEqual([7, 7, 3])
  expect(a.items.every((x) => x.day === offset(today(), 1))).toBe(true)
  const b = await converse({ text: '健身改成周一三五，其他不变', items: a.items, history: [] }, [])
  expect(b.items[1].days).toEqual([1, 3, 5])
  expect(b.items[0]).toEqual(a.items[0])
})

test('分开解释自动生成时刻和运动时间', async () => {
  const reply = await converse({ text: '每天早上6点生成晚上7点健身一小时', items: [], history: [] }, [])
  expect(reply.items).toHaveLength(1)
  expect(reply.items[0]).toMatchObject({ name: '健身', generate: '06:00', time: '19:00', minutes: 60 })
})
