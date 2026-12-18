import { register, submit, headers as guest, credentials } from './account'
import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { empty, today, every, type Snapshot } from '../../shared/domain'
test('多次确认只提交一次，隔离空间，禁止过期版本覆盖', async ({ request, playwright, baseURL }) => {
  const second = await playwright.request.newContext({ baseURL })
  const one = await register(request),
    two = await register(second)
  const state = async (space = one): Promise<Snapshot> =>
    await (
      await (space === one ? request : second).get('/api/state', { headers: { 'x-sunward': space } })
    ).json()
  const send = (p: string, data: any, key = randomUUID(), space = one) =>
    submit(space === one ? request : second, space, p, data, key)
  expect((await second.get('/api/state', { headers: { 'x-sunward': one } })).status()).toBe(401)
  expect((await request.get('/api/state', { headers: guest })).status()).toBe(401)
  expect((await request.get('/api/state', { headers: { 'x-sunward': 'home' } })).status()).toBe(401)
  const name = '实际时长测试' + randomUUID()
  const d = { ...empty(today(), 3, 'g3'), name, days: every, minutes: 60 }
  const key = randomUUID()
  const results = await Promise.all([
    send('create', { items: [d] }, key),
    send('create', { items: [d] }, key),
  ])
  for (const r of results) expect(r.ok()).toBeTruthy()
  const a = await state(),
    list = a.tasks.filter((t) => t.name === name)
  expect(list).toHaveLength(1)
  expect(a.plans.filter((t) => t.name === name)).toHaveLength(1)
  expect((await state(two)).tasks.some((t) => t.name === name)).toBeFalsy()
  expect((await send('task', list[0], randomUUID(), two)).status()).toBe(404)
  await second.dispose()
  const finished = await send('task', { ...list[0], status: 2, real: 18 })
  expect(finished.ok()).toBeTruthy()
  expect((await send('task', list[0])).status()).toBe(409)
  expect((await state()).tasks.find((t) => t.id === list[0].id)?.real).toBe(18)
  expect((await send('undo', { command: key })).status()).toBe(409)
  expect((await send('create', { items: [d] })).status()).toBe(409)
  const p = a.plans.find((t) => t.name === name)!
  expect((await send('plan', { ...p, deleted: true })).ok()).toBeTruthy()
  const active = (await state()).tasks.find((t) => t.name === name)!
  await send('task', { ...active, deleted: true })
})
test('无效日期导致整批回滚，跨来源写入被拒', async ({ request }) => {
  const d = { ...empty(today(), 4, 'g4'), name: '测试回滚' + randomUUID() }
  const headers = { 'x-sunward': await register(request), 'idempotency-key': randomUUID() }
  const bad = await request.post('/api/create', {
    headers,
    data: { items: [d, { ...d, day: '2026-02-31' }] },
  })
  expect(bad.status()).toBe(400)
  const r = await request.get('/api/state', { headers })
  expect((await r.text()).includes(d.name)).toBeFalsy()
  expect(
    (
      await request.post('/api/create', {
        headers: { ...headers, origin: 'https://example.com' },
        data: { items: [d] },
      })
    ).status(),
  ).toBe(403)
})
test('拒绝缺失、空白、无效和类别不符的目标以及无目标定时任务', async ({ request }) => {
  const id = await register(request)
  const send = (data: unknown) =>
    request.post('/api/create', { headers: { 'x-sunward': id, 'idempotency-key': randomUUID() }, data })
  for (const goal of [undefined, '', 'absent', 'g0']) {
    for (const days of [[], every]) {
      const result = await send({ items: [{ ...empty(today(), 3), name: '无效关联', goal, days }] })
      expect(result.status()).toBe(400)
      expect((await result.json()).message).toContain('目标')
    }
  }
})

test('访客无数据接口，登录错误、退出和账号切换不会串读记录', async ({ request }) => {
  const data = credentials()
  const post = (path: string, body: object) => request.post('/api/' + path, { headers: guest, data: body })
  expect((await request.get('/api/state', { headers: guest })).status()).toBe(401)
  expect((await post('register', { ...data, ownerCode: 'not-the-code' })).status()).toBe(403)
  expect((await post('register', data)).status()).toBe(200)
  const session = async () => (await (await request.get('/api/session', { headers: guest })).json()).user
  const first = await session()
  const state = async (id: string) => request.get('/api/state', { headers: { 'x-sunward': id } })
  const win = {
    id: 'same',
    title: '第一位用户的记录',
    body: '只在我的空间',
    color: 1,
    day: today(),
    version: 0,
  }
  const sharedId = randomUUID()
  expect((await submit(request, first.id, 'win', win, sharedId)).status()).toBe(200)
  expect((await submit(request, first.id, 'logout', {})).status()).toBe(200)
  expect((await state(first.id)).status()).toBe(401)
  expect((await post('login', { ...data, password: 'not-my-password' })).status()).toBe(401)
  expect(await session()).toBeNull()
  const second = await register(request)
  expect((await state(first.id)).status()).toBe(401)
  expect((await (await state(second)).json()).wins).toEqual([])
  expect((await submit(request, second, 'win', { ...win, title: '另一人的记录' }, sharedId)).status()).toBe(
    200,
  )
  await post('login', data)
  expect((await (await state(first.id)).json()).wins[0].title).toBe(win.title)
  expect((await state(second)).status()).toBe(401)
})
