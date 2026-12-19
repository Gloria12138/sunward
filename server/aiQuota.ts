import { createHash } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { db, error, lock } from './db.ts'
import { DateTime } from 'luxon'
import { publicLimits, today, zone } from '../shared/domain.ts'

// Only an authenticated server session can supply this marker. Never parse it from JSON.
export const unlimitedAI = Symbol('unlimitedAI')
export type AIIdentity = string | typeof unlimitedAI
export const unlimitedQuota = { unlimited: true, daily: null, rpm: null, dayLeft: null, minuteLeft: null }

export async function quota(identity: AIIdentity, charge = false, now = Date.now()) {
  if (identity === unlimitedAI) return unlimitedQuota
  const day = today()
  const subject = createHash('sha256')
    .update(day + ':' + identity)
    .digest('hex')
  const daily = identity.startsWith('guest:') ? publicLimits.guest : publicLimits.daily
  const rpm = publicLimits.rpm
  return db.transaction(async (tx) => {
    // Lock only the counter, never wait for an upstream reply inside this transaction.
    await lock(tx, 'ai:' + subject)
    const { rows } = await tx.execute(
      sql`SELECT hits FROM sw_ai_usage WHERE day=${day} AND subject=${subject}`,
    )
    const hits = (rows[0]?.hits ?? []) as string[]
    const recent = hits.filter((t) => Number(t) > now - 60000).length
    if (charge) {
      if (hits.length >= daily || recent >= rpm) throw error('已超出限制', 429)
      await tx.execute(sql`INSERT INTO sw_ai_usage(day,subject,hits) VALUES(${day},${subject},ARRAY[${now}::bigint])
        ON CONFLICT(day,subject) DO UPDATE SET hits = sw_ai_usage.hits || excluded.hits`)
    }
    return {
      daily,
      rpm,
      dayLeft: daily - hits.length - Number(charge),
      minuteLeft: rpm - recent - Number(charge),
    }
  })
}

export type PaidVendor = 'deepseek' | 'bailian'

// Uncached prices in millionths of a yuan. Treat weekday holidays as weekdays
// to avoid underestimating cost without relying on an external holiday calendar.
export function costMicros(input: number, output: number, vendor: PaidVendor = 'bailian', at = Date.now()) {
  if (vendor === 'deepseek') {
    const { weekday, hour } = DateTime.fromMillis(at, { zone })
    const peak = weekday <= 5 && ((hour >= 9 && hour < 12) || (hour >= 14 && hour < 18))
    return (input + 4 * output) * (peak ? 2 : 1)
  }
  const tier = input <= 32768 ? 1 : input <= 262144 ? 3 : 6
  return Math.ceil(((input + 4 * output) * tier) / 5)
}
const reservation = { deepseek: 250000, bailian: 50000 }
function budget() {
  const limit = Math.floor(Number(process.env.SUNWARD_AI_BUDGET ?? 30) * 1e6)
  return Number.isSafeInteger(limit) && limit > 0 ? limit : 0
}
export function enabled(vendor: PaidVendor) {
  return budget() >= reservation[vendor]
}
export async function reserveBackup(vendor: PaidVendor) {
  const month = today().slice(0, 7)
  const started = Date.now()
  const limit = budget()
  const reserve = reservation[vendor]
  if (limit < reserve) throw error('已超出限制', 429)
  const { rows } = await db.execute(sql`INSERT INTO sw_ai_spend(month,micros) VALUES(${month},${reserve})
    ON CONFLICT(month) DO UPDATE SET micros=sw_ai_spend.micros + excluded.micros
    WHERE sw_ai_spend.micros + excluded.micros <= ${limit} RETURNING micros`)
  if (!rows.length) throw error('已超出限制', 429)
  const warning = limit * 0.8
  if (Number(rows[0].micros) >= warning && Number(rows[0].micros) - reserve < warning)
    console.warn('向晴付费备用模型月度估算接近预算，请核对控制台账单', month)
  // Missing usage (e.g. a network timeout) keeps the reservation for this month.
  let settled = false
  return async (usage?: { prompt_tokens: number; completion_tokens: number } | null) => {
    if (settled) return
    settled = true
    // Null is explicit rejection before inference. Missing usage is ambiguous.
    if (usage === null) {
      await db.execute(sql`UPDATE sw_ai_spend SET micros=micros-${reserve} WHERE month=${month}`)
      return
    }
    const input = usage?.prompt_tokens,
      output = usage?.completion_tokens
    if (
      typeof input !== 'number' ||
      typeof output !== 'number' ||
      !Number.isSafeInteger(input) ||
      !Number.isSafeInteger(output) ||
      input < 1 ||
      output < 0
    )
      return
    await db.execute(
      sql`UPDATE sw_ai_spend SET micros=micros-${reserve}+${costMicros(input, output, vendor, started)} WHERE month=${month}`,
    )
  }
}
