import { Type as T, type Static } from '@sinclair/typebox'
const token = '^[a-zA-Z0-9._-]{1,90}$'
const record = { id: T.String({ pattern: token }), version: T.Integer({ minimum: 0, maximum: 1e8 }) }
const str = (maxLength: number) => T.String({ maxLength })
export const resumeSchema = T.Object({
  ...record,
  title: T.String({ pattern: '\\S', maxLength: 100 }),
  person: str(150),
  contact: str(1200),
  theme: T.Integer({ minimum: 0, maximum: 2 }),
  parts: T.Array(T.Object({ heading: str(80), body: str(24000) }), { maxItems: 40 }),
  jobId: T.String({ pattern: '^$|' + token }),
  jd: str(9000),
  parent: T.String({ pattern: '^$|' + token }),
})
export type Resume = Static<typeof resumeSchema>
export type SavedResume = Resume & { updated: string }
export const resumeDelete = T.Object(record)
export function checkResume(v: Resume) {
  if (!v.title.trim()) return '请给这个版本起个名字'
  if (!v.person.trim() && !v.parts.some((p) => p.body.trim())) return '请先填写简历内容'
  if (
    v.parts.length > 40 ||
    v.parts.some((p) => p.heading.length > 80) ||
    v.parts.reduce((s, p) => s + p.body.length, 0) > 24000
  )
    return '请将简历精简到 40 个板块、正文 24000 字以内'
  if (v.person.length > 150 || v.contact.length > 1200 || v.jd.length > 9000 || v.title.length > 100)
    return '请检查姓名、联系信息、岗位或版本名长度'
  if (JSON.stringify(v).includes('\\u0000')) return '请清除文本中的空字符'
}
export const resumeAiSchema = T.Object({
  jd: str(0),
  lines: T.Array(T.Object({ id: T.Integer({ minimum: 0, maximum: 24400 }), text: str(2300) }), {
    minItems: 1,
    maxItems: 1,
  }),
})
export type ResumeInput = Static<typeof resumeAiSchema>

export const themes = [
  { name: '松青', color: '#166552' },
  { name: '深海', color: '#235383' },
  { name: '极简', color: '#20252B' },
]
export function printable(v: Resume) {
  return v.parts.filter((p) => p.body.trim())
}
