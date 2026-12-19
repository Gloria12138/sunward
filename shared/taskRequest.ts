import type { Goal } from './domain.ts'

// Parse the destination separately from the action. Do not infer it from the model's category.
const command =
  /^(?:请|麻烦|你|帮我|给我|为我|我想|想要|我要|再|先|\s)*(?:(?:在|给|为|往)\s*([^，,：:。\n]{1,128}?)\s*[,，]?\s*)?(?:帮我)?(创建|新建|新增|添加|加|安排|生成|拆解|拆分|规划)(?:一下)?\s*(以下|一些|多个?|几|若干|一组|[一两二三四五六七八九十\d]{1,2})?\s*(?:个|条|项)?\s*(?:子|小|定时)?任务(?:清单|列表)?(?:分别是|包括|如下|是|为)?[\s：:,，。]*/
const place = /(?:下边|下面|下方|底下|里边|里面|之下|中|里|下)$/
const normalize = (s: string) =>
  s
    .normalize('NFKC')
    .replace(/[\s“”"「」《》]/g, '')
    .toLowerCase()
export function taskRequest(text: string) {
  const m = text.trim().match(command)
  if (!m) return
  const location = (m[1] || '').trim()
  const many =
    /多|几|些|若干|组|两|二|三|四|五|六|七|八|九|十|[2-9]|^\d\d/.test(m[3] || '') || /拆解|拆分/.test(m[2])
  const body = text
    .trim()
    .slice(m[0].length)
    .trim()
    .replace(/[。！]+$/, '')
  return { location, many, body }
}
export function destination(location: string, goals: Goal[]) {
  const s = normalize(location)
  const base = s.replace(place, '')
  for (const name of new Set([s, base, base.replace(/(?:这个|的)?目标$/, '')])) {
    const found = goals.filter((g) => !g.archived && normalize(g.name) === name)
    if (found.length) return found.length === 1 ? found[0] : undefined
  }
}
export function enumerated(body: string) {
  return body
    .replace(/(?:^|\s)(?:\d{1,2}|[一二三四五六七八九十]{1,3})[.．、)）](?!\d)/g, '\n')
    .split(/[；;\n，,。]+|(?<![一二三四五六日天])、|、(?![一二三四五六日天])/)
    .map((part) => part.trim().replace(/^[-*•]\s*/, ''))
    .filter(Boolean)
}
// Offline recovery for two verbs sharing a single object, e.g. “设计并制作宣传页”.
export function coordinated(body: string) {
  const pair = body.match(
    /^(.*?)(开发|编写|搭建|设计|制作|编译|测试|撰写|拍摄|整理|调研|录制|剪辑)(?:并且|并|及|和|再|与)?(开发|部署|上线|发布|制作|测试|剪辑|整理|提交|复习|实现)(.+)$/,
  )
  if (!pair || pair[2] === pair[3]) return []
  return [pair[1] + pair[2] + pair[4], pair[1] + pair[3] + pair[4]]
}
