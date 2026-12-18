// Only use Node built-ins here. A fresh checkout has no node_modules yet.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { resolve } from 'node:path'

function fail(message) {
  console.error(message)
  process.exit(1)
}

function available(port) {
  if (!/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535) fail('请检查端口，范围为 1 到 65535。')
  return new Promise((done) => {
    const server = createServer()
    server.once('error', (err) => {
      if (err.code !== 'EADDRINUSE') fail('无法监听本机端口 ' + port + '，请检查权限。')
      done(false)
    })
    server.listen(Number(port), '127.0.0.1', () => server.close(() => done(true)))
  })
}

async function alreadyRunning(home, url) {
  try {
    const pid = Number(readFileSync(resolve(home, 'app.pid'), 'utf8'))
    if (!Number.isSafeInteger(pid) || pid <= 1) return false
    process.kill(pid, 0)
    const response = await fetch(url + '/api/health', {
      signal: AbortSignal.timeout(2000),
      redirect: 'error',
    })
    const health = await response.json()
    return response.ok && health.api === true && health.worker === true
  } catch {
    return false
  }
}

function build() {
  const manager = JSON.parse(readFileSync('package.json', 'utf8')).packageManager
  const version = spawnSync('pnpm', ['--version'], { encoding: 'utf8' }).stdout?.trim()
  const useNpm = 'pnpm@' + version !== manager
  if (useNpm) console.log('将通过 npm 临时使用 ' + manager + '。')
  for (const args of [['install', '--frozen-lockfile'], ['build']]) {
    const result = spawnSync(
      useNpm ? 'npm' : 'pnpm',
      useNpm ? ['exec', '--yes', '--package=' + manager, '--', 'pnpm', ...args] : args,
      { stdio: 'inherit' },
    )
    if (result.error?.code === 'ENOENT')
      fail('找不到 npm 或 pnpm。请安装带 npm 的 Node.js 24 或 ' + manager + '。')
    if (result.status !== 0) fail('pnpm ' + args[0] + ' 未完成，请检查上面的输出。')
  }
}

export async function prepareLocal() {
  if (existsSync('.env.local')) process.loadEnvFile('.env.local')
  const env = process.env
  env.BIND = '127.0.0.1'
  const home = resolve(env.SUNWARD_HOME || '.local')
  const port = env.PORT || '4317'
  const url = 'http://127.0.0.1:' + port
  if (!(await available(port))) {
    if (await alreadyRunning(home, url)) {
      console.log('向晴已在 ' + url + ' 运行，API 和定时任务正常。需要更新时请先停止旧服务。')
      process.exit(0)
    }
    fail('端口 ' + port + ' 已被占用，请先停止占用它的服务，或在 .env.local 中修改 PORT。')
  }
  if (!env.DATABASE_URL) {
    if (process.getuid?.() === 0)
      fail('内置 PostgreSQL 需要普通用户运行。请勿使用 sudo，或指定外部 DATABASE_URL。')
    if (existsSync('.env') && /^DATABASE_URL=.+/m.test(readFileSync('.env', 'utf8')))
      fail('检测到旧版 .env 中的 DATABASE_URL，请将该配置移到 .env.local，再启动本机模式。')
    const pgPort = env.PG_LOCAL_PORT || '55437'
    if (port === pgPort) fail('PORT 和 PG_LOCAL_PORT 必须使用不同端口。')
    if (!(await available(pgPort)))
      fail('数据库端口 ' + pgPort + ' 正在使用，请检查后台服务或修改 PG_LOCAL_PORT。')
  }
  if (!process.argv.includes('--skip-build')) build()
  if (!existsSync('dist/index.html') || !existsSync('node_modules/pg') || !existsSync('node_modules/tsx'))
    fail('本机依赖或前端未构建，请先运行 bash deploy-local.sh。')
  console.log('正在启动向晴和定时任务，按 Ctrl+C 停止本次运行。')
}
