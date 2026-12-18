import pg from 'pg'
import { drizzle } from 'drizzle-orm/node-postgres'
import { sql } from 'drizzle-orm'
import { DateTime } from 'luxon'
import {
  validateDraft,
  offset,
  preview,
  occurs,
  instance,
  zone,
  type Plan,
  type Goal,
  type Task,
  type Prefs,
  type Draft,
} from '../shared/domain.ts'
if (!process.env.DATABASE_URL) throw new Error('缺少 DATABASE_URL，请使用启动脚本')
export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 6 })
export const db = drizzle(pool)
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
export const error = (message: string, statusCode = 400) => Object.assign(new Error(message), { statusCode })
export const validate = (d: Draft) => {
  const msg = validateDraft(d)
  if (msg) throw error(msg)
}
export async function readSpace(tx: Tx, owner: string) {
  const get = async <T>(name: string) =>
    (
      await tx.execute(
        sql`SELECT data FROM ${sql.identifier('sw_' + name)} WHERE owner=${owner} ORDER BY created,id`,
      )
    ).rows.map((row) => row.data as T)
  const prefs = (await tx.execute(sql`SELECT prefs FROM sw_spaces WHERE owner=${owner}`)).rows[0]
    ?.prefs as Prefs
  return {
    goals: (await get<Goal>('goals')).sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity)),
    tasks: await get<Task>('tasks'),
    plans: await get<Plan>('plans'),
    prefs,
  }
}
export const lock = async (tx: Tx, owner: string) => {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${'sunward:' + owner}))`)
}
export async function putGoal(tx: Tx, owner: string, g: Goal) {
  await tx.execute(
    sql`INSERT INTO sw_goals(owner,id,data) VALUES(${owner},${g.id},${JSON.stringify(g)}::jsonb) ON CONFLICT(owner,id) DO UPDATE SET data=excluded.data`,
  )
}
export async function putTask(tx: Tx, owner: string, t: Task, insertOnly = false) {
  const onConflict = insertOnly
    ? sql`ON CONFLICT DO NOTHING`
    : sql`ON CONFLICT(owner,id) DO UPDATE SET data=excluded.data,day=excluded.day`
  const result = await tx.execute(
    sql`INSERT INTO sw_tasks(owner,id,day,routine_id,occurrence,data) VALUES(${owner},${t.id},${t.day},${t.routine || null},${t.occurrence || null},${JSON.stringify(t)}::jsonb) ${onConflict} RETURNING id`,
  )
  return !!result.rowCount
}
export function nextAt(p: Plan, at: DateTime) {
  if (p.paused || p.deleted) return null
  const d = at.setZone(zone).toISODate()!
  const from = at.setZone(zone).toFormat('HH:mm') >= p.generate ? offset(d, 1) : d
  const [key] = preview(p, from, 1)
  return key
    ? DateTime.fromISO(key + 'T' + p.generate, { zone })
        .toUTC()
        .toISO()
    : null
}
export async function putPlan(tx: Tx, owner: string, p: Plan, at: DateTime = DateTime.now()) {
  const next = nextAt(p, at)
  await tx.execute(
    sql`INSERT INTO sw_plans(owner,id,data,next_run) VALUES(${owner},${p.id},${JSON.stringify(p)}::jsonb,${next}) ON CONFLICT(owner,id) DO UPDATE SET data=excluded.data,next_run=excluded.next_run`,
  )
  const now = at.setZone(zone),
    d = now.toISODate()!
  if (!p.paused && !p.deleted && occurs(p, d) && now.toFormat('HH:mm') >= p.generate) {
    const t = instance(p, d)
    t.version = 1
    if (await putTask(tx, owner, t, true)) return t
  }
}
// Only materialize today's occurrence after an outage. Never synthesize missed days.
export async function tick(at: DateTime = DateTime.now(), owner?: string) {
  return db.transaction(async (tx) => {
    const scope = owner ? sql`AND owner=${owner}` : sql.empty()
    const plans = await tx.execute(
      sql`SELECT owner,data FROM sw_plans WHERE next_run<=${at.toUTC().toISO()} ${scope} ORDER BY next_run LIMIT 128 FOR UPDATE SKIP LOCKED`,
    )
    let added = 0
    for (const r of plans.rows) if (await putPlan(tx, r.owner as string, r.data as Plan, at)) added++
    if (!owner) await tx.execute(sql`UPDATE sw_runtime SET heartbeat=now() WHERE id=1`)
    return added
  })
}
