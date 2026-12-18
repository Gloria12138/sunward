import { localModels } from './domestic.ts'

// The server-only, keyless option is an internal inference service, never a public gateway.
export function localEndpoint(raw: string, model: string) {
  if (!localModels.includes(model)) return false
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    return false
  }
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password || u.search || u.hash)
    return false
  const host = u.hostname
  if (host === '[::1]' || host === 'host.docker.internal' || /^[a-z][\w-]*$/i.test(host)) return true
  const parts = host.split('.')
  if (parts.length !== 4 || parts.some((part) => !/^\d+$/.test(part) || Number(part) > 255)) return false
  const [a, b] = parts.map(Number)
  return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31)
}
