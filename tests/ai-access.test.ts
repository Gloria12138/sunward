import { test, expect, vi } from 'vitest'
import Fastify from 'fastify'
import { randomUUID, randomBytes, createHash } from 'node:crypto'
import { sql } from 'drizzle-orm'

test.skipIf(!process.env.SUNWARD_TEST_DATABASE)(
  '豁免只取决于服务端会话，普通账号及体验空间独立限流',
  async () => {
    vi.stubEnv('DATABASE_URL', process.env.SUNWARD_TEST_DATABASE!)
    vi.stubEnv('SUNWARD_AI_DIR', '')
    vi.stubEnv('SUNWARD_ZHIPU_KEY', 'test-key')
    vi.stubEnv('SUNWARD_PROXY', '0')
    const { db, pool } = await import('../server/db')
    const { authenticate, modelIdentity, authRoutes } = await import('../server/auth')
    const { publicRoutes } = await import('../server/publicRoutes')
    const app = Fastify({ logger: false })
    app.addHook('onRequest', authenticate)
    authRoutes(app)
    publicRoutes(app, modelIdentity)
    const owner = randomUUID(),
      user = randomUUID(),
      token = randomBytes(32).toString('hex')
    const headers = { 'x-sunward': user, cookie: 'sunward_session=' + token }
    const info = () => app.inject({ method: 'GET', url: '/api/public-quota', headers })
    const payload = { text: '散步', history: [], aiUnlimited: true, owner, username: user, thinking: true }
    const send = () => app.inject({ method: 'POST', url: '/api/public-chat', headers, payload })
    const spy = vi.fn(async () =>
      Response.json({
        choices: [{ message: { content: JSON.stringify({ intent: 'chat', reply: '你好', items: [] }) } }],
      }),
    )
    vi.stubGlobal('fetch', spy)
    try {
      await db.execute(sql`INSERT INTO sw_spaces(owner,prefs) VALUES(${owner},'{}')`)
      await db.execute(
        sql`INSERT INTO sw_users(owner,public_id,username,salt,password_hash) VALUES(${owner},${user},${user},'test','test')`,
      )
      await db.execute(
        sql`INSERT INTO sw_sessions(digest,owner) VALUES(${createHash('sha256').update(token).digest('hex')},${owner})`,
      )
      expect((await info()).json()).toMatchObject({ daily: 10, minuteLeft: 5 })
      const requests = await Promise.all(Array.from({ length: 8 }, send))
      expect(requests.filter((r) => r.statusCode === 429)).toHaveLength(3)
      expect(spy).toHaveBeenCalledTimes(5)
      await db.execute(sql`UPDATE sw_users SET ai_unlimited=true WHERE owner=${owner}`)
      expect((await info()).json()).toMatchObject({ unlimited: true, dayLeft: null })
      for (let i = 0; i < 11; i++) expect((await send()).statusCode).toBe(200)
      expect(
        (await app.inject({ method: 'GET', url: '/api/public-quota', headers: { 'x-sunward': user } }))
          .statusCode,
      ).toBe(401)
      expect(
        (
          await app.inject({
            method: 'GET',
            url: '/api/public-quota',
            headers: { ...headers, 'x-sunward': randomUUID() },
          })
        ).statusCode,
      ).toBe(401)
      expect(
        (
          await app.inject({
            method: 'GET',
            url: '/api/public-quota',
            headers: { ...headers, 'x-sunward': 'demo' },
          })
        ).json(),
      ).toMatchObject({ daily: 3 })
      await db.execute(sql`UPDATE sw_users SET ai_unlimited=false WHERE owner=${owner}`)
      expect((await send()).statusCode).toBe(429)
      expect(spy).toHaveBeenCalledTimes(16)
    } finally {
      vi.unstubAllGlobals()
      vi.unstubAllEnvs()
      await app.close()
      await db.execute(sql`DELETE FROM sw_users WHERE owner=${owner}`)
      await db.execute(sql`DELETE FROM sw_spaces WHERE owner=${owner}`)
      await pool.end()
    }
  },
)
