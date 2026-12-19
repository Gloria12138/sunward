import { recognizeJob, labeledJob, extractFields } from '../shared/jobAI'
import { capability, checkVision, screenshotModel } from './vision'
import { approved } from '../shared/domestic'
import { seal, unseal } from './vault'
import type { AIProvider, AISettings, Payload, Goal } from '../shared/domain'
import { checkModel, converse, type Connection } from '../shared/chat'
import type { ThoughtListener } from '../shared/chatStream'
import { account, space, local, storage, connect, HttpError } from './account'

let temporaryKey = ''
const name = () => storage('ai')

const defaultService = () =>
  account.providers.find((p) => p.id === 'public') ||
  account.providers.find((p) => p.id === 'local') ||
  account.providers.find((p) => p.id === 'rules')!
export const free = (p: AIProvider) => p.id === 'rules' || p.id === 'local' || p.id === 'public'
async function read(): Promise<{
  connection: Connection
  revision: string
  verifiedImageModel?: string
  unsupported?: boolean
}> {
  const fallback = { connection: { ...defaultService(), apiKey: '' }, revision: '' }
  const raw = local.getItem(name())
  if (!raw) return fallback
  const saved = JSON.parse(raw)
  const service = account.providers.find((p) => p.id === saved.provider && p.url === saved.url)
  if (!service || (!free(service) && !approved({ ...service, model: saved.model })))
    return { ...fallback, unsupported: true }
  let apiKey = ''
  if (!free(service) && space === 'demo') apiKey = temporaryKey
  else if (!free(service)) {
    apiKey = await unseal(service.url, saved.secret)
  }
  return {
    connection: { ...service, model: free(service) ? service.model : saved.model, apiKey },
    revision: saved.revision,
    verifiedImageModel:
      apiKey && saved.verifiedImageModel === screenshotModel(service.id, saved.model)
        ? saved.verifiedImageModel
        : undefined,
  }
}
export async function settings(): Promise<AISettings> {
  const {
    connection: c,
    revision,
    verifiedImageModel,
    unsupported,
  } = await read().catch(() => ({
    verifiedImageModel: undefined,
    unsupported: false,
    connection: { ...defaultService(), apiKey: '' },
    revision: '',
  }))
  return {
    providers: account.providers.filter((p) => free(p) || approved(p)),
    unsupported,
    provider: c.id,
    model: c.model,
    revision,
    configured: !!c.apiKey,
    verifiedImageModel,
    available: !!c.apiKey,
  }
}
export async function label() {
  const config = await settings(),
    p = config.providers.find((p) => p.id === config.provider)!
  return { model: p.id === 'rules' ? p.model : p.name + ' · ' + config.model, aiRevision: config.revision }
}
export async function configure(
  action: 'save' | 'clear' | 'test' | 'vision',
  service: AIProvider,
  model: string,
  secret: string,
  revision: string,
  verified = false,
) {
  if (action === 'clear') {
    temporaryKey = ''
    local.removeItem(name())
    return '已移除此浏览器中的 API Key'
  }
  if (!free(service) && !approved({ ...service, model: model.trim() }))
    throw Error('请选择清单内的国内平台和模型。')
  const current = await read().catch(() => null)
  if (current && current.revision !== revision) throw new Error('配置已改变，请重新打开设置')
  const apiKey = free(service)
    ? ''
    : secret.trim() || (current?.connection.id === service.id ? current.connection.apiKey : '')
  if (!free(service) && (!apiKey || !model.trim())) throw new Error('请填写模型名称与 API Key')
  const c = { ...service, model: model.trim(), apiKey }
  if (action === 'vision') {
    try {
      return await checkVision(c)
    } catch (e) {
      if (e instanceof TypeError || e instanceof SyntaxError || (e as Error).name === 'TimeoutError')
        throw Error('识图测试未完成，请检查网络、服务地址和跨域设置后重试。')
      throw e
    }
  }
  if (action === 'test') {
    if (service.id === 'public' || service.id === 'local')
      await connect(
        service.id === 'public' ? 'public-chat' : 'chat',
        { text: '明天散步 20 分钟', titles: [], history: [] },
        { signal: AbortSignal.timeout(86000) },
      )
    else if (service.id !== 'rules') {
      try {
        await checkModel(c)
      } catch {
        throw new Error('直连测试失败，请检查密钥、模型、网络和服务商跨域设置。')
      }
    }
    return free(service) ? '连接成功，未创建任务' : '文字连接成功，未测试图片识别。'
  }
  const saved = {
    provider: c.id,
    url: c.url,
    model: c.model,
    revision: crypto.randomUUID(),
    verifiedImageModel: verified && apiKey ? screenshotModel(c.id, c.model) : undefined,
  }
  if (space === 'demo') {
    temporaryKey = apiKey
    local.setItem(name(), JSON.stringify(saved))
  } else if (apiKey) {
    local.setItem(name(), JSON.stringify({ ...saved, secret: await seal(c.url, apiKey) }))
  } else local.setItem(name(), JSON.stringify(saved))
  return '助手配置已更新'
}
export async function ask(
  input: Payload<'chat'>,
  goals: Goal[],
  signal: AbortSignal,
  onThought?: ThoughtListener,
) {
  const { connection: c, revision } = await read()
  if (revision !== input.revision) throw new HttpError('配置已改变，请核对当前服务后再发送。', 409)
  // The local service only needs the draft titles. Resolve goals and dates here.
  const callback =
    c.id === 'local' || c.id === 'public'
      ? () =>
          connect(
            c.id === 'public' ? 'public-chat' : 'chat',
            {
              text: input.text,
              history: input.history.slice(-4).map((x) => x.slice(0, 200)),
              titles: input.items.map((i) => i.name),
              ...(c.id === 'public' && onThought ? { thinking: true } : {}),
            },
            { signal: AbortSignal.any([signal, AbortSignal.timeout(onThought ? 116000 : 86000)]), onThought },
          )
      : undefined
  const reply = await converse(
    input,
    goals.filter((g) => !g.archived),
    c.id === 'rules' ? undefined : { ...c, onThought },
    callback,
  )
  return { ...reply, id: crypto.randomUUID() }
}

export async function extractJob(
  text: string,
  images: string[],
  revision: string,
  imageModel: string,
  signal: AbortSignal,
  purpose: 'skills' | 'job' = 'job',
) {
  const { connection: c, revision: version } = await read()
  if (version !== revision) throw new HttpError('配置已改变，请核对当前服务后再发送。', 409)
  if (images.length && capability(c.id, imageModel) === 'text')
    throw new Error('此模型仅支持文字，请使用浏览器本地文字识别。')
  if (!free(c) && !c.apiKey) throw new Error('请先配置 API Key。')
  if (c.id === 'rules') return labeledJob(text)
  if (c.id === 'public') {
    if (text.length > 12000) throw Error('请将岗位描述缩短到 12000 字以内。')
    if (images.join('').length > 12000000) throw Error('截图过大，请裁剪或减少图片数量。')
    const result = await connect(
      'public-job',
      { text, images, purpose },
      { signal: AbortSignal.any([signal, AbortSignal.timeout(96000)]) },
    )
    return result.value as Awaited<ReturnType<typeof recognizeJob>>
  }
  if (c.id === 'local') {
    if (text.length > 2200) throw new Error('本地模型每次最多识别 2200 字，请精简内容或使用其他模型。')
    const result = extractFields(
      await connect(
        'recognize-job',
        { text },
        { signal: AbortSignal.any([signal, AbortSignal.timeout(40000)]) },
      ),
    )
    // Local text models can invent details. Only take fields grounded in the pasted text.
    const flatten = (s: string) => s.toLowerCase().replace(/[\s，,。；;、.·\-–~]/g, '')
    const source = flatten(text)
    for (const [key, value] of Object.entries(result)) {
      if (key === 'skills' && typeof value === 'string') {
        const skills = value
          .split(/[,，、；;]/)
          .map((v) => v.trim())
          .filter((v) => v && source.includes(flatten(v)))
        if (skills.length) {
          result.skills = skills.join('、')
          continue
        }
      }
      if (typeof value === 'string' && !source.includes(flatten(value)))
        delete result[key as keyof typeof result]
    }
    return { ...result, ...labeledJob(text) }
  }
  const model = images.length ? imageModel.trim() : c.model
  if (!model) throw new Error('请填写支持图片的模型名称。')
  return recognizeJob({ ...c, model }, text, images, signal, purpose)
}

import { parseReview, reviewText } from '../shared/resumeAI'
import type { ResumeInput } from '../shared/resume'
export async function optimizeResume(input: ResumeInput, revision: string, signal: AbortSignal) {
  const { connection: c, revision: actual } = await read()
  if (actual !== revision) throw Error('模型设置已改变，请重新核对发送内容。')
  if (c.id === 'rules' || (!free(c) && !c.apiKey)) throw Error('请先选择本地模型或配置国内模型 API Key。')
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(95000)])
  const raw =
    c.id === 'public'
      ? (await connect('public-review', input, { signal: timeout })).value
      : c.id === 'local'
        ? (await connect('resume-review', input, { signal: timeout })).text
        : await reviewText(c, input, timeout)
  return parseReview(raw, input)
}
