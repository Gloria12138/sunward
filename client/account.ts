import { unlock, personalStorage } from './vault'
import type { AIProvider } from '../shared/domain'
type Profile = { id: string; name: string; vault: string }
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
  opts: { id?: string; signal?: AbortSignal } = {},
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
