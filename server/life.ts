import { jobIssue, normalizeJob } from '../shared/jobs.ts'
import { timerChange } from '../shared/timer.ts'
import { sql } from 'drizzle-orm'
import { date, today, type Payload, type Task } from '../shared/domain.ts'
import {
  type Mood,
  type Job,
  type Win,
  type Letter,
  type Timer,
  type Extras,
  type Session,
} from '../shared/life.ts'
import { error, putTask, type Tx } from './db.ts'

// Writes run inside the same per-space lock and idempotency transaction as task commands.
type Kind = 'resume' | 'mood' | 'job' | 'win' | 'letter' | 'timer' | 'session'
export async function findRecord<T>(tx: Tx, owner: string, kind: Kind, id: string) {
  return (
    await tx.execute(sql`SELECT data FROM sw_records WHERE owner=${owner} AND kind=${kind} AND id=${id}`)
  ).rows[0]?.data as T | undefined
}
async function put(tx: Tx, owner: string, kind: Kind, id: string, data: unknown) {
  await tx.execute(sql`INSERT INTO sw_records(owner,kind,id,data) VALUES(${owner},${kind},${id},${JSON.stringify(data)}::jsonb)
 ON CONFLICT(owner,kind,id) DO UPDATE SET data=excluded.data`)
}
async function remove(tx: Tx, owner: string, kind: Kind, id: string) {
  await tx.execute(sql`DELETE FROM sw_records WHERE owner=${owner} AND kind=${kind} AND id=${id}`)
}
export async function readExtras(tx: Tx, owner: string, day: string): Promise<Extras> {
  // Sealed text never reaches the client, including its JSON export.
  const rows = (
    await tx.execute(sql`SELECT kind,
 CASE WHEN kind='letter' AND data->>'day' > ${day} THEN data-'body' ELSE data END AS data
 FROM sw_records WHERE owner=${owner} AND kind<>'resume' ORDER BY created DESC,id`)
  ).rows
  const get = <T>(k: Kind) => rows.filter((x) => x.kind === k).map((x) => x.data as T)
  return {
    moods: get<Mood>('mood'),
    jobs: get<Job>('job'),
    wins: get<Win>('win'),
    letters: get<Letter>('letter'),
    sessions: get<Session>('session'),
    timer: get<Timer>('timer')[0] ?? null,
    serverTime: Date.now(),
  }
}
const conflict = () => error('这条记录已在别处更新，请重新打开。', 409)
function checkDates(...days: string[]) {
  if (days.some((d) => d && !date(d).isValid)) throw error('请检查日期是否有效')
}
export async function saveMood(tx: Tx, owner: string, m: Payload<'mood'>) {
  checkDates(m.day)
  if (m.day > today()) throw error('还不能记录未来的心情')
  const old = await findRecord<Mood>(tx, owner, 'mood', m.day)
  if ((old?.version ?? 0) !== m.version) throw conflict()
  if (m.feeling === null) return remove(tx, owner, 'mood', m.day)
  await put(tx, owner, 'mood', m.day, { ...m, note: m.note.trim(), version: m.version + 1 })
}
export async function saveJob(tx: Tx, owner: string, j: Payload<'job'>) {
  const old = await findRecord<Job>(tx, owner, 'job', j.id)
  if ((old?.version ?? 0) !== j.version) throw conflict()
  if (old?.interviews?.length && !j.interviews) throw conflict()
  const problem = jobIssue(j, today())
  if (problem) throw error(problem)
  const history = old?.history ?? []
  if (!old || old.stage !== j.stage) history.push({ stage: j.stage, day: today() })
  await put(tx, owner, 'job', j.id, {
    ...normalizeJob(j, today()),
    version: j.version + 1,
    history,
  })
}
export async function saveWin(tx: Tx, owner: string, w: Payload<'win'>) {
  const old = await findRecord<Win>(tx, owner, 'win', w.id)
  if ((old?.version ?? 0) !== w.version) throw conflict()
  checkDates(w.day)
  if (w.day > today()) throw error('成就日期不能晚于今天')
  await put(tx, owner, 'win', w.id, { ...w, title: w.title.trim(), version: w.version + 1 })
}
export async function sendLetter(tx: Tx, owner: string, l: Payload<'letter'>) {
  checkDates(l.day)
  const d = today()
  if (l.day <= d) throw error('请选择明天或更晚的开信日期')
  if (await findRecord(tx, owner, 'letter', l.id)) throw conflict()
  await put(tx, owner, 'letter', l.id, { ...l, title: l.title.trim(), sent: d, version: 1 })
}
export async function removeRecord(tx: Tx, owner: string, v: Payload<'removeRecord'>) {
  const old = await findRecord<Win | Job | Letter>(tx, owner, v.kind, v.id)
  if (!old || old.version !== v.version) throw conflict()
  if (v.kind === 'job')
    await tx.execute(
      sql`UPDATE sw_tasks SET data=(data-'jobId')||jsonb_build_object('version',(data->>'version')::integer+1) WHERE owner=${owner} AND data->>'jobId'=${v.id}`,
    )
  await remove(tx, owner, v.kind, v.id)
}
export const getTimer = (tx: Tx, owner: string) => findRecord<Timer>(tx, owner, 'timer', 'active')
export async function updateTimer(tx: Tx, owner: string, v: Payload<'timer'>, tasks: Task[]) {
  const active = await getTimer(tx, owner)
  const prev =
    v.action !== 'finish'
      ? 0
      : Number(
          (
            await tx.execute(
              sql`SELECT coalesce(sum((data->>'seconds')::integer),0) AS n FROM sw_records WHERE owner=${owner} AND kind='session' AND data->>'task'=${v.task}`,
            )
          ).rows[0].n,
        )
  const result = timerChange(active, v, tasks, prev)
  if (result.timer) await put(tx, owner, 'timer', 'active', result.timer)
  else await remove(tx, owner, 'timer', 'active')
  if (result.session) await put(tx, owner, 'session', result.session.id, result.session)
  if (result.task) await putTask(tx, owner, result.task)
}
