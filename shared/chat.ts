import { goalList } from './goalChat.ts'
import { coordinated, destination, enumerated, taskRequest } from './taskRequest.ts'
import { completion, replyParts } from './completion.ts'
import type { ThoughtListener } from './chatStream.ts'
import { DateTime } from 'luxon'
import {
  every,
  empty,
  labels,
  offset,
  today,
  date,
  type Goal,
  type GoalStep,
  type Proposal,
  type AIProvider,
  type Draft,
  type Payload,
} from './domain.ts'
export type Connection = AIProvider & {
  apiKey: string
  request?: typeof fetch
  onThought?: ThoughtListener
  settle?: (usage?: { prompt_tokens: number; completion_tokens: number }) => Promise<void>
}
const zh = '零一二三四五六七八九'
function number(x: string) {
  if (!x) return 0
  if (!Number.isNaN(Number(x))) return Number(x)
  x = x.replace('两', '二').replace('〇', '零')
  if (x.includes('十')) {
    const [l, r] = x.split('十')
    return (l ? zh.indexOf(l) : 1) * 10 + (r ? zh.indexOf(r) : 0)
  }
  return Math.max(0, zh.indexOf(x))
}
const hours =
  /(凌晨|早晨|早上|上午|中午|下午|晚上|傍晚|今晚|明晚|明早|晚|早)?\s*([一二两三四五六七八九十零\d]{1,3})\s*(?:点|时(?!间)|:|：)(半|一刻|三刻|[一二三四五六七八九十零\d]{1,3}分?(?!钟))?/
const lengthRx =
  /(一个半|一半|半|[\d.零一二两三四五六七八九十]+)\s*个?\s*(小时|钟头|分钟|min(?:s)?\b|h\b|分(?!钟|析))/i
// Canonicalize numeric weekday lists before splitting on punctuation or parsing durations.
function weekdays(text: string) {
  return text.replace(
    /((?:每个?|下|本|这)?(?:周|星期|礼拜))\s*([1-7一二三四五六日天](?:\s*[、,，和及至到-]\s*[1-7一二三四五六日天])*)(?![0-9点时分:：])/g,
    (_, prefix: string, days: string) =>
      prefix +
      days
        .replace(/\s/g, '')
        .replace(/[1-7]/g, (n) => '一二三四五六日'[+n - 1])
        .replace(/[,，]/g, '、'),
  )
}
const weekdayRx =
  /(?:每个?|下|本|这)?(?:周|星期|礼拜)([一二三四五六日天](?:[、和及至到,，-]?[一二三四五六日天])*)/
const exact = /(\d{1,2})月(\d{1,2})[日号]?/
const repeatRx = /每天|每日|每晚|每早|天天|每个?工作日|工作日|每周|每星期|每个星期|每逢|每个?周末/
const relative = /今天|今日|明天|明日|后天|明早|明晚|今晚|下周|下星期/
const timed = (s: string) =>
  !!(
    s.match(hours) ||
    s.match(lengthRx) ||
    s.match(weekdayRx) ||
    s.match(exact) ||
    s.match(relative) ||
    s.match(repeatRx) ||
    s.includes('周末')
  )
function split(text: string) {
  const safe = text
    .replace(/([一二三四五六日])、(?=周)/g, '$1，')
    .replace(/([一二三四五六日])[,，](?=[一二三四五六日](?![小个分]))/g, '$1、')
  const list: string[] = []
  for (const piece of safe.split(
    /[，,。；;\n]+|(?:然后|再|并且|和)(?=(?:每|明|下周|今晚|早上|上午|晚上|下午|中午|[0-9]{1,2}点))/,
  )) {
    const s = piece.replace(/^(再|并且|然后|另外)/, '').trim()
    if (!s) continue
    if (
      list.length &&
      (!s
        .replace(hours, '')
        .replace(hours, '')
        .replace(lengthRx, '')
        .replace(
          /每天|每周[一二三四五六日、]+|工作日|提醒我|开始|从|今天|明天|起|其他不变|其他保持不变|其他都不变|就好|就行/g,
          '',
        )
        .trim() ||
        (!timed(s) && /^(去|学|做|写|读|练|看|复习|整理|完成|健身|运动|散步|联系)/.test(s) === false))
    )
      list[list.length - 1] += s
    else list.push(s)
  }
  for (let i = 0; i < list.length - 1;) {
    if (!title(list[i]) || /^(从|请|帮我|想要|我想|安排|添加|任务|创建|我要|给我)$/.test(title(list[i]))) {
      list[i + 1] = list[i] + list[i + 1]
      list.splice(i, 1)
    } else i++
  }
  return list.length ? list : [text]
}
function title(s: string) {
  return s
    .replace(/从(?:明天|今天|后天)(?:开始|起)/g, '')
    .replace(hours, '')
    .replace(hours, '')
    .replace(lengthRx, '')
    .replace(exact, '')
    .replace(weekdayRx, '')
    .replace(
      /(每个?工作日|每天|每日|每晚|每早|天天|工作日|每周末|周末|今天|明天|明日|后天|早上|上午|下午|晚上|明早|明晚|今晚|下周|从现在开始|^从|^请|帮我|给我|提醒我|创建|新建|记一下|加一个|添加|定时任务|个任务|一条任务|安排一下|安排|我想要|我想|我要|^要|^开始|^起|^再|^的|^一个|^做一次|^每|^去做|^把|[，,。、：！])/g,
      '',
    )
    .replace(/自动(?:生成|建立|加入)?|生成一项|生成任务|生成|新增|定一个|设置|设一下|设一个/g, '')
    .replace(
      /^(?:我需要|我打算|我准备|设一个|给自己|一项|一条|一个|一次|开始|起|之前|以前|再|去做|个|的|学习任务|工作任务|健康任务|求职任务|任务|如下|先|帮忙|把|从)+/,
      '',
    )
    .replace(/的任务$|任务$/, '')
    .replace(/并提交学习报告$/, '')
    .trim()
}
function guess(s: string) {
  const words = [
    /投递|简历|面试|求职|职位|岗位|招聘|应聘|投简/,
    /作品集|开发|部署|项目|产品|网站|客户|设计|工作报告|上班|会议|周报|代码|上线|写方案|接口/,
    /学|读|阅读|练习|课程|英语|单词|复习|SQL|Java|编程|刷题|考试|看书/i,
    /健身|锻炼|运动|瑜伽|散步|走|跑步|自然|公园|打球|游泳|骑行|睡觉|早睡|拉伸|冥想|户外|跳绳|爬山|晒太阳/,
    /朋友|咖啡|电话|家人|电影|做饭|打扫|休息|吃饭|买菜/,
  ]
  return words.findIndex((r) => r.test(s))
}
export function extract(s: string, base: Draft, day = today()) {
  s = weekdays(s)
  const d = { ...base }
  const sec = s.match(lengthRx)
  if (sec) {
    const value = sec[1].includes('半') ? (sec[1] === '半' ? 0.5 : 1.5) : number(sec[1])
    d.minutes = Math.min(1440, Math.round(value * (/小时|钟头|^h$/i.test(sec[2]) ? 60 : 1)))
  }
  const withoutLength = s.replace(lengthRx, '')
  const clock = withoutLength.match(hours)
  if (clock) {
    let h = number(clock[2])
    if (/下午|傍晚|晚/.test(clock[1] || '') && h < 12) h += 12
    if (/中午/.test(clock[1] || '') && h < 7) h += 12
    const m =
      clock[3] === '半'
        ? 30
        : clock[3] === '一刻'
          ? 15
          : clock[3] === '三刻'
            ? 45
            : number(clock[3]?.replace('分', ''))
    if (h < 24 && m < 60) d.time = String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0')
  }
  if (
    clock &&
    d.time &&
    repeatRx.test(s) &&
    /(?:点(?:钟|整|半)?|:\d{2}|：\d{2})\s*(?:自动|定时)?(?:创建|生成|添加)/.test(s)
  ) {
    d.generate = d.time
    d.time = ''
    const rest = withoutLength.replace(clock[0], '')
    if (hours.test(rest)) d.time = extract(rest, empty(day), day).time
  }
  const wd = s.match(weekdayRx),
    ymd = s.match(exact)
  const index = (x: string) => '一二三四五六日'.indexOf(x.replace('天', '日')) + 1
  if (/后天/.test(s)) d.day = offset(day, 2)
  else if (/明天|明日|明早|明晚/.test(s)) d.day = offset(day, 1)
  else if (/今天|今日|今晚/.test(s)) d.day = day
  if (ymd) {
    const now = date(day)
    let requested = DateTime.fromObject(
      { year: now.year, month: +ymd[1], day: +ymd[2] },
      { zone: now.zoneName! },
    )
    if (requested < now) requested = requested.plus({ years: 1 })
    if (requested.isValid) d.day = requested.toISODate()!
  }
  if (/每天|每日|天天|每早|每晚/.test(s)) d.days = every
  if (/工作日/.test(s)) d.days = every.slice(0, 5)
  if (/周末/.test(s)) d.days = [6, 7]
  if (wd) {
    const nums = Array.from(wd[1]).map(index).filter(Boolean)
    if (/每|[一二三四五六日天].*[一二三四五六日天]/.test(wd[0]) || (base.days.length && /改|只/.test(s))) {
      d.days = /至|到|-/.test(wd[1])
        ? every.filter((n) => n >= nums[0] && n <= nums.at(-1)!)
        : [...new Set(nums)].sort()
    } else {
      const delta = nums[0] - date(day).weekday
      d.day = offset(day, delta + (/下周|下星期|下礼拜/.test(s) || delta < 0 ? 7 : 0))
    }
  }
  if (/单次|只做一次|不重复/.test(s)) d.days = []
  if (/不要提醒|关闭提醒|不用提醒/.test(s)) d.remind = ''
  else if (/提醒/.test(s) && d.time) d.remind = d.time
  return d
}
const shape = {
  type: 'object',
  additionalProperties: false,
  properties: {
    intent: { type: 'string', enum: ['tasks', 'chat'] },
    reply: { type: 'string' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          title: { type: 'string' },
          category: { type: 'string', enum: [...labels] },
          step: { type: 'string' },
        },
        required: ['title', 'category', 'step'],
      },
    },
  },
  required: ['intent', 'reply', 'items'],
}
export type Meaning = {
  thought?: string
  engine?: string
  intent: 'tasks' | 'chat'
  reply: string
  items: { title: string; category: (typeof labels)[number]; step: string }[]
}
async function understand(input: Payload<'chat'>, parts: string[], connection: Connection): Promise<Meaning> {
  const request = taskRequest(weekdays(input.text))
  const r = await completion(
    connection,
    {
      temperature: 0.15,
      max_tokens: 700,
      messages: [
        {
          role: 'system',
          content:
            (request
              ? '用户在安排任务。目标是归属信息，标题不要包含目标位置、数量指令或“创建任务”等命令词。' +
                (request.many
                  ? '用户要求拆分。若已列清单则逐项保留，否则将事项拆为有先后顺序、可单独完成的具体行动，按指定数量或默认3至5项。覆盖原话里的所有动作，保留项目名。每项提供不同的第一步。'
                  : '')
              : '') +
            '你是中文个人计划助手向晴。只输出符合结构的JSON。用户描述要做的事情时intent为tasks，按原顺序每件事输出简短的动作标题title（保留具体对象和数量，去掉日期、时刻、时长、重复频率和命令词），category为求职、工作、学习、健康或生活，step为一条具体可开始的小动作。多轮只调整一项时不新增任务。需要陪伴、问候或问问题时intent为chat，items为空，用reply真诚简短回应，最多80字。绝不声称已保存、创建或执行任何事，回复不能带日期或承诺。JSON 结构如下，禁止额外字段。' +
            JSON.stringify(shape),
        },
        {
          role: 'user',
          content: JSON.stringify({
            最近对话: input.history.slice(-4).map((x) => x.slice(0, 200)),
            待确认: input.items.map((t) => t.name),
            原话: input.text,
            候选分句: request ? enumerated(request.body) : parts,
          }),
        },
      ],
      response_format:
        connection.id === 'local'
          ? { type: 'json_schema', json_schema: { name: 'task', strict: true, schema: shape } }
          : { type: 'json_object' },
    },
    AbortSignal.timeout(connection.onThought ? 50000 : 30000),
  )
  if (!r.ok) throw Object.assign(Error('model unavailable'), { upstream: r.status })
  const { text, thought } = await replyParts(r)
  const data = JSON.parse(text)
  if (
    !['tasks', 'chat'].includes(data.intent) ||
    !Array.isArray(data.items) ||
    typeof data.reply !== 'string' ||
    !data.items.every(
      (i: any) => typeof i.title === 'string' && typeof i.step === 'string' && labels.includes(i.category),
    )
  )
    throw Error('模型回复格式异常')
  // Ignore untrusted extra fields, including model-supplied routing labels.
  return {
    intent: data.intent,
    ...(connection.onThought && thought ? { thought } : {}),
    reply: data.reply,
    items: data.items
      .slice(0, 12)
      .map(({ title, category, step }: Meaning['items'][number]) => ({ title, category, step })),
  }
}
export async function checkModel(connection: Connection) {
  const text = '明天散步 20 分钟'
  const result = await understand({ text, history: [], items: [] }, [text], connection)
  if (result.intent !== 'tasks' || !result.items[0]?.title) throw Error('Invalid preview')
}
export const interpret = (input: Payload<'chat'>, connection: Connection) =>
  understand(input, split(input.text), connection)
export function goalSteps(metric: string, day = today()): GoalStep[] {
  const result: GoalStep[] = []
  for (const raw of weekdays(metric).split(
    /[，,；;。\n]|(?<![一二三四五六日天])、|、(?![一二三四五六日天])/,
  )) {
    const source = raw.trim()
    const name = title(source)
    if (
      !name ||
      name.length > 120 ||
      (/每周|每星期/.test(source) && !weekdayRx.test(source) && !source.includes('周末'))
    )
      continue
    const { goal, category, ...schedule } = extract(source, empty(day), day)
    result.push({ ...schedule, name })
  }
  return result
}
function goalCategory(s: string) {
  if (/博主|自媒体|创业|创作|工作|事业|视频/.test(s)) return 1
  if (/健康|体能|减脂|养生/.test(s)) return 3
  const category = guess(s)
  return category === -1 ? 4 : category
}
export async function converse(
  input: Payload<'chat'>,
  goals: Goal[],
  connection?: Connection,
  infer?: () => Promise<Meaning>,
): Promise<Omit<Proposal, 'id'>> {
  const day = today()
  // Explicit goal lists are authoritative, including for task-only and offline providers.
  const requested = goalList(input.text, goalCategory)
  if (requested) {
    const goals = requested.map((g) => ({ ...g, steps: goalSteps(g.metric, day) }))
    const count = goals.length
    return {
      items: [],
      goals,
      engine: '本地规则 · 目标识别',
      message: count
        ? '整理出 ' +
          count +
          ' 个目标。' +
          (goals.some((g) => g.steps.length)
            ? '括号里的内容已保留为描述，也可以一并创建下方的安排。'
            : '确认后会加入目标看板。')
        : '请补充目标名称并检查括号，例如“创建目标：健康（每天散步30分钟）、学习”。',
    }
  }
  const text = weekdays(input.text.trim())
  const request = taskRequest(text)
  const target = request?.location ? destination(request.location, goals) : undefined
  if (request?.location && !target)
    return {
      message: '找不到唯一匹配的进行中目标，请核对目标名称。',
      items: input.items,
      engine: '本地规则 · 目标识别',
    }
  if (request && !request.body)
    return { message: '想安排什么事项？请补充具体内容。', items: input.items, engine: '本地规则' }
  const body = request?.body ?? text
  const listed = request?.many ? enumerated(body) : []
  const parts = listed.length > 1 ? listed : split(body)
  let meaning: Meaning | undefined,
    engine = connection ? connection.name + ' · ' + connection.model : '本地规则'
  const correction =
    !request &&
    input.items.length &&
    (/改成|改到|改为|调整|换成|其他不变|移到|改下|延后|提前|变成|改一下|那就|^改|只在|^第.+改|分钟就|小时就|不要|取消|去掉|删掉|删除/.test(
      text,
    ) ||
      (timed(text) && !title(text)))
  const reply = (message: string, items: Draft[] = []) => ({
    message,
    items,
    engine,
    ...(meaning?.thought ? { thought: meaning.thought } : {}),
  })
  if (correction) {
    engine = '本地规则 · 调整草稿'
    const list = structuredClone(input.items)
    let index = list.findIndex(
      (d) => text.includes(d.name) || (d.name.length >= 2 && text.includes(d.name.slice(-2))),
    )
    const which = text.match(/第([一二三四五六七八九\d]+)/)
    if (which) index = number(which[1]) - 1
    if (index < 0 && list.length === 1) index = 0
    const all = /都改|全部|所有/.test(text)
    if (!all && !list[index]) return reply('想调整哪一项？可以说“第二项改到晚上八点”。', list)
    if (/取消|去掉|删掉|删除/.test(text) && !/提醒/.test(text))
      return reply('已从草稿中移除。', all ? [] : list.filter((_, i) => index !== i))
    for (const [i, t] of list.entries())
      if (all || i === index) {
        list[i] = extract(text, t, day)
        if (
          list[i].time &&
          !/取消提醒|不用提醒|不要提醒/.test(text) &&
          (t.remind || input.history.at(-2)?.includes('提醒'))
        )
          list[i].remind = list[i].time
        if (t.next && timed(t.next)) list[i].next = ''
        const rename = text.match(/(?:改成|换成|改为)(.+?)(?:，|。|$)/)
        if (rename && title(rename[1]) && guess(rename[1]) !== -1 && !timed(rename[1])) {
          const k = guess(rename[1])
          list[i].name = title(rename[1])
          const retained = goals.find((g) => !g.archived && g.id === t.goal)
          list[i].category = retained?.category ?? k
          list[i].goal = retained?.id || goals.find((g) => !g.archived && g.category === k)?.id || ''
          list[i].next = ''
        }
      }
    return reply('我更新了草稿。再看一眼日期和频率，确认后才会加入。', list)
  }
  if (connection)
    try {
      meaning = infer ? await infer() : await understand(input, parts, connection)
      if (connection.id === 'public' && meaning.engine) engine = meaning.engine
    } catch (e) {
      if ((e as { status?: number }).status === 429) throw e
      engine = '模型暂不可用 · 本地规则'
    }
  if (
    (/^(你好|谢谢|嗨|早上好|晚上好|你是谁|你能做什么|怎么用|今天心情|我好累|最近好累)/.test(text) &&
      !timed(text)) ||
    (!request && !timed(text) && !/(创建|新建|计划|安排|帮我记)/.test(text) && meaning?.intent === 'chat')
  ) {
    return reply(meaning?.reply || '我在。想从哪件小事开始？你可以说“明天散步半小时”。', input.items)
  }
  if (/(经常|最近|多一点|定期)/.test(text) && !timed(text))
    return reply('希望安排在什么时候，多久做一次？', input.items)
  if (
    !request &&
    !timed(text) &&
    guess(text) < 0 &&
    !meaning?.items.length &&
    !/创建|安排|添加|新建/.test(text)
  )
    return reply('可以说得具体一点吗？比如“明天下午三点整理简历”。', input.items)
  let hints = meaning?.intent === 'tasks' ? meaning.items : []
  let pieces =
    parts.length === 1 && hints.length > 1 && /和|还有|以及|、/.test(text) ? hints.map((h) => h.title) : parts
  let expanded = false
  if (request?.many && parts.length === 1) {
    const seen = new Set<string>()
    hints = hints.filter((h) => {
      const name = h.title.trim()
      if (
        !name ||
        name.length > 120 ||
        seen.has(name) ||
        timed(name) ||
        /^(创建|添加|生成)(几个|多个|一个)?(目标|任务)$|下边几|下面几|下创建/.test(name) ||
        (request.location && name.includes(request.location))
      )
        return false
      seen.add(name)
      return true
    })
    expanded = hints.length >= 2
    if (expanded) pieces = hints.map((h) => h.title.trim())
    else {
      pieces = coordinated(body)
      hints = []
      if (!pieces.length)
        return reply('还没能拆出多项行动。可以补充具体步骤，或用顿号列出任务。', input.items)
      if (meaning) engine += ' · 规则辅助拆分'
    }
  } else if (request) {
    // Keep explicit titles and dates paired, even when an upstream model merges list items.
    pieces = parts
    if (hints.length !== parts.length) hints = []
  }
  let prev: Draft | undefined
  const items: Draft[] = []
  for (const [i, p] of pieces.slice(0, 12).entries()) {
    const hint = hints[i],
      guessCat = guess(p)
    const category = guessCat >= 0 ? guessCat : hint ? labels.indexOf(hint.category) : 4
    const clean = title(p)
    if (!clean && !hint?.title) continue
    const inferred = request && !expanded ? undefined : hint?.title.trim()
    const name =
      inferred &&
      (expanded || !/(创建|新增|新建|安排|开始|生成|设置|任务$)/.test(inferred)) &&
      inferred.length <= 42 &&
      !timed(inferred) &&
      (!clean ||
        clean.length > 13 ||
        (!timed(p) && inferred.length >= 2) ||
        (clean.includes(inferred) && inferred.length >= clean.length - 2))
        ? inferred
        : clean
    if (!name || /^(开始|从|今天|明天|起)$/.test(name)) continue
    const selected =
      target ||
      goals.find((g) => !g.archived && p.includes(g.name)) ||
      goals.find((g) => !g.archived && g.category === category)
    const fresh = empty(prev?.day || day, selected?.category ?? category, selected?.id || '')
    if (prev && !relative.test(p) && !weekdayRx.test(p) && !exact.test(p)) fresh.days = prev.days
    const d = extract(expanded ? body : p, fresh, day)
    d.name = name.slice(0, 120)
    const suggestion = (hint?.step || '').slice(0, 120)
    d.next =
      suggestion && suggestion !== name && suggestion.length <= 50 && !timed(suggestion) ? suggestion : ''
    items.push(d)
    prev = d
  }
  if (!items.length) return reply('想安排什么事？告诉我具体动作，例如“每天出门走一走”。', input.items)
  const drafts = (/再加|再帮我|另外加|还要|^再安排/.test(text) ? [...input.items, ...items] : items).slice(
    0,
    15,
  )
  const msg =
    /提醒/.test(text) && drafts.some((d) => !d.time)
      ? '你想几点收到提醒？可以补充时间，或先保存为无提醒任务。'
      : (target ? '已关联「' + target.name + '」。' : '') +
        `整理出 ${drafts.length} 项安排，确认前都可以修改。`
  return reply(msg, drafts)
}
