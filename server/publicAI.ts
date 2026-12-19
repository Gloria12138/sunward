import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { platformFor } from '../shared/domestic.ts'
import type { AIProvider } from '../shared/domain.ts'
import type { Connection } from '../shared/chat.ts'
import { error } from './db.ts'
import { quota, reserveBackup } from './aiQuota.ts'

type Vendor = 'zhipu' | 'bailian'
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
export function publicProvider(): AIProvider | undefined {
  if (!secret('zhipu')) return
  return {
    id: 'public',
    name: '向晴免费 AI',
    url: '',
    model: 'GLM-4.7-Flash',
    backup: !!secret('bailian') && Number(process.env.SUNWARD_AI_BUDGET ?? 30) > 0,
  }
}
class Limited extends Error {}

// The browser supplies task data only. Choose both endpoints and models on the server.
export async function publicAI<T>(
  identity: string,
  vision: boolean,
  call: (service: Connection) => Promise<T>,
) {
  const primary = secret('zhipu')
  if (!primary) throw error('公共 AI 暂未开启', 503)
  await quota(identity, true)
  const attempt = async (id: Vendor, model: string, apiKey: string) => {
    const provider = platformFor(id)!
    const settle = id === 'bailian' ? await reserveBackup() : undefined
    const request: typeof fetch = async (url, init) => {
      const timeout = AbortSignal.timeout(id === 'zhipu' ? (vision ? 26000 : 18000) : 45000)
      const response = await fetch(url, {
        ...init,
        signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
      })
      if (response.status === 429) {
        await response.body?.cancel()
        throw new Limited()
      }
      if (settle && response.ok) {
        const body = await response.clone().json()
        await settle(body?.usage)
      }
      return response
    }
    const value = await call({ id, name: provider.name, url: provider.url, model, apiKey, request })
    return { value, engine: id === 'zhipu' ? '智谱 · ' + model : '百炼 · ' + model + '（自动切换）' }
  }
  try {
    try {
      return await attempt('zhipu', vision ? 'glm-4.6v-flash' : 'glm-4.7-flash', primary)
    } catch (e) {
      if (!(e instanceof Limited) && (e as Error).name !== 'TimeoutError') throw e
      const backup = secret('bailian')
      if (!backup) throw e
      return await attempt('bailian', 'qwen3.7-flash', backup)
    }
  } catch (e) {
    if (e instanceof Limited || (e as { statusCode?: number }).statusCode === 429)
      throw error('已超出限制', 429)
    // Never relay provider errors, response headers or request details.
    throw error('公共模型暂不可用', 502)
  }
}
