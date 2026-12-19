import { test, expect, vi } from 'vitest'
import { converse, type Meaning } from '../shared/chat'
import { today, offset } from '../shared/domain'

const text = '在创业项目下边创建几个任务，开发部署向晴任务管理系统。'
const goal = { id: 'b', name: '创业项目', category: 1, archived: false, metric: '' }
const goals = [{ ...goal, name: 'AI博主', id: 'a' }, goal]
const service = { id: 'public', name: '向晴免费 AI', url: '', model: 'GLM-4.7-Flash', apiKey: '' }
const input = { text, items: [], history: [] }
test('已有目标优先于分类，模型可以拆解没有连词的句子，改期也保留目标', async () => {
  const names = ['梳理向晴需求', '开发任务管理功能', '部署向晴到服务器']
  const infer = async (): Promise<Meaning> => ({
    intent: 'tasks',
    engine: '智谱 · glm-4.7-flash',
    reply: '',
    items: names.map((title) => ({ title, category: '学习', step: '第一步' + title })),
  })
  const { items, engine } = await converse(input, goals, service, infer)
  expect(engine).toContain('智谱')
  expect(items.map((t) => t.name)).toEqual(names)
  expect(items.every((t) => t.goal === 'b' && t.category === 1 && t.next === '第一步' + t.name)).toBe(true)
  const updated = await converse({ ...input, text: '第二项改到明天', items }, goals)
  expect(updated.items[1]).toMatchObject({ goal: 'b', day: offset(today(), 1) })
  expect(updated.items[0]).toEqual(items[0])
})
test('离线、模型异常、空草稿和单项错误意图都能保留两个动作', async () => {
  const missing = async (): Promise<Meaning> => ({
    intent: 'tasks',
    reply: '',
    items: [{ title: '创建目标', step: '', category: '工作' }],
  })
  for (const result of [
    await converse(input, goals),
    await converse(input, goals, service, missing),
    await converse(input, goals, service, async () => {
      throw Error('offline')
    }),
  ]) {
    expect(result.items.map((t) => [t.name, t.goal])).toEqual([
      ['开发向晴任务管理系统', 'b'],
      ['部署向晴任务管理系统', 'b'],
    ])
  }
})
test('编号、单项、频率、日期与归属明确时遵循原话，找不到唯一目标先询问', async () => {
  const ask = (text: string) => converse({ ...input, text }, goals)
  const list = await ask('请帮我在「创业项目」下方新增三项任务：1. 明天写介绍 2. 测试页面 3. 部署站点')
  expect(list.items.map((t) => t.name)).toEqual(['写介绍', '测试页面', '部署站点'])
  expect(list.items.every((t) => t.day === offset(today(), 1) && t.goal === 'b')).toBe(true)
  const single = await ask('给创业项目目标添加任务，每周1、3、6复盘30分钟')
  expect(single.items).toMatchObject([{ goal: 'b', name: '复盘', days: [1, 3, 6], minutes: 30 }])
  const infer = vi.fn()
  for (const unavailable of [[], [{ ...goal, archived: true }], [goal, { ...goal, id: 'other' }]]) {
    expect((await converse(input, unavailable, service, infer)).items).toEqual([])
  }
  expect(infer).not.toHaveBeenCalled()
  expect((await ask('给创业项目添加几个任务')).items).toEqual([])
})
test('限流后不伪装模型成功', async () => {
  await expect(
    converse(input, goals, service, async () => {
      throw Object.assign(Error('已超出限制'), { status: 429 })
    }),
  ).rejects.toThrow('已超出限制')
})
