// Only the active account can load its encrypted drafts and model credentials.
const encoder = new TextEncoder()
let key: CryptoKey
const drafts = new Map<string, string>()
const pending = new Map<string, symbol>()
export async function unlock(material: string, prefix: string) {
  const hash = await crypto.subtle.digest('SHA-256', encoder.encode(material))
  key = await crypto.subtle.importKey('raw', hash, 'AES-GCM', false, ['encrypt', 'decrypt'])
  await Promise.all(
    Object.keys(localStorage)
      .filter((name) => name.startsWith(prefix))
      .map(async (name) => {
        try {
          drafts.set(name, await unseal(name, localStorage.getItem(name)!))
        } catch {
          /* A corrupted draft must not block access to the account. */
        }
      }),
  )
}
export async function seal(context: string, text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(context) },
    key,
    encoder.encode(text),
  )
  const bytes = new Uint8Array(12 + ciphertext.byteLength)
  bytes.set(iv)
  bytes.set(new Uint8Array(ciphertext), 12)
  return btoa(Array.from(bytes, (x) => String.fromCharCode(x)).join(''))
}
export async function unseal(context: string, value: string) {
  const bytes = Uint8Array.from(atob(value), (c) => c.charCodeAt(0))
  const clear = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: encoder.encode(context) },
    key,
    bytes.slice(12),
  )
  return new TextDecoder().decode(clear)
}
export function draftKeys(prefix: string) {
  return [...drafts.keys()].filter((key) => key.startsWith(prefix))
}

export async function saveDraft(name: string, value: string) {
  drafts.set(name, value)
  const revision = Symbol()
  pending.set(name, revision)
  try {
    const ciphertext = await seal(name, value)
    if (pending.get(name) === revision) localStorage.setItem(name, ciphertext)
  } finally {
    if (pending.get(name) === revision) pending.delete(name)
  }
}

export const personalStorage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = {
  getItem(name) {
    return name.includes(':draft:') ? (drafts.get(name) ?? null) : localStorage.getItem(name)
  },
  setItem(name, value) {
    if (!name.includes(':draft:')) return localStorage.setItem(name, value)
    void saveDraft(name, value).catch(() => {
      /* Keep the draft available in memory if storage is full. */
    })
  },
  removeItem(name) {
    pending.delete(name)
    drafts.delete(name)
    localStorage.removeItem(name)
  },
}
