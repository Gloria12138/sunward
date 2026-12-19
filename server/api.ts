import Fastify, { type FastifyRequest } from 'fastify'
import staticFiles from '@fastify/static'
import { sql } from 'drizzle-orm'
import { resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { Type as T, type Static } from '@sinclair/typebox'
import { payloads, today, empty } from '../shared/domain.ts'
import { db, tick, readSpace, error } from './db.ts'
import { authRoutes, authenticate, owner, address } from './auth.ts'
import { resumeAiSchema, type ResumeInput } from '../shared/resume.ts'
import { reviewLocal, infer, extractJD, origins, localQuota } from './models.ts'
import { readExtras } from './life.ts'
import { resumeRoutes } from './resumes.ts'
import { command } from './commands.ts'
import { publicRoutes, chatSchema as localChat } from './publicRoutes.ts'
const app = Fastify({
  logger: false,
  bodyLimit: 160000,
  ajv: { customOptions: { removeAdditional: 'all', coerceTypes: false } },
})
const port = Number(process.env.PORT || 4317)
app.addHook('onRequest', async (req, res) => {
  const host = req.headers.host || ''
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/.test(host) && host !== process.env.PUBLIC_HOST)
    throw error('请使用已配置的域名或本机地址访问', 403)
  res
    .header('X-Content-Type-Options', 'nosniff')
    .header('X-Frame-Options', 'DENY')
    .header('Referrer-Policy', 'no-referrer')
    .header(
      'Content-Security-Policy',
      req.url.split('?')[0] === '/assets/ocr/worker.min.js'
        ? "default-src 'self';script-src 'self' 'wasm-unsafe-eval';frame-ancestors 'none';base-uri 'none'"
        : "default-src 'self';img-src 'self' data:;style-src 'self' 'unsafe-inline';connect-src 'self' " +
            origins +
            ";frame-ancestors 'none';base-uri 'none'",
    )
  if (!req.url.startsWith('/api/')) return
  res.header('cache-control', 'no-store')
  if (req.headers.origin) {
    let origin
    try {
      origin = new URL(req.headers.origin)
    } catch {
      throw error('请求来源无效', 403)
    }
    if (origin.host !== host || (process.env.PUBLIC_HOST && origin.protocol !== 'https:'))
      throw error('请求来源无效', 403)
  }
  if (req.url === '/api/health') return
  await authenticate(req)
})
app.setErrorHandler((err: any, req, res) => {
  const status = Number(err.statusCode) || 500
  if (status >= 500) console.error(req.method, req.routeOptions.url, err.code || err.name)
  res.code(status).send({
    message: err.validation
      ? err.validation.some(
          (issue: { instancePath: string; params: { missingProperty?: string } }) =>
            issue.instancePath?.endsWith('/goal') || issue.params?.missingProperty === 'goal',
        )
        ? '每个任务和定时计划都必须关联目标'
        : '输入有误，请检查日期、字段长度或数值'
      : status >= 500
        ? req.url.startsWith('/api/public-')
          ? '向晴免费 AI 暂不可用，请稍后再试或切换个人模型。'
          : req.url === '/api/recognize-job' || req.url === '/api/resume-review'
            ? '本地模型暂不可用，请稍后重试或更换模型。'
            : '暂时保存失败，请稍后再试'
        : err.message,
  })
})
app.get('/api/health', async () => {
  const row = (
    await db.execute(
      sql`SELECT heartbeat, now()-heartbeat<interval '35 seconds' AS ok FROM sw_runtime WHERE id=1`,
    )
  ).rows[0]
  return { api: true, worker: row?.ok || false, heartbeat: row?.heartbeat }
})
authRoutes(app)
resumeRoutes(app)
app.get('/api/state', async (req) => {
  const space = owner(req)
  await tick(undefined, space)
  return db.transaction(
    async (tx) => {
      const data = await readSpace(tx, space)
      const day = today()
      const runtime = (await tx.execute(sql`SELECT heartbeat FROM sw_runtime WHERE id=1`)).rows[0]
      return {
        ...data,
        tasks: data.tasks.filter((t) => !t.deleted || t.routine),
        plans: data.plans.filter((p) => !p.deleted),
        today: day,
        ...(await readExtras(tx, space, day)),
        worker: runtime?.heartbeat,
      }
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  )
})
for (const kind of Object.keys(payloads) as (keyof typeof payloads)[]) {
  if (kind === 'chat') continue
  app.post('/api/' + kind, { schema: { body: payloads[kind] } }, async (req) => {
    const id = String(req.headers['idempotency-key'] || '')
    if (!/^[a-zA-Z0-9-]{12,80}$/.test(id)) throw error('缺少操作标识')
    return command(owner(req), id, kind, req.body as any)
  })
}
const modelIdentity = (req: FastifyRequest) =>
  req.headers['x-sunward'] === 'demo' ? 'guest:' + address(req) : 'user:' + owner(req)
app.get('/api/local-quota', async (req) => localQuota(modelIdentity(req)))
app.post<{ Body: ResumeInput }>('/api/resume-review', { schema: { body: resumeAiSchema } }, async (req) => {
  if (req.body.lines.length !== 1 || JSON.stringify(req.body).length > 2600) throw error('请缩短材料后再试。')
  return { text: await reviewLocal(modelIdentity(req), req.body) }
})
const jdText = T.Object(
  { text: T.String({ minLength: 1, maxLength: 2200, pattern: '\\S' }) },
  { additionalProperties: false },
)
app.post<{ Body: Static<typeof jdText> }>('/api/recognize-job', { schema: { body: jdText } }, async (req) => {
  const identity = modelIdentity(req)
  return extractJD(identity, req.body.text)
})
publicRoutes(app, modelIdentity)
app.post<{ Body: Static<typeof localChat> }>('/api/chat', { schema: { body: localChat } }, async (req) => {
  const identity = modelIdentity(req)
  return infer(identity, {
    text: req.body.text,
    history: req.body.history,
    items: (req.body.titles || []).map((name) => ({ ...empty(), name })),
  })
})
if (existsSync('dist/index.html'))
  await app.register(staticFiles, { root: resolve('dist'), dotfiles: 'deny' })
await app.listen({ host: process.env.BIND || '127.0.0.1', port })
console.log('向晴已启动：http://127.0.0.1:' + port)
