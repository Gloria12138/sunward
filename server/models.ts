import type { AIProvider, Payload } from '../shared/domain.ts'
import { today } from '../shared/domain.ts'
import { reviewText } from '../shared/resumeAI.ts'
import type { ResumeInput } from '../shared/resume.ts'
import { recognizeJob } from '../shared/jobAI.ts'
import { interpret, type Connection } from '../shared/chat.ts'
import { error } from './db.ts'
import { publicProvider } from './publicAI.ts'
import { unlimitedAI, unlimitedQuota, type AIIdentity } from './aiQuota.ts'
import { platforms, origins } from '../shared/domestic.ts'
import { localEndpoint } from '../shared/localEndpoint.ts'
export { origins }
const localURL = process.env.LOCAL_MODEL_URL || ''
const localName = process.env.LOCAL_MODEL_NAME || 'Qwen2.5-1.5B'
if (localURL && !localEndpoint(localURL, localName))
  throw Error(
    '本地模型仅支持已收录的国产型号和本机、内网推理地址，请核对 LOCAL_MODEL_URL 和 LOCAL_MODEL_NAME。',
  )
const providers: AIProvider[] = []
if (localURL) providers.push({ id: 'local', name: '免费 · 本地模型', url: '', model: localName })
providers.push({ id: 'rules', name: '免费 · 本地规则', url: '', model: '本地规则' })
for (const { id, name, url, model } of platforms) providers.push({ id, name, url, model })
function limit(value: string | undefined, fallback: number) {
  const n = Number(value)
  return Number.isSafeInteger(n) && n > 0 ? n : fallback
}
export const services = {
  get providers() {
    const shared = publicProvider()
    return shared ? [shared, ...providers] : providers
  },
  rpm: limit(process.env.LOCAL_MODEL_RPM, 5),
  daily: limit(process.env.LOCAL_MODEL_DAILY, 50),
}
const usage = new Map<string, { count: number; times: number[] }>()
let day = '',
  busy = false
export const infer = (identity: AIIdentity, input: Payload<'chat'>) =>
  runLocal(identity, (c) => interpret(input, c))
export const extractJD = (identity: AIIdentity, text: string) =>
  runLocal(identity, (c) => recognizeJob(c, text, []))
export const reviewLocal = (identity: AIIdentity, input: ResumeInput) =>
  runLocal(identity, (c) => reviewText(c, input, AbortSignal.timeout(90000)))
function usageFor(identity: string, now: number) {
  if (!localURL) throw error('未启用本地模型', 503)
  const date = today()
  if (day !== date) {
    day = date
    usage.clear()
  }
  const record = usage.get(identity) ?? { times: [], count: 0 }
  record.times = record.times.filter((t) => t > now - 60000)
  return record
}
export function localQuota(identity: AIIdentity) {
  if (!localURL) throw error('未启用本地模型', 503)
  if (identity === unlimitedAI) return unlimitedQuota
  const record = usageFor(identity, Date.now())
  return {
    daily: services.daily,
    rpm: services.rpm,
    dayLeft: Math.max(0, services.daily - record.count),
    minuteLeft: Math.max(0, services.rpm - record.times.length),
  }
}
async function runLocal<T>(identity: AIIdentity, call: (c: Connection) => Promise<T>) {
  if (!localURL) throw error('未启用本地模型', 503)
  if (busy) throw error('已超出限制', 429)
  if (identity !== unlimitedAI) {
    const now = Date.now()
    const record = usageFor(identity, now)
    if (record.count >= services.daily || record.times.length >= services.rpm) throw error('已超出限制', 429)
    record.times.push(now)
    record.count++
    usage.set(identity, record)
  }
  busy = true
  try {
    return await call({
      id: 'local',
      name: '免费 · 本地模型',
      url: localURL.replace(/\/+$/, ''),
      model: localName,
      apiKey: process.env.SUNWARD_RUNTIME_TOKEN || '',
    })
  } catch {
    throw error('本地模型暂不可用', 502)
  } finally {
    busy = false
  }
}
