import { test, expect } from 'vitest'
import { extractFields, importDraft, labeledJob, readLearningPlan } from '../shared/jobAI'
import { newRound, interviewList, upcomingRounds, normalizeJob, jobIssue } from '../shared/jobs'
import { jobFromOcr } from '../client/jobOcr'
import { example } from '../client/example'
const d = '2026-12-18'
test('兼容旧面试时间，删除后不再从旧字段生成', () => {
  const job = { ...example().jobs[0], interviews: undefined, interview: d, time: '15:30' }
  expect(interviewList(job)).toEqual([{ ...newRound(0), day: d, time: '15:30' }])
  expect(normalizeJob({ ...job, stage: 1, interviews: [] }, d)).toMatchObject({
    interviews: [],
    time: '',
    interview: '',
  })
})
test('待办按时间排序，过滤取消、已过期与已面完的场次', () => {
  const job = {
    ...example().jobs[0],
    applied: d,
    interviews: [
      { ...newRound(3), day: '2026-12-19', time: '14:00' },
      { ...newRound(2), day: d, time: '18:00', result: '已取消' as const },
      { ...newRound(0), day: d, time: '11:00' },
      { ...newRound(1), day: d, time: '14:30', result: '待反馈' as const },
    ],
  }
  expect(jobIssue(job, d)).toBeUndefined()
  expect(upcomingRounds(job, d, '11:15').map((r) => r.round)).toEqual([3])
  expect(upcomingRounds(job, d, '09:00').map((r) => r.round)).toEqual([0, 3])
})
test('文字保留薪资、职责和预约信息，不将经验区间视为日期', () => {
  const info = labeledJob(
    'BOSS直聘\n公司：青禾科技\n岗位：产品经理\n薪资：18-22K·14薪\n职位描述：\n设计表单\n数据埋点\n经验：3-5年\n已于2026年12月14日投递，明天下午2点半视频二面，12月22日 HR面 10:00',
    d,
  )
  expect(info).toMatchObject({
    company: '青禾科技',
    role: '产品经理',
    applied: '2026-12-14',
    salary: '18-22K·14薪',
    description: '设计表单\n数据埋点',
    experience: '3-5年',
    interviews: [
      { round: 1, day: '2026-12-19', time: '14:30' },
      { round: 3, day: '2026-12-22', time: '10:00' },
    ],
  })
  expect(labeledJob('招聘要求3-5年经验 可安排一轮面试', d).interviews).toBeUndefined()
})
test('模型不能指定主键、状态、历史、非法网址和无效预约', () => {
  const input = extractFields({
    company: '向晴',
    role: '设计师',
    history: ['x'],
    id: 'owner',
    stage: 4,
    link: 'data:text/html,x',
    interviews: [
      { round: 0, day: '2026-04-31', time: '00:00' },
      { round: 7, day: d },
    ],
    skills: ['图标', 'UI'],
  })
  expect(input).toEqual({ company: '向晴', role: '设计师', skills: '图标、UI' })
  expect(() => importDraft(example().jobs[0], {})).toThrow()
})
test('截图学习规划只保留技能相关字段，按名称去重并限制练习数量', () => {
  const result = readLearningPlan({
    role: '数据专员',
    skills: ['SQL', 'Excel'],
    id: 'other',
    company: 'A',
    contact: 'B',
    learningGoal: '制作周报',
    lessons: [
      { skill: ' SQL ', exercise: '对照数据' },
      { skill: 'sql', exercise: '重复项' },
      null,
      { skill: '无', exercise: '不相关' },
      ...Array.from({ length: 15 }, (_, i) => ({ skill: '练习' + i, exercise: '对照样例' })),
    ],
  })
  expect(result).not.toHaveProperty('company')
  expect(result).not.toHaveProperty('id')
  expect(result).not.toHaveProperty('contact')
  expect(result.skills).toBe('SQL、Excel')
  expect(result.lessons).toHaveLength(12)
  expect(result.lessons?.[0]).toEqual({ skill: 'SQL', exercise: '对照数据' })
  expect(result.lessons?.[1].skill).toBe('练习0')
  expect(() => readLearningPlan({ company: '青禾', role: '运营', lessons: [] })).toThrow(/没有读到/)
})

test('截图中的同一行可以拆出岗位和薪资、地点和经验，空白图片给出重试提示', () => {
  expect(jobFromOcr('岗位：数据分析师 18-25K\n地点：杭州 3-5 年 本科\n岗位职责\n使用 SQL', '')).toMatchObject(
    {
      role: '数据分析师',
      salary: '18-25K',
      place: '杭州',
      experience: '3-5 年',
      education: '本科',
      description: '使用 SQL',
    },
  )
  expect(jobFromOcr('前端工程师 ” 15-25K\n杭州·西湖区 | 3-5年 | 大专', '')).toMatchObject({
    role: '前端工程师',
    place: '杭州·西湖区',
    experience: '3-5年',
    education: '大专',
  })
  expect(() => jobFromOcr('   \n---', '')).toThrow('清晰')
})
