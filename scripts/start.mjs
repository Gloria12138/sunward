import { existsSync as has, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { randomBytes } from 'node:crypto'
import { spawn, execFileSync } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
process.chdir(fileURLToPath(new URL('..', import.meta.url)))
if (has('.env')) process.loadEnvFile('.env')
process.umask(0o077)
const env = process.env,
  home = resolve(env.SUNWARD_HOME || '.local')
mkdirSync(home, { recursive: true, mode: 0o700 })
const secret = (file) => {
  if (!has(file)) writeFileSync(file, randomBytes(32).toString('hex'), { mode: 0o600 })
  return readFileSync(file, 'utf8').trim()
}
const children = new Set()
let closing = false
function child(path, args, kind, critical = true, extra = {}) {
  const proc = spawn(path, args, { env: { ...env, ...extra }, stdio: ['ignore', 'inherit', 'inherit'] })
  children.add(proc)
  proc.on('error', (e) => console.error(kind, e.message))
  proc.on('exit', (code, signal) => {
    children.delete(proc)
    if (!closing && critical) {
      console.error(kind, 'exited', code, signal)
      stop(1)
    }
  })
  return proc
}
let db
async function stop(exit = 0) {
  if (closing) return
  closing = true
  for (const c of children) if (c !== db) c.kill('SIGTERM')
  await delay(450)
  if (db && children.has(db)) db.kill('SIGINT')
  for (let i = 0; i < 50 && children.size; i++) await delay(100)
  process.exit(exit)
}
process.on('SIGTERM', () => stop())
process.on('SIGINT', () => stop())
process.on('uncaughtException', (err) => {
  console.error(err.message)
  stop(1)
})
async function start() {
  if (!env.DATABASE_URL) {
    const pgBin = await import('@embedded-postgres/darwin-arm64').catch(() => null)
    if (!pgBin) throw Error('请配置 DATABASE_URL，或用 Docker Compose 启动。')
    const data = home + '/postgres',
      file = home + '/pgpass',
      pw = secret(file),
      port = env.PG_LOCAL_PORT || '55437'
    if (!has(data + '/PG_VERSION')) {
      execFileSync(
        pgBin.initdb,
        [
          '-D',
          data,
          '--auth=scram-sha-256',
          '--pwfile=' + file,
          '-U',
          'sunward',
          '--encoding=UTF8',
          '--locale=C',
        ],
        { stdio: 'inherit' },
      )
    }
    db = child(
      pgBin.postgres,
      [
        '-D',
        data,
        '-h',
        '127.0.0.1',
        '-p',
        port,
        '-c',
        'unix_socket_directories=',
        '-c',
        'shared_buffers=32MB',
        '-c',
        'max_connections=30',
      ],
      'postgres',
    )
    env.DATABASE_URL = 'postgresql://sunward:' + pw + '@127.0.0.1:' + port + '/postgres'
  }
  let ready = false
  for (let i = 0; i < 100 && !ready; i++) {
    const c = new pg.Client({ connectionString: env.DATABASE_URL, connectionTimeoutMillis: 1000 })
    try {
      await c.connect()
      ready = true
    } catch {
      await delay(200)
    } finally {
      await c.end()
    }
  }
  if (!ready) throw Error('数据库未就绪，请检查端口和连接配置')
  writeFileSync(home + '/app.pid', String(process.pid))
  if (env.DB_ONLY) {
    console.log('数据库测试运行中')
    return
  }
  const node = process.execPath
  execFileSync(node, ['--import', 'tsx', 'server/migrate.ts'], { stdio: 'inherit' })
  child(node, ['--import', 'tsx', 'server/worker.ts'], 'worker')
  if (!env.SUNWARD_PASSWORD && !env.SUNWARD_OWNER_CODE && !env.PUBLIC_HOST && env.BIND !== '0.0.0.0')
    env.SUNWARD_OWNER_CODE = secret(home + '/owner-code')
  const models = resolve(env.SUNWARD_LLAMA_DIR || home)
  const llama = models + '/llama/llama-server'
  const gguf = models + '/models/qwen2.5-1.5b-instruct-q4_k_m.gguf'
  if (!env.LOCAL_MODEL_URL && has(llama) && has(gguf)) {
    const port = env.SUNWARD_LLAMA_PORT || '18481'
    const token = randomBytes(32).toString('hex')
    env.LOCAL_MODEL_URL = 'http://127.0.0.1:' + port + '/v1'
    env.LOCAL_MODEL_NAME = 'Qwen2.5-1.5B'
    child(
      llama,
      [
        '-m',
        gguf,
        '--host',
        '127.0.0.1',
        '--port',
        port,
        '--alias',
        env.LOCAL_MODEL_NAME,
        '-np',
        '1',
        '-c',
        '4096',
        '-t',
        '3',
        '--sleep-idle-seconds',
        '300',
        '--cache-ram',
        '0',
        '--log-disable',
        '--no-webui',
      ],
      'local model',
      false,
      { LLAMA_API_KEY: token },
    )
    env.SUNWARD_RUNTIME_TOKEN = token
  }
  child(node, ['--import', 'tsx', 'server/api.ts'], 'api')
}
start().catch((e) => {
  console.error(e.message)
  stop(1)
})
