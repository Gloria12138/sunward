import type { GoalInput } from './domain.ts'

// Match an explicit request to create goals, never a mention like “给健康目标添加一个任务”.
const action =
  /^(?:请|麻烦|你|再|帮忙|帮我|帮我把|给我|我想要?|我要|能不能|可以|一下|为我|给自己|想|批量|先|直接|\s)*(?:创建|新建|建立|新增|增加|添加|生成|设立|设定|制定|设置|定|建|加|立)(?:一下|出|好)?/
const heading =
  /^(?:以下|如下|这些|这|下列|我的|几|一些|多|[一二两三四五六七八九十\d]|个|项|条|新的?|个人|长期|短期|年度|小|\s)*目标/
const marker = /(?:^|\s)(?:\d{1,2}|[一二三四五六七八九十]{1,3})[.．、)）](?!\d)/g
const strip = (s: string) =>
  s
    .trim()
    .replace(/^[「“"《]|[」”"》]$/g, '')
    .trim()
function entries(text: string, plural: boolean) {
  // Only split at the top level. A comma or enumeration inside a description belongs to the goal.
  let depth = 0
  let value = ''
  for (const c of text) {
    if (c === '(' || c === '（') depth++
    if (c === ')' || c === '）') depth--
    if (depth < 0) return
    value += !depth && /[\n,，;；、。]/.test(c) ? '\n' : c
  }
  if (depth) return
  if (plural && !value.includes('\n') && !/[（(]/.test(value)) value = value.replace(/以及|和|还有/g, '\n')
  return value
    .split('\n')
    .map((s) => strip(s.replace(/^\s*[-*•]\s*/, '')))
    .filter(Boolean)
}
export function goalList(raw: string, categoryFor: (name: string) => number): GoalInput[] | undefined {
  const text = raw
    .replace(/\\(?=[.、\r\n]|$)/g, '')
    .replace(/\*\*/g, '')
    .trim()
  const verb = text.match(action)
  let body = text.slice(verb?.[0].length ?? 0).trim()
  const prefix = body.match(heading)
  if (prefix && (verb || /^目标\s*[：:]/.test(body))) {
    body = body.slice(prefix[0].length).trim()
    if (/^(?:下|中|管理|相关).*任务/.test(body) || /^任务/.test(body)) return
    body = body.replace(/^(?:列表|清单|如下|分别是|分别为|包括|叫做?|名为|是|为|[\s：:,，])+/, '')
  } else if (
    verb &&
    !text.includes('任务') &&
    /^[^：:，。\n()（）]+目标(?:\s*[（(].*[）)])?[。！]?$/.test(body)
  ) {
    body = body.replace(/^(?:一个|个|一项)?(?:叫做?|名为)?/, '').replace(/的?目标(?=\s*[（(]|[。！]?$)/, '')
  } else return
  body = body.replace(marker, '\n').replace(/^\s*[-*•]\s*/gm, '')
  const rows = entries(body, /几|多|两|[二三四五六七八九十2-9]/.test(prefix?.[0] ?? ''))
  if (!rows) return []
  const list: GoalInput[] = []
  for (const row of rows) {
    const match = row.match(/^(.+?)[（(]([\s\S]*)[）)]$/) ?? row.match(/^(.+?)[：:]([\s\S]+)$/)
    const name = strip(match?.[1] ?? row),
      metric = match?.[2].trim() ?? ''
    if (!name) return []
    list.push({ name, metric, category: categoryFor(name) })
  }
  return list
}
