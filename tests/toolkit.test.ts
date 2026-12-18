import { describe, it, expect } from 'vitest'
import { ideas, interests, pickIdea } from '../client/ideas'
import { analyze } from '../client/skillPlan'

describe('职业技能地图', () => {
  it('识别中英文术语、去重，避免薪资和福利干扰', () => {
    const skills = analyze(
      '技能：React、TypeScript、Vue3、SQL、Python、SQL，五险一金，3 年工作经验，内容运营。',
      'React,虚构技术',
    ).map((s) => s.skill)
    expect(skills).toEqual(['React', 'TypeScript', 'Vue3', 'SQL', 'Python', '内容运营'])
  })
  it('助手返回整句时保留独立技能并去掉同义重复', () => {
    const text = '数据分析师。熟练使用 SQL、Python 与 Excel，能独立完成用户分析和数据可视化，具备沟通能力。'
    const model = '熟练使用 SQL、Python 与 Excel、能独立完成用户分析和数据可视化、具备沟通能力'
    expect(analyze(text, model)).toEqual(analyze(text))
    expect(analyze(text, model)).toHaveLength(7)
  })
  it('可输入自由文本、学习非技术兴趣，不把子串误作技能', () => {
    expect(analyze('我想学习陶艺')[0].skill).toBe('陶艺')
    expect(
      analyze('熟悉Figma，能使用Django，熟悉MySQL数据库，精通沟通技巧').map((s) => s.skill),
    ).not.toContain('Go')
    expect(analyze('薪资待遇，五险一金，本科及以上')).toEqual([])
    expect(
      analyze('邮箱 test@example.com，电话 13800000000，20-35K，熟悉 React、TypeScript').map((t) => t.skill),
    ).toEqual(['React', 'TypeScript'])
  })
})
it('盲盒兴趣分类丰富且最近建议优先去重', () => {
  expect(interests).toHaveLength(12)
  expect(new Set(ideas.map((x) => x.name)).size).toBe(120)
  for (const topic of interests) {
    const seen: string[] = []
    for (let i = 0; i < 10; i++) {
      const x = pickIdea(topic, seen, () => 0)
      expect(x.topic).toBe(topic)
      expect(seen).not.toContain(x.name)
      seen.push(x.name)
    }
    expect(pickIdea(topic, seen).name).not.toBe(seen.at(-1))
  }
})
