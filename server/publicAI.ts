import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { platformFor } from '../shared/domestic.ts'
import { date, today, type AIProvider } from '../shared/domain.ts'
import type { Connection } from '../shared/chat.ts'
import { InterruptedStream } from '../shared/chatStream.ts'
import { error } from './db.ts'
import { paidEnabled, quota, reserveDeepSeek, type AIIdentity } from './aiQuota.ts'

type Vendor = 'zhipu' | 'bailian' | 'deepseek'
function secret(vendor: Vendor) {
  const dir = process.env.SUNWARD_AI_DIR
  if (dir) {
    try {
      return readFileSync(join(dir, vendor), 'utf8').trim()
    } catch {
      return ''
    }
  }
  return process.env['SUNWARD_' + vendor.toUpperCase() + '_KEY']?.trim() || ''
}

const names = { zhipu: '智谱', deepseek: 'DeepSeek', bailian: '百炼' }
const models = { bailian: 'qwen3.8-flash', deepseek: 'deepseek-flash' }

// The operator must first enable FreeTierOnly for this exact model in Beijing.
// An existing API key alone is never permission to incur a Bailian charge.
let exhausted = false
function bailianEnabled() {
  const until = process.env.SUNWARD_BAILIAN_FREE_UNTIL
  return !exhausted && !!until && date(until).toISODate() === until && today() < until
}

function backups() {
  const available: (keyof typeof models)[] = []
  if (bailianEnabled() && secret('bailian')) available.push('bailian')
  if (paidEnabled() && secret('deepseek')) available.push('deepseek')
  return available
}
export function publicProvider(): AIProvider | undefined {
  if (!secret('zhipu')) return
  const available = backups()
  return {
    id: 'public',
    name: '向晴免费 AI',
    url: '',
    model: 'GLM-4.7-Flash',
    backup: available.length > 0,
    backups: available.map((id) => names[id]),
  }
}

class Unavailable extends Error {
  constructor(readonly status = 503) {
    super('服务暂不可用')
  }
}

type Route = { id: Vendor; model: string; timeout: number }
function routes(vision: boolean, thinking: boolean) {
  const list: Route[] = []
  // The vision model also accepts text. Never send images to the text-only model.
  if (!vision) list.push({ id: 'zhipu', model: 'glm-4.7-flash', timeout: thinking ? 30000 : 18000 })
  list.push({ id: 'zhipu', model: 'glm-4.6v-flash', timeout: vision ? 26000 : thinking ? 18000 : 12000 })
  for (const id of backups())
    list.push({ id, model: models[id], timeout: thinking || vision ? 30000 : 24000 })
  return list
}

async function attempt<T>({ id, model, timeout }: Route, call: (service: Connection) => Promise<T>) {
  if (id === 'bailian' && !bailianEnabled()) throw new Unavailable()
  const apiKey = secret(id)
  if (!apiKey) throw new Unavailable()
  const provider = platformFor(id)!
  const settle = id === 'deepseek' ? await reserveDeepSeek() : undefined
  const request: typeof fetch = async (url, init) => {
    const deadline = AbortSignal.timeout(timeout)
    let response: Response
    try {
      response = await fetch(url, {
        ...init,
        signal: init?.signal ? AbortSignal.any([init.signal, deadline]) : deadline,
      })
    } catch (err) {
      if (err instanceof TypeError || deadline.aborted) throw new Unavailable()
      throw err
    }
    const status = response.status
    if (!response.ok) {
      if (id === 'bailian' && status === 403) {
        const body = await response.json().catch(() => null)
        const code = body?.error?.code ?? body?.code
        if (code === 'AllocationQuota.FreeTierOnly' || code === 'AllocationQuota.FreeTierOnly.') {
          // These grants do not renew. Skip further attempts until reconfigured.
          exhausted = true
          throw new Unavailable(429)
        }
      } else await response.body?.cancel().catch(() => {})
      if (status >= 400 && status < 500 && status !== 408) await settle?.(null)
      // Switch on upstream capacity, unavailable credentials/model or outage.
      // Input validation and content-policy rejections must not trigger paid retries.
      if ([401, 402, 404, 408, 429].includes(status) || status >= 500) throw new Unavailable(status)
    }
    return response
  }
  return call({ id, name: provider.name, url: provider.url, model, apiKey, request, settle })
}

// The browser controls neither the routing order nor the upstream credentials.
export async function publicAI<T>(
  identity: AIIdentity,
  vision: boolean,
  call: (service: Connection) => Promise<T>,
  thinking = false,
) {
  if (!secret('zhipu')) throw error('公共 AI 暂未开启', 503)
  await quota(identity, true)
  let limited = false
  let zhipuUnavailable = false
  for (const [index, route] of routes(vision, thinking).entries()) {
    if (zhipuUnavailable && route.id === 'zhipu') continue
    try {
      const value = await attempt(route, call)
      return { value, engine: names[route.id] + ' · ' + route.model + (index ? '（自动切换）' : '') }
    } catch (err) {
      if ((err as { statusCode?: number }).statusCode === 429) throw error('已超出限制', 429)
      if (err instanceof Unavailable) {
        if (route.id === 'zhipu' && [401, 402].includes(err.status)) zhipuUnavailable = true
        limited = err.status === 429
        continue
      }
      if (err instanceof InterruptedStream || (err as Error).name === 'TimeoutError') {
        limited = false
        continue
      }
      // Never relay provider headers, request bodies, or original errors.
      throw error('公共模型暂不可用', 502)
    }
  }
  if (limited) throw error('已超出限制', 429)
  throw error('公共模型暂不可用', 502)
}
