import { test, expect, vi } from 'vitest'
import { converse } from '../shared/chat'
import { empty, every } from '../shared/domain'

const ask = (text: string) => converse({ text, items: [], history: [] }, [])

test('编号、转义符和中英文括号均不应变成任务标题', async () => {
  const text = String.raw`帮我创建几个目标：\
1\. ai博主\
2\. 创业项目\
3\. 面试（复习八股文、刷算法题、agent面试题）\
4\. 健康（每天出去亲近自然30分钟，每周1、3、6健身）\
5.学习(每天学习使用一款ai工具)`
  const infer = vi.fn()
  const result = await converse(
    { text, items: [{ ...empty(), name: '上一条任务' }], history: [] },
    [],
    { id: 'local', model: 'local', apiKey: '', url: '', name: '本地模型' },
    infer,
  )
  expect(infer).not.toHaveBeenCalled()
  expect(result.items).toEqual([])
  expect(result.goals?.map((g) => g.name)).toEqual(['ai博主', '创业项目', '面试', '健康', '学习'])
  expect(result.goals?.[2].steps.map((s) => s.name)).toEqual(['复习八股文', '刷算法题', 'agent面试题'])
  expect(result.goals?.[3].steps).toMatchObject([
    { name: '出去亲近自然', days: every, minutes: 30 },
    { name: '健身', days: [1, 3, 6] },
  ])
  expect(result.goals?.[4].steps).toMatchObject([{ name: '学习使用一款ai工具', days: every }])
})
test.each([
  ['新建一个目标：阅读', ['阅读']],
  ['帮我建一个叫晨读的目标', ['晨读']],
  ['帮我新建一个健康目标（每天运动30分钟）', ['健康']],
  ['添加两个目标：摄影和编程', ['摄影', '编程']],
  ['创建目标：生活与家人、健身（每周 1, 3, 6 健身）、项目', ['生活与家人', '健身', '项目']],
  ['请帮我创建以下目标\n- 阅读\n- 写作', ['阅读', '写作']],
])('解析 %s', async (text, names) => {
  const result = await ask(text)
  expect(result.goals?.map((g) => g.name)).toEqual(names)
  expect(result.items).toEqual([])
})
test('缺少标题或括号未闭合时请用户补充，不生成任务', async () => {
  for (const text of ['创建目标', '帮我新建几个目标：', '新增目标：跑步（每天跑步']) {
    const result = await ask(text)
    expect(result.goals).toEqual([])
    expect(result.items).toEqual([])
  }
})
test('给已有目标安排任务和数字星期走原任务流程', async () => {
  const g = { id: 'g1', name: '健康生活', category: 3, archived: false, metric: '' }
  const result = await converse(
    { text: '给健康生活目标添加任务，每周1、3、6健身30分钟', items: [], history: [] },
    [g],
  )
  expect(result.goals).toBeUndefined()
  expect(result.items.at(-1)).toMatchObject({ goal: 'g1', days: [1, 3, 6], minutes: 30 })
  expect((await ask('创建任务：明天完成目标管理页面')).goals).toBeUndefined()
})
