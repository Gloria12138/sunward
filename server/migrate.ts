import { randomUUID } from 'node:crypto'
import { db, pool, putGoal } from './db.ts'
import { sql } from 'drizzle-orm'
import { labels } from '../shared/domain.ts'
await db.execute(
  sql.raw(`
CREATE TABLE IF NOT EXISTS sw_spaces (owner text PRIMARY KEY, prefs jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS sw_records (
  owner text REFERENCES sw_spaces ON DELETE CASCADE,
  kind text NOT NULL,
  id text NOT NULL,
  data jsonb NOT NULL,
  created timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner,kind,id)
);
CREATE TABLE IF NOT EXISTS sw_goals (owner text REFERENCES sw_spaces, id text, data jsonb NOT NULL, created timestamptz DEFAULT clock_timestamp(), PRIMARY KEY(owner,id));
CREATE TABLE IF NOT EXISTS sw_plans (owner text REFERENCES sw_spaces, id text, data jsonb NOT NULL, next_run timestamptz, created timestamptz DEFAULT clock_timestamp(), PRIMARY KEY(owner,id));
CREATE INDEX IF NOT EXISTS sw_due ON sw_plans(next_run) WHERE next_run IS NOT NULL;
CREATE TABLE IF NOT EXISTS sw_tasks (owner text REFERENCES sw_spaces, id text, day date NOT NULL, routine_id text, occurrence date, data jsonb NOT NULL, created timestamptz DEFAULT clock_timestamp(), PRIMARY KEY(owner,id), UNIQUE(owner,routine_id,occurrence), FOREIGN KEY(owner,routine_id) REFERENCES sw_plans(owner,id));
CREATE INDEX IF NOT EXISTS sw_calendar ON sw_tasks(owner,day);
CREATE TABLE IF NOT EXISTS sw_commands(owner text REFERENCES sw_spaces, id text, fingerprint text NOT NULL, result jsonb NOT NULL, changes jsonb, created timestamptz DEFAULT now(), PRIMARY KEY(owner,id));
CREATE TABLE IF NOT EXISTS sw_users (
  owner text PRIMARY KEY REFERENCES sw_spaces, public_id text UNIQUE NOT NULL,
  username text UNIQUE NOT NULL, salt text NOT NULL, password_hash text NOT NULL
);
ALTER TABLE sw_users ADD COLUMN IF NOT EXISTS ai_unlimited boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS sw_sessions (
  digest text PRIMARY KEY, owner text NOT NULL REFERENCES sw_users ON DELETE CASCADE,
  expires timestamptz NOT NULL DEFAULT now()+interval '7 days'
);
CREATE INDEX IF NOT EXISTS sw_expiry ON sw_sessions(expires);
CREATE TABLE IF NOT EXISTS sw_ai_usage (
  day date, subject text, hits bigint[] NOT NULL, PRIMARY KEY(day,subject)
);
CREATE TABLE IF NOT EXISTS sw_ai_spend (
  month text PRIMARY KEY, micros bigint NOT NULL CHECK(micros >= 0)
);
DROP TABLE IF EXISTS sw_ai_settings, sw_drafts;
CREATE TABLE IF NOT EXISTS sw_runtime(id int PRIMARY KEY,heartbeat timestamptz);
INSERT INTO sw_runtime(id) VALUES(1) ON CONFLICT DO NOTHING;
`),
)
await db.transaction(async (tx) => {
  // The former shared example is retired. New examples exist only in the browser.
  for (const name of ['sw_commands', 'sw_tasks', 'sw_plans', 'sw_goals', 'sw_spaces'])
    await tx.execute(sql`DELETE FROM ${sql.identifier(name)} WHERE owner='demo'`)
})
// Active tasks and schedules must point to a goal in their own space.
// Keep old unassigned records intact by giving them a dedicated goal per type.
await db.transaction(async (tx) => {
  const recovered = new Map<string, string>()
  for (const table of ['sw_tasks', 'sw_plans']) {
    const relation = sql.identifier(table)
    const migrated = await tx.execute(
      sql`SELECT 1 FROM pg_attribute WHERE attrelid=${table}::regclass AND attname='goal_ref' AND NOT attisdropped`,
    )
    if (migrated.rowCount) continue
    const unlinked =
      await tx.execute(sql`SELECT DISTINCT r.owner,(r.data->>'category')::integer AS category FROM ${relation} r
        LEFT JOIN sw_goals g ON g.owner=r.owner AND g.id=r.data->>'goal'
        WHERE g.id IS NULL AND NOT (r.data->>'deleted')::boolean`)
    for (const { owner, category } of unlinked.rows as { owner: string; category: number }[]) {
      const key = owner + ':' + category
      const id = recovered.get(key) ?? randomUUID()
      if (!recovered.has(key))
        await putGoal(tx, owner, {
          id,
          category,
          archived: false,
          name: '其他' + labels[category] + '任务',
          metric: '',
        })
      recovered.set(key, id)
      await tx.execute(sql`UPDATE ${relation} r SET data=data || jsonb_build_object('goal',${id}::text,'version',(data->>'version')::integer+1)
       WHERE owner=${owner} AND (data->>'category')::integer=${category} AND NOT (data->>'deleted')::boolean
       AND NOT EXISTS (SELECT 1 FROM sw_goals g WHERE g.owner=r.owner AND g.id=r.data->>'goal')`)
    }
    await tx.execute(sql`ALTER TABLE ${relation} ADD COLUMN goal_ref text GENERATED ALWAYS AS
       (CASE WHEN (data->>'deleted')::boolean THEN NULL ELSE COALESCE(data->>'goal','') END) STORED,
       ADD FOREIGN KEY (owner,goal_ref) REFERENCES sw_goals(owner,id) DEFERRABLE INITIALLY DEFERRED`)
    await tx.execute(sql`CREATE INDEX ${sql.identifier(table + '_by_goal')} ON ${relation}(owner,goal_ref)`)
  }
})
await pool.end()
