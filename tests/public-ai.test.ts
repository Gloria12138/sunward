import { test, expect, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import Fastify from 'fastify'

test.skipIf(!process.env.SUNWARD_TEST_DATABASE)(
  '公共模型固定路由、共享额度、账户隔离、并发和付费预算',
  async () => {
    vi.stubEnv('DATABASE_URL', process.env.SUNWARD_TEST_DATABASE!)
    vi.stubEnv('SUNWARD_AI_DIR', '')
    vi.stubEnv('SUNWARD_ZHIPU_KEY', 'unit-zhipu')
    vi.stubEnv('SUNWARD_DEEPSEEK_KEY', 'unit-deepseek')
    vi.stubEnv('SUNWARD_BAILIAN_KEY', 'unit-bailian')
    vi.stubEnv('SUNWARD_AI_BUDGET', '30')
    const { pool } = await import('../server/db')
    const { quota, costMicros, reserveBackup } = await import('../server/aiQuota')
    const { publicRoutes } = await import('../server/publicRoutes')
    const { services } = await import('../server/models')
    const id = 'user:' + randomUUID(),
      other = 'user:' + randomUUID(),
      guest = 'guest:' + randomUUID()
    const app = Fastify({ logger: false })
    publicRoutes(app, () => id)
    const calls: string[] = []
    const text = '在创业项目下边创建几个任务，开发部署向晴任务管理系统。'
    const message = JSON.stringify({
      intent: 'tasks',
      reply: '',
      items: [{ title: '上线', category: '工作', step: '验收' }],
      engine: 'spoofed',
    })
    let status = 429
    let deepStatus = 200
    let secondFree = false
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, opts: RequestInit) => {
        const data = JSON.parse(String(opts.body))
        const primary = url.startsWith('https://open.bigmodel.cn/')
        const deep = url === 'https://api.deepseek.com/chat/completions'
        calls.push(data.model)
        expect(opts.redirect).toBe('error')
        expect((opts.headers as Record<string, string>).authorization).toBe(
          'Bearer unit-' + (primary ? 'zhipu' : deep ? 'deepseek' : 'bailian'),
        )
        if (primary && status === 408) throw new DOMException('timeout', 'TimeoutError')
        if (primary && status !== 200 && !(secondFree && data.model === 'glm-4.6v-flash'))
          return new Response('unit-private', { status })
        if (deep && deepStatus !== 200) return new Response('unit-private', { status: deepStatus })
        return Response.json({
          choices: [{ message: { content: message } }],
          usage: { prompt_tokens: 500, completion_tokens: 150 },
        })
      }),
    )
    try {
      const session = JSON.stringify(services)
      expect(services.providers[0].id).toBe('public')
      expect(services.providers[0].backups).toEqual(['DeepSeek', '百炼'])
      expect(session).not.toContain('unit-')
      const chat = () =>
        app.inject({
          method: 'POST',
          url: '/api/public-chat',
          payload: {
            text,
            history: [],
            model: 'unexpected',
            url: 'https://example.org',
            apiKey: 'untrusted',
          },
        })
      const response = await chat()
      expect(response.json().engine).toContain('DeepSeek')
      expect(response.body).not.toContain('unit-')
      expect(calls).toEqual(['glm-4.7-flash', 'glm-4.6v-flash', 'deepseek-flash'])
      expect(await quota(id)).toMatchObject({ daily: 10, dayLeft: 9, minuteLeft: 4 })
      expect(costMicros(500, 150)).toBe(220)
      expect(costMicros(500, 150, 'deepseek', Date.parse('2026-12-15T09:00:00+08:00'))).toBe(2200)
      expect(costMicros(500, 150, 'deepseek', Date.parse('2026-12-15T12:00:00+08:00'))).toBe(1100)
      expect(costMicros(500, 150, 'deepseek', Date.parse('2026-12-19T14:00:00+08:00'))).toBe(1100)
      status = 200
      expect((await chat()).json().engine).toContain('智谱')
      expect(
        (
          await app.inject({
            method: 'POST',
            url: '/api/public-job',
            payload: { text: '', purpose: 'job', images: ['https://example.com/photo'] },
          })
        ).statusCode,
      ).toBe(400)
      const job = await app.inject({
        method: 'POST',
        url: '/api/public-job',
        payload: { text: '', purpose: 'job', images: ['data:image/jpeg;base64,/9j/2Q=='] },
      })
      expect(job.statusCode).toBe(200)
      expect(calls.at(-1)).toBe('glm-4.6v-flash')
      status = 403
      const fail = await chat()
      expect(fail.statusCode).toBe(502)
      expect(fail.body).not.toContain('unit-')
      expect(calls.at(-1)).toBe('glm-4.7-flash')
      status = 408
      deepStatus = 402
      const review = await app.inject({
        method: 'POST',
        url: '/api/public-review',
        payload: { jd: '岗位', lines: [{ id: 1, text: '内容' }] },
      })
      expect(review.json().engine).toContain('百炼')
      expect(calls.slice(-4)).toEqual(['glm-4.7-flash', 'glm-4.6v-flash', 'deepseek-flash', 'qwen3.7-flash'])
      expect((await chat()).statusCode).toBe(429)
      expect(await quota(id)).toMatchObject({ dayLeft: 5, minuteLeft: 0 })
      const later = Date.now() + 61000
      const results = await Promise.allSettled(Array.from({ length: 12 }, () => quota(id, true, later)))
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(5)
      await expect(quota(id, true, later + 61000)).rejects.toThrow('已超出限制')
      expect((await quota(other)).dayLeft).toBe(10)
      expect((await quota(guest)).dayLeft).toBe(3)
      vi.stubEnv('SUNWARD_AI_BUDGET', '0')
      const { publicAI } = await import('../server/publicAI')
      const { interpret } = await import('../shared/chat')
      status = 429
      expect(services.providers[0].backups).toEqual([])
      await expect(
        publicAI(other, false, (c) => interpret({ text, history: [], items: [] }, c)),
      ).rejects.toThrow('已超出限制')
      expect(calls.at(-1)).toBe('glm-4.6v-flash')
      const invoke = (image = false) =>
        publicAI(other, image, (c) => interpret({ text, history: [], items: [] }, c))
      secondFree = true
      expect((await invoke()).engine).toContain('glm-4.6v-flash')
      secondFree = false
      vi.stubEnv('SUNWARD_AI_BUDGET', '50')
      deepStatus = 200
      status = 503
      expect((await invoke(true)).engine).toContain('DeepSeek')
      expect(calls.slice(-2)).toEqual(['glm-4.6v-flash', 'deepseek-flash'])
      status = 401
      expect((await invoke()).engine).toContain('DeepSeek')
      expect(calls.slice(-2)).toEqual(['glm-4.7-flash', 'deepseek-flash'])
      vi.stubEnv('SUNWARD_DEEPSEEK_KEY', '')
      expect((await invoke()).engine).toContain('百炼')
      expect(services.providers[0].backups).toEqual(['百炼'])
      // Both paid routes contend for the same monthly pool, including parallel attempts.
      const { today } = await import('../shared/domain')
      const spend = async () =>
        Number(
          (await pool.query('SELECT micros FROM sw_ai_spend WHERE month=$1', [today().slice(0, 7)])).rows[0]
            .micros,
        )
      const base = await spend()
      vi.stubEnv('SUNWARD_AI_BUDGET', String((base + 260000) / 1e6))
      const refund = await reserveBackup('deepseek')
      await expect(reserveBackup('bailian')).rejects.toThrow('已超出限制')
      await refund(null)
      await refund(null)
      expect(await spend()).toBe(base)
      const attempts = await Promise.allSettled([reserveBackup('deepseek'), reserveBackup('deepseek')])
      expect(attempts.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
      for (const res of attempts) if (res.status === 'fulfilled') await res.value(null)
      expect(await spend()).toBe(base)
      vi.stubEnv('SUNWARD_ZHIPU_KEY', '')
      expect(services.providers.some((p) => p.id === 'public')).toBe(false)
    } finally {
      vi.unstubAllGlobals()
      vi.unstubAllEnvs()
      await app.close()
      await pool.end()
    }
  },
)
