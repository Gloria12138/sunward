import type { FastifyInstance, FastifyRequest } from 'fastify'
import { PassThrough } from 'node:stream'
import { Type as T, type Static } from '@sinclair/typebox'
import { empty, payloads } from '../shared/domain.ts'
import { interpret } from '../shared/chat.ts'
import { recognizeJob } from '../shared/jobAI.ts'
import { reviewText } from '../shared/resumeAI.ts'
import { resumeAiSchema } from '../shared/resume.ts'
import { publicAI } from './publicAI.ts'
import { quota, type AIIdentity } from './aiQuota.ts'
import { error } from './db.ts'

export const chatSchema = T.Object({
  text: payloads.chat.properties.text,
  history: payloads.chat.properties.history,
  titles: T.Optional(T.Array(T.String({ maxLength: 120 }), { maxItems: 15 })),
  thinking: T.Optional(T.Boolean()),
})
const job = T.Object({
  text: T.String({ maxLength: 12000 }),
  images: T.Array(T.String({ maxLength: 5500000 }), { maxItems: 3 }),
  purpose: T.Union([T.Literal('job'), T.Literal('skills')]),
})
const review = T.Object({
  jd: T.String({ maxLength: 9000 }),
  lines: T.Array(resumeAiSchema.properties.lines.items, { minItems: 1, maxItems: 40 }),
})

export function publicRoutes(app: FastifyInstance, identity: (req: FastifyRequest) => AIIdentity) {
  app.get('/api/public-quota', async (req) => quota(identity(req)))
  app.post<{ Body: Static<typeof chatSchema> }>(
    '/api/public-chat',
    { schema: { body: chatSchema } },
    async (req, reply) => {
      const { text, history, titles = [] } = req.body
      const input = {
        text,
        history: history.slice(-4).map((s) => s.slice(0, 200)),
        items: titles.map((name) => ({ ...empty(), name })),
      }
      // Delay opening a stream until real text arrives so quota errors stay HTTP 429.
      let stream: PassThrough | undefined
      const send = (event: unknown) => {
        if (!stream) {
          stream = new PassThrough()
          reply.type('application/x-ndjson; charset=utf-8').header('X-Accel-Buffering', 'no').send(stream)
        }
        if (!stream.destroyed) stream.write(JSON.stringify(event) + '\n')
      }
      try {
        const { value, engine } = await publicAI(
          identity(req),
          false,
          (c) => {
            if (stream) send({ reset: true })
            return interpret(input, req.body.thinking ? { ...c, onThought: (delta) => send({ delta }) } : c)
          },
          req.body.thinking,
        )
        if (!stream) return { ...value, engine }
        send({ result: { ...value, engine } })
      } catch (err) {
        if (!stream) throw err
        send({ error: (err as { statusCode?: number }).statusCode === 429 ? 429 : 502 })
      } finally {
        stream?.end()
      }
      return reply
    },
  )
  app.post<{ Body: Static<typeof job> }>(
    '/api/public-job',
    { bodyLimit: 12 * 1024 * 1024, schema: { body: job } },
    async (req) => {
      const { text, images, purpose } = req.body
      if (!images.length && !text.trim()) throw error('请提供岗位描述或截图')
      for (const url of images) {
        // Only data from the browser JPEG encoder, never remote URLs or arbitrary files.
        if (
          !url.startsWith('data:image/jpeg;base64,/9j/') ||
          !/^[A-Za-z0-9+/]+=*$/.test(url.slice(23)) ||
          !Buffer.from(url.slice(23), 'base64')
            .subarray(-2)
            .equals(Buffer.from([255, 217]))
        )
          throw error('请重新上传岗位截图')
      }
      return publicAI(identity(req), images.length > 0, (c) =>
        recognizeJob(c, text, images, AbortSignal.timeout(55000), purpose),
      )
    },
  )
  app.post<{ Body: Static<typeof review> }>(
    '/api/public-review',
    { schema: { body: review } },
    async (req) => {
      if (req.body.lines.reduce((n, l) => n + l.text.length, 0) > 12000)
        throw error('请将简历正文缩短到 12000 字以内')
      return publicAI(identity(req), false, (c) => reviewText(c, req.body, AbortSignal.timeout(60000)))
    },
  )
}
