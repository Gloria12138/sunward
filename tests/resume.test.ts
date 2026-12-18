import { test, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { parseReview } from '../shared/resumeAI'
import { checkResume, type Resume } from '../shared/resume'

test('从真实行匹配建议，忽略无源行、重复项、数字和职责升级', () => {
  const source = {
    lines: [{ id: 3, text: '参与 3 个项目，整理约 20 张报表。' }],
    jd: '熟悉用户分析，SQL 优先',
  }
  for (const text of [
    '负责 3 个项目，整理约 20 张报表。',
    '主导 3 个项目，整理约 20 张报表。',
    '整理约 200 张报表',
    '整理 20 张报表',
    'SQL 优先',
  ]) {
    expect(parseReview(JSON.stringify({ edits: [{ id: 3, text }] }), source).blocked).toBe(1)
  }
  const result = parseReview(
    JSON.stringify({
      edits: [
        { id: 1, text: '无此行' },
        { id: 3, text: '在参与的 3 个项目中整理约 20 张报表。' },
        { id: 3, text: '重复行' },
      ],
      matches: [
        { requirement: '用户分析', id: 3 },
        { requirement: '虚构关键词', id: 3 },
      ],
    }),
    source,
  )
  expect(result.edits).toHaveLength(1)
  expect(result.edits[0].before).toBe(source.lines[0].text)
  expect(result.matches).toHaveLength(1)
  expect(() => parseReview('这不是简历', source)).toThrow()
})
test('版本名称、正文数量、空简历和过长文件边界', () => {
  const v: Resume = {
    id: 'a',
    title: '测试',
    contact: '',
    jd: '',
    version: 0,
    theme: 1,
    jobId: '',
    parent: '',
    person: '',
    parts: [{ heading: '经历', body: '学习成果' }],
  }
  expect(checkResume(v)).toBeUndefined()
  expect(checkResume({ ...v, title: '   ' })).toBeTruthy()
  expect(checkResume({ ...v, parts: [] })).toBeTruthy()
  expect(checkResume({ ...v, parts: new Array(41).fill(v.parts[0]) })).toBeTruthy()
})
test('中文字体的每个字形按双字节对齐，避免生成短 loca 字形表时漏字', () => {
  const ttf = readFileSync('public/studio/NotoSansSC.ttf')
  const tables = Array.from({ length: ttf.readUInt16BE(4) }, (_, i) => 12 + 16 * i)
  const at = tables.find((n) => ttf.toString('ascii', n, n + 4) === 'loca')!
  const head = tables.find((n) => ttf.toString('ascii', n, n + 4) === 'head')!
  const long = ttf.readInt16BE(ttf.readUInt32BE(head + 8) + 50)
  const start = ttf.readUInt32BE(at + 8),
    size = ttf.readUInt32BE(at + 12)
  expect(size).toBeGreaterThan(40000)
  if (long)
    for (let i = start; i < start + size; i += 4) if (ttf.readUInt32BE(i) % 2) throw Error('未对齐的中文字形')
})
