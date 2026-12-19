import { db, tick } from './db.ts'
import { sql } from 'drizzle-orm'
let count = 0
async function run() {
  try {
    const n = await tick()
    if (n) console.info('定时计划已生成', n, '件任务')
    if (count++ % 360 === 0) {
      await db.execute(
        sql`DELETE FROM sw_ai_usage WHERE day < (now() AT TIME ZONE 'Asia/Shanghai')::date - 1`,
      )
      await db.execute(sql`DELETE FROM sw_sessions WHERE expires<now()`)
      await db.execute(sql`DELETE FROM sw_commands WHERE created<now()-interval '7 days'`)
    }
  } catch (e) {
    console.error('调度暂时失败，将重试', (e as Error).name)
  }
  setTimeout(run, 10000)
}
run()
