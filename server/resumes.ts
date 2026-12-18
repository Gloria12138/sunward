import type { FastifyInstance } from 'fastify'
import { sql } from 'drizzle-orm'
import { db, lock, error } from './db.ts'
import { findRecord } from './life.ts'
import { checkResume, resumeDelete, resumeSchema, type Resume, type SavedResume } from '../shared/resume.ts'
import { owner } from './auth.ts'

// The main board polls /state every 15s. Only fetch full resumes on demand.
export function resumeRoutes(app: FastifyInstance) {
  app.get('/api/resumes', async (req) => {
    const rows = await db.execute(
      sql`SELECT data FROM sw_records WHERE owner=${owner(req)} AND kind='resume' ORDER BY data->>'updated' DESC,id`,
    )
    return rows.rows.map((r) => r.data)
  })
  app.post<{ Body: Resume }>('/api/resumes', { schema: { body: resumeSchema } }, async (req) => {
    const user = owner(req),
      v = req.body
    const issue = checkResume(v)
    if (issue) throw error(issue)
    return db.transaction(async (tx) => {
      await lock(tx, user)
      const old = await findRecord<SavedResume>(tx, user, 'resume', v.id)
      if ((old?.version ?? 0) !== v.version) throw error('版本已更新或删除，请另存副本以保留修改。', 409)
      if (v.jobId && v.jobId !== old?.jobId && !(await findRecord(tx, user, 'job', v.jobId)))
        throw error('关联岗位已移除，请重新选择。', 409)
      const data: SavedResume = { ...v, version: v.version + 1, updated: new Date().toISOString() }
      await tx.execute(
        sql`INSERT INTO sw_records(owner,kind,id,data) VALUES(${user},'resume',${v.id},${JSON.stringify(data)}::jsonb) ON CONFLICT(owner,kind,id) DO UPDATE SET data=excluded.data`,
      )
      return data
    })
  })
  app.post<{ Body: Pick<Resume, 'id' | 'version'> }>(
    '/api/resumes/delete',
    { schema: { body: resumeDelete } },
    async (req) => {
      const user = owner(req),
        v = req.body
      return db.transaction(async (tx) => {
        await lock(tx, user)
        const result = await tx.execute(
          sql`DELETE FROM sw_records WHERE owner=${user} AND kind='resume' AND id=${v.id} AND (data->>'version')::int=${v.version}`,
        )
        if (!result.rowCount) throw error('记录发生变化，请刷新后重试。', 409)
        return { ok: true }
      })
    },
  )
}
