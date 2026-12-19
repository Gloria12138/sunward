import { unlock, personalStorage } from './vault'
import type { AIProvider } from '../shared/domain'
import { lines, type ThoughtListener } from '../shared/chatStream'
type Profile = { id: string; name: string; vault: string; aiUnlimited?: boolean }
type Session = {
  user: Profile | null
  legacyAvailable: boolean
  providers: AIProvider[]
  rpm: number
  daily: number
}
export let account: Session
export let space: 'home' | 'demo' = 'demo'
export let key = ['state', space as string]
export const storage = (name: string) => 'sunward:' + key[1] + ':' + name
const memory = new Map<string, string>()
export let local: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = {
  getItem: (k) => memory.get(k) ?? null,
  setItem: (k, v) => {
    memory.set(k, v)
  },
  removeItem: (k) => {
    memory.delete(k)
  },
}
export class HttpError extends Error {
  constructor(
    msg: string,
    public status = 0,
  ) {
    super(msg)
  }
}
export const ownerCode = location.hash.match(/^#bind=([a-f0-9]{64})$/)?.[1]
if (ownerCode) history.replaceState(null, '', '/#home')
const changes = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('sunward-auth')
function reset() {
  document.body.replaceChildren()
  history.replaceState(null, '', '/#home')
  location.reload()
}
if (changes) changes.onmessage = reset
addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload()
})
export async function connect(
  path: string,
  body?: unknown,
  opts: { id?: string; signal?: AbortSignal; onThought?: ThoughtListener } = {},
) {
  const res = await fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      'x-sunward': path === 'logout' && account.user ? account.user.id : key[1],
      ...(body
        ? { 'content-type': 'application/json', 'idempotency-key': opts.id || crypto.randomUUID() }
        : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: opts.signal || AbortSignal.timeout(path === 'chat' ? 32000 : 10000),
  })
  if (res.status === 401 && space === 'home') reset()
  if (
    opts.onThought &&
    res.ok &&
    res.body &&
    res.headers.get('content-type')?.includes('application/x-ndjson')
  ) {
    for await (const frame of lines(res.body)) {
      const event = JSON.parse(frame)
      if (event.reset) opts.onThought('')
      if (typeof event.delta === 'string') opts.onThought(event.delta)
      if (event.error) throw new HttpError(event.error === 429 ? '已超出限制' : '模型暂不可用', event.error)
      if (event.result) return event.result
    }
    throw Error('对话中断')
  }
  const value = await res.json()
  if (!res.ok) throw new HttpError(value.message, res.status)
  return value
}
export async function bootstrap() {
  account = await connect('session')
  if (account.user && !new URLSearchParams(location.search).has('demo')) {
    space = 'home'
    key = ['state', account.user.id]
    await unlock(account.user.vault, storage('draft:'))
    local = personalStorage
  }
}
export async function changeSession(action: 'register' | 'login' | 'logout', body: unknown = {}) {
  await connect(action, body)
  changes?.postMessage('changed')
  reset()
}
