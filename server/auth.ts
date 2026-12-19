import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import type { FastifyRequest, FastifyReply, FastifyInstance } from 'fastify'
import { sql } from 'drizzle-orm'
import { db, error } from './db.ts'
import { services } from './models.ts'
import { isIP } from 'node:net'
import { unlimitedAI, type AIIdentity } from './aiQuota.ts'

type User = { owner: string; id: string; name: string; salt: string; ai_unlimited: boolean }
const sessions = new WeakMap<FastifyRequest, User>()
const hash = (s: string) => createHash('sha256').update(s).digest('hex')
const equal = (a: string, b: string) => timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)))
const sessionId = (req: FastifyRequest) =>
  hash(req.headers.cookie?.match(/(?:^|;\s*)sunward_session=([a-f0-9]{64})(?:;|$)/)?.[1] || '')
function cookie(reply: FastifyReply, token = '') {
  reply.header(
    'set-cookie',
    `sunward_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${token ? 604800 : 0}${process.env.PUBLIC_HOST ? '; Secure' : ''}`,
  )
}
export function address(req: FastifyRequest) {
  // Enable only on private listeners where the proxy overwrites this header.
  const ip = req.headers['x-real-ip']
  return process.env.SUNWARD_PROXY === '1' && typeof ip === 'string' && isIP(ip) ? ip : req.ip
}
export function modelIdentity(req: FastifyRequest): AIIdentity {
  if (req.headers['x-sunward'] === 'demo') return 'guest:' + address(req)
  const user = sessions.get(req)
  if (!user) throw error('请先登录', 401)
  return user.ai_unlimited === true ? unlimitedAI : 'user:' + user.owner
}
export function owner(req: FastifyRequest) {
  const user = sessions.get(req)
  if (!user) throw error('请先登录', 401)
  return user.owner
}
export async function authenticate(req: FastifyRequest) {
  const header = req.headers['x-sunward']
  if (!header) throw error('请从向晴页面打开', 403)
  if (['/api/login', '/api/register'].includes(req.url)) return
  if (
    [
      '/api/chat',
      '/api/recognize-job',
      '/api/resume-review',
      '/api/local-quota',
      '/api/public-chat',
      '/api/public-job',
      '/api/public-review',
      '/api/public-quota',
    ].includes(req.url) &&
    header === 'demo'
  )
    return
  const result =
    await db.execute(sql`SELECT u.owner, u.public_id AS id,u.username AS name,u.salt,u.ai_unlimited
    FROM sw_sessions s JOIN sw_users u USING(owner) WHERE s.digest=${sessionId(req)} AND s.expires>now()`)
  const user = result.rows[0] as User | undefined
  if (user) sessions.set(req, user)
  if (req.url === '/api/session') return
  if (!user || header !== user.id) throw error('登录已过期，请重新登录', 401)
}
const code = process.env.SUNWARD_OWNER_CODE || process.env.SUNWARD_PASSWORD
const unclaimed = sql`SELECT owner FROM sw_spaces WHERE owner='home' AND NOT EXISTS(SELECT 1 FROM sw_users WHERE owner='home')`
const attempts = new Map<string, number[]>()
let hashing = 0
async function derive(password: string, salt: string) {
  if (hashing >= 2) throw error('登录繁忙，请稍后重试', 429)
  hashing++
  try {
    return await new Promise<string>((resolve, reject) =>
      scrypt(password, salt, 64, { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 }, (err, buf) =>
        err ? reject(err) : resolve(buf.toString('hex')),
      ),
    )
  } finally {
    hashing--
  }
}
async function signIn(req: FastifyRequest, res: FastifyReply, register: boolean) {
  const body = req.body as { username?: unknown; password?: unknown; ownerCode?: unknown }
  const name = typeof body?.username === 'string' ? body.username.normalize('NFKC').trim().toLowerCase() : ''
  const password = body?.password
  if (!/^[\p{L}\p{N}_.-]{2,32}$/u.test(name))
    throw error('账号请使用 2 至 32 位汉字、字母、数字、点、下划线或短横线')
  if (typeof password !== 'string' || password.length < 8 || password.length > 128 || !password.trim())
    throw error('密码长度需为 8 至 128 位')
  const ip = address(req),
    now = Date.now()
  const bucket = ip + (register ? ':register' : ':login')
  for (const [key, times] of attempts) if (times.at(-1)! <= now - 60000) attempts.delete(key)
  const recent = (attempts.get(bucket) || []).filter((t) => t > now - 60000)
  if (recent.length >= (register ? 30 : 10)) throw error('尝试过于频繁，请一分钟后重试', 429)
  attempts.set(bucket, [...recent, now])
  const token = randomBytes(32).toString('hex')
  const bind = register && body.ownerCode !== undefined
  if (bind && (!code || typeof body.ownerCode !== 'string' || !equal(code, body.ownerCode)))
    throw error('原空间绑定码无效', 403)
  let userId: string
  let salt = '',
    digest = ''
  if (register) {
    userId = bind ? 'home' : randomUUID()
    salt = randomBytes(24).toString('hex')
    digest = await derive(password, salt)
  } else {
    const user = (await db.execute(sql`SELECT owner,salt,password_hash FROM sw_users WHERE username=${name}`))
      .rows[0]
    const candidate = await derive(password, String(user?.salt || 'unknown'))
    if (!user || !equal(candidate, String(user.password_hash))) throw error('账号或密码不正确', 401)
    userId = String(user.owner)
  }
  await db.transaction(async (tx) => {
    if (register) {
      if (bind) {
        if (!(await tx.execute(unclaimed)).rowCount) throw error('原空间已绑定，请直接登录', 409)
      } else {
        await tx.execute(
          sql`INSERT INTO sw_spaces(owner,prefs) VALUES(${userId},${JSON.stringify({ name, quote: true, custom: '' })}::jsonb)`,
        )
      }
      const inserted = await tx.execute(
        sql`INSERT INTO sw_users(owner,public_id,username,salt,password_hash) VALUES(${userId},${randomUUID()},${name},${salt},${digest}) ON CONFLICT DO NOTHING RETURNING owner`,
      )
      if (!inserted.rowCount) throw error('账号已存在或空间已绑定，请直接登录', 409)
    }
    await tx.execute(sql`DELETE FROM sw_sessions WHERE digest=${sessionId(req)}`)
    await tx.execute(sql`INSERT INTO sw_sessions(digest,owner) VALUES(${hash(token)},${userId})`)
  })
  if (!register)
    attempts.set(
      bucket,
      (attempts.get(bucket) || []).filter((time) => time !== now),
    )
  cookie(res, token)
  return { ok: true }
}
export function authRoutes(app: FastifyInstance) {
  app.get('/api/session', async (req) => {
    const u = sessions.get(req)
    // Per-account material to unlock this browser's encrypted preference. Never sent to a model.
    return {
      user: u
        ? {
            id: u.id,
            name: u.name,
            aiUnlimited: u.ai_unlimited,
            vault: hash('sunward-vault:' + u.owner + ':' + u.salt),
          }
        : null,
      legacyAvailable: !!code && !!(await db.execute(unclaimed)).rowCount,
      ...services,
    }
  })
  app.post('/api/register', (req, res) => signIn(req, res, true))
  app.post('/api/login', (req, res) => signIn(req, res, false))
  app.post('/api/logout', async (req, res) => {
    await db.execute(sql`DELETE FROM sw_sessions WHERE digest=${sessionId(req)}`)
    cookie(res)
    return { ok: true }
  })
}
