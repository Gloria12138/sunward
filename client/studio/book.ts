import { type Resume, type SavedResume } from '../../shared/resume'
import type { Job, Extras } from '../../shared/life'
import { outcomeDay, recorded } from '../../shared/growth'
import type { Task } from '../../shared/domain'
import { space, connect, local, storage } from '../account'

import { printable } from '../../shared/resume'
export const headings = ['个人优势', '工作经历', '项目经历', '教育经历', '专业技能']
export const blank = (): Resume => ({
  id: crypto.randomUUID(),
  version: 0,
  title: '我的简历',
  person: '',
  contact: '',
  parts: headings.map((heading) => ({ heading, body: '' })),
  theme: 0,
  jobId: '',
  jd: '',
  parent: '',
})
export const jobJD = (job?: Job) =>
  job
    ? [
        job.role,
        [job.education, job.experience, job.skills].filter(Boolean).join(' · '),
        job.description,
        job.details === job.description ? null : job.details,
      ]
        .filter(Boolean)
        .join('\n')
    : ''
export function copyOf(v: Resume, title: string, jobId = v.jobId, jd = v.jd): Resume {
  return {
    ...v,
    id: crypto.randomUUID(),
    version: 0,
    title: title.slice(0, 100),
    parent: v.parent || v.id,
    jobId,
    jd,
  }
}
export function emptyDoc(v: Resume) {
  return !v.person.trim() && !v.contact.trim() && !printable(v).length
}
export function materials(tasks: Task[], wins: Extras['wins']) {
  const list = tasks
    .filter((t) => recorded(t) && t.category <= 2 && (t.status === 2 || t.first || t.second || t.reported))
    .map((t) => ({
      id: t.id,
      day: outcomeDay(t),
      title: t.name,
      category: ['求职', '项目', '学习'][t.category],
      body: [t.first, t.category === 2 ? t.second : '', t.link].filter(Boolean).join('\n'),
    }))
  return list
    .concat(
      wins.map((w) => ({ id: 'win-' + w.id, day: w.day, title: w.title, category: '成就', body: w.body })),
    )
    .sort((a, b) => b.day.localeCompare(a.day))
}
const sample = (): SavedResume => ({
  ...blank(),
  id: 'sample-main',
  version: 1,
  updated: new Date().toISOString(),
  title: '产品经理 · 通用版',
  person: '林小禾',
  contact: '产品经理   /   杭州   /   xiaohe@example.com',
  parts: [
    { heading: '个人优势', body: '聚焦企业协作工具与新用户体验，擅长通过用户访谈和行为数据定位产品问题。' },
    {
      heading: '工作经历',
      body: '溪桥科技    ·    产品经理                                     2022.07 – 2026.08\n负责团队协作产品的需求梳理、原型设计和版本验收。\n和 12 位团队管理员做访谈，把入驻时反复碰到的问题整理出来，和同事一起把邀请成员流程从 5 步改成 3 步。',
    },
    {
      heading: '项目经历',
      body: '新用户引导改版    /    产品设计与分析\n参与设计首次使用路径，梳理注册、创建团队和首次邀请的转化漏斗。与研发核对埋点口径，交付需求文档及上线复盘。',
    },
    {
      heading: '教育经历',
      body: '江南城市学院    ·    信息管理与信息系统    ·    本科          2018 – 2022',
    },
    { heading: '专业技能', body: 'Figma、SQL、Excel、用户访谈、漏斗分析' },
  ],
})
let demo: SavedResume[] | undefined
export async function listBooks(): Promise<SavedResume[]> {
  if (space === 'demo') return (demo ??= [sample()])
  return connect('resumes')
}
export async function persist(v: Resume): Promise<SavedResume> {
  if (space !== 'demo') return connect('resumes', v)
  const saved = { ...v, updated: new Date().toISOString(), version: v.version + 1 }
  demo = [saved, ...(await listBooks()).filter((i) => i.id !== v.id)]
  return saved
}
export async function erase(v: Resume) {
  if (space !== 'demo') return connect('resumes/delete', { id: v.id, version: v.version })
  demo = (await listBooks()).filter((i) => i.id !== v.id)
}
const draftKey = () => storage('draft:resume-studio')
export function loadDrafts(): Resume[] {
  try {
    return JSON.parse(local.getItem(draftKey()) || '[]')
  } catch {
    return []
  }
}
export function keepDrafts(list: Resume[]) {
  if (list.length) local.setItem(draftKey(), JSON.stringify(list))
  else local.removeItem(draftKey())
}
export function mask(s: string, person = '') {
  const result = s
    .replace(/[\w.+-]+@[\w.-]+\.\w+/g, '[已脱敏]')
    .replace(
      /(?:\+?86[- ]?)?1[3-9]\d[- ]?\d{4}[- ]?\d{4}|(?<!\d)\d{17}[\dxX](?!\d)|0\d{2,3}[- ]?\d{7,8}/g,
      '[已脱敏]',
    )
    .replace(
      /https?:\/\/\S+|(?:微信号?|住址|身份证号?|家庭地址|联系地址|姓名)[:：\s]+[^\n，。]+/gi,
      '[已脱敏]',
    )
  return person.trim().length >= 2 ? result.replaceAll(person.trim(), '[已脱敏]') : result
}
export function evidence(v: Resume) {
  return v.parts
    .flatMap((p, part) =>
      p.body.split('\n').map((original, line) => ({
        part,
        line,
        original,
        heading: p.heading,
        text: mask(original.trim(), v.person),
      })),
    )
    .map((e, id) => ({ ...e, id }))
    .filter((e) => !/联系方式|基本信息|个人信息|联系信息/.test(e.heading))
    .filter((e) => e.text.length > 3 && !e.text.includes('已脱敏'))
}
function tokens(text: string) {
  return new Set(
    [...text.toLowerCase().matchAll(/[\da-z+#]{2,}|(?=([\u4e00-\u9fff]{2}))/g)].map((m) => m[1] || m[0]),
  )
}
export function byRelevance<T>(items: T[], jd: string, read: (v: T) => string) {
  const required = tokens(jd)
  const scores = items.map((item) => {
    const text = read(item)
    const matches = [...tokens(text)].filter((t) => required.has(t)).length
    const action =
      /参与|设计|完成|梳理|访谈|整理|交付|上线|分析|开发|搭建|实现|负责|推动|改善|提升|实施/.test(text)
    const heading = /((19|20)\d{2}([./年-]\d{1,2})?)\s*[-—至–~]/.test(text) && !action
    const score = (heading ? -30 : 0) + (action ? 3 : 0) + matches + Math.min(text.trim().length, 120) / 120
    return { item, score }
  })
  return scores.sort((a, b) => b.score - a.score).map((s) => s.item)
}
export function ordered(v: Resume, jd: string) {
  const parts = v.parts.slice()
  // Keep dates in order inside each section. Promote the most relevant project/skill section.
  if (jd.trim()) {
    const slots = parts.flatMap((p, i) =>
      !/(个人|简介|优势|总结|教育|信息)/.test(p.heading) && p.body.trim() ? [i] : [],
    )
    const ranked = byRelevance(
      slots.map((i) => parts[i]),
      jd,
      (p) => p.body,
    )
    slots.forEach((n, i) => (parts[n] = ranked[i]))
  }
  return { ...v, parts }
}
