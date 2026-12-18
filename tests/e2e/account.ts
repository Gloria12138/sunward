import { randomUUID } from 'node:crypto'
import { expect, type APIRequestContext } from '@playwright/test'
export const headers = { 'x-sunward': 'demo' }
export const credentials = () => ({ username: 'qa' + randomUUID().slice(0, 18), password: randomUUID() })
export async function registerEmpty(request: APIRequestContext) {
  const data = credentials()
  const res = await request.post('/api/register', { headers, data })
  expect(res.status()).toBe(200)
  const login = await request.post('/api/login', { headers, data })
  expect(login.status()).toBe(200)
  return (await (await request.get('/api/session', { headers })).json()).user.id as string
}
// Established-space tests use stable goal IDs. New registrations start with zero goals.
export async function register(request: APIRequestContext) {
  const id = await registerEmpty(request)
  for (const [category, name] of ['求职准备', '创业与项目', '学习成长', '健康生活', '生活与关系'].entries()) {
    const res = await submit(request, id, 'goal', {
      id: 'g' + category,
      category,
      name,
      metric: '',
      archived: false,
    })
    expect(res.status()).toBe(200)
  }
  return id
}
export const submit = (
  request: APIRequestContext,
  id: string,
  kind: string,
  data: unknown,
  key = String(randomUUID()),
) => request.post('/api/' + kind, { headers: { 'x-sunward': id, 'idempotency-key': key }, data })
