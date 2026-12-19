import { randomUUID, createHash } from 'node:crypto'
import {
  saveMood,
  saveJob,
  saveWin,
  sendLetter,
  removeRecord,
  updateTimer,
  getTimer,
  findRecord,
} from './life.ts'
import { sql } from 'drizzle-orm'
import { db, readSpace, lock, putGoal, putTask, putPlan, error, validate } from './db.ts'
import {
  type Payload,
  type Goal,
  type Task,
  type Plan,
  type Prefs,
  instance,
  occurs,
  today,
  sameSchedule,
  goalHasLinks,
  goalBatchIssue,
  goalWin,
  newTask,
  empty,
  date,
} from '../shared/domain.ts'
type Change = {
  kind: 'task' | 'plan' | 'goal' | 'prefs' | 'win'
  id: string
  old?: Task | Plan | Goal | Prefs
  after: unknown
  created?: string
  removeOnUndo?: boolean
}
type Command = Exclude<keyof typeof import('../shared/domain.ts').payloads, 'chat'>
const stamp = (v: unknown) => JSON.stringify(v)
export async function command<K extends Command>(owner: string, id: string, kind: K, value: Payload<K>) {
  const fingerprint = createHash('sha256')
    .update(kind + stamp(value))
    .digest('hex')
  return db.transaction(async (tx) => {
    await lock(tx, owner)
    const past = (
      await tx.execute(sql`SELECT fingerprint,result FROM sw_commands WHERE owner=${owner} AND id=${id}`)
    ).rows[0]
    if (past) {
      if (past.fingerprint !== fingerprint) throw error('该操作已经提交，请刷新', 409)
      return past.result
    }
    // Finish any in-flight recurring instance before capturing links for deletion.
    if (kind === 'deleteGoal' || kind === 'completeGoal')
      await tx.execute(
        sql`SELECT id FROM sw_plans WHERE owner=${owner} AND data->>'goal'=${(value as Payload<'deleteGoal'>).id} FOR UPDATE`,
      )
    const s = await readSpace(tx, owner),
      changes: Change[] = []
    const goal = (g: string, c: number, retained?: string) => {
      const target = s.goals.find((i) => i.id === g && i.category === c)
      if (!target || (target.archived && retained !== g)) throw error('请选择与任务类型对应的有效目标')
    }
    const change = (kind: Change['kind'], id: string, old: Change['old'], after: unknown) =>
      changes.push({ kind, id, old, after })
    const saveTask = async (t: Task, old?: Task) => {
      validate(t)
      goal(t.goal, t.category, old?.goal)
      if (t.follow && !date(t.follow).isValid) throw error('跟进日期无效')
      if (t.total && t.total < t.count) throw error('完成项数不能大于总项数')
      if (t.link && !/^https?:\/\/[^\s]+$/i.test(t.link))
        throw error('请填写以 https:// 或 http:// 开头的链接')
      t.version = (old?.version || 0) + 1
      t.doneAt = t.status === 2 ? old?.doneAt || new Date().toISOString() : ''
      t.days = []
      if (t.reported && t.category === 2 && (!t.first.trim() || !t.second.trim()))
        throw error('交付前请补充学习收获和验证结果，也可以只存草稿')
      if (!old && t.routine)
        await tx.execute(sql`SELECT id FROM sw_plans WHERE owner=${owner} AND id=${t.routine} FOR UPDATE`)
      const ok = await putTask(tx, owner, t, !old)
      if (!ok) throw error('记录已在另一处更新，请刷新', 409)
      change('task', t.id, old, t.version)
    }
    const savePlan = async (p: Plan, old?: Plan) => {
      validate(p)
      goal(p.goal, p.category, p.paused || p.deleted ? old?.goal : undefined)
      if (!p.days.length) throw error('请至少选择一个重复日期')
      p.version = (old?.version || 0) + 1
      const t = await putPlan(tx, owner, p)
      change('plan', p.id, old, p.version)
      if (t) change('task', t.id, undefined, t.version)
    }
    const createItems = async (input: Payload<'create'>) => {
      for (const [idx, item] of input.items.entries()) {
        validate(item)
        if (!input.allowSimilar) {
          const old = item.days.length
            ? s.plans.filter((p) => !p.paused && !p.deleted)
            : s.tasks.filter((t) => !t.deleted && !t.skipped)
          if ([...old, ...input.items.slice(0, idx)].some((x) => sameSchedule(x, item)))
            throw error('已有相似安排「' + item.name + '」，仍要创建吗？', 409)
        }
        const key = randomUUID()
        if (item.days.length) await savePlan({ ...item, id: key, paused: false, deleted: false, version: 0 })
        else
          await saveTask({
            ...newTask(item, key, Date.now() + idx),
            jobId: input.jobId,
            status: input.status || 0,
          })
      }
    }
    switch (kind) {
      case 'mood':
        await saveMood(tx, owner, value as Payload<'mood'>)
        break
      case 'job':
        await saveJob(tx, owner, value as Payload<'job'>)
        break
      case 'win':
        await saveWin(tx, owner, value as Payload<'win'>)
        break
      case 'letter':
        await sendLetter(tx, owner, value as Payload<'letter'>)
        break
      case 'removeRecord':
        await removeRecord(tx, owner, value as Payload<'removeRecord'>)
        break
      case 'timer':
        await updateTimer(tx, owner, value as Payload<'timer'>, s.tasks)
        break
      case 'orderGoals': {
        const { ids, previous } = value as Payload<'orderGoals'>
        const goals = new Map(s.goals.filter((g) => !g.archived).map((g) => [g.id, g]))
        if (
          stamp(previous) !== stamp([...goals.keys()]) ||
          ids.length !== goals.size ||
          new Set(ids).size !== ids.length ||
          ids.some((id) => !goals.has(id))
        )
          throw error('目标列表有变化，已重新加载，请再拖动一次', 409)
        for (const [position, id] of ids.entries()) {
          const old = goals.get(id)!
          if (old.position === position) continue
          const updated = { ...old, position }
          await putGoal(tx, owner, updated)
          change('goal', id, old, updated)
        }
        break
      }
      case 'deleteGoal': {
        const { id, transferTo, newGoalName } = value as Payload<'deleteGoal'>
        const old = s.goals.find((g) => g.id === id)
        if (!old) throw error('目标已删除', 409)
        if (goalHasLinks(s, id)) {
          let target = transferTo
          if (newGoalName?.trim() && !target) {
            const replacement: Goal = {
              id: randomUUID(),
              name: newGoalName.trim(),
              category: old.category,
              archived: false,
              metric: '',
            }
            await putGoal(tx, owner, replacement)
            change('goal', replacement.id, undefined, replacement)
            target = replacement.id
          } else if (
            !target ||
            target === id ||
            !s.goals.some((g) => g.id === target && !g.archived && g.category === old.category)
          ) {
            throw error('请先选择同类型的接收目标，已有的任务和日常计划都需要归属目标')
          }
          // Change the goal only, without regenerating plans or rescheduling their next run.
          for (const kind of ['plan', 'task'] as const) {
            const items = kind === 'plan' ? s.plans : s.tasks
            const related = items.filter((item) => item.goal === id && !item.deleted)
            if (!related.length) continue
            await tx.execute(sql`UPDATE ${sql.identifier('sw_' + kind + 's')}
              SET data=data || jsonb_build_object('goal',${target}::text,'version',(data->>'version')::integer+1)
              WHERE owner=${owner} AND goal_ref=${id}`)
            for (const item of related) change(kind, item.id, item, item.version + 1)
          }
        }
        const row = await tx.execute(
          sql`DELETE FROM sw_goals WHERE owner=${owner} AND id=${id} RETURNING created::text`,
        )
        changes.push({ kind: 'goal', id, old, after: null, created: row.rows[0].created as string })
        break
      }
      case 'completeGoal': {
        const { id, note } = value as Payload<'completeGoal'>
        const old = s.goals.find((g) => g.id === id)
        if (!old || old.archived) throw error('目标已删除或归档，请刷新后查看', 409)
        const active = await getTimer(tx, owner)
        if (active && s.tasks.some((t) => t.id === active.task && t.goal === id))
          throw error('请先结束本目标正在进行的专注。')
        const day = today()
        let winId = old.winId
        if (!winId || !(await findRecord(tx, owner, 'win', winId))) {
          const win = goalWin(old, s.tasks, note, day)
          await saveWin(tx, owner, win)
          winId = win.id
          change('win', winId, undefined, 1)
        }
        const updated = { ...old, archived: true, completedOn: day, winId }
        await putGoal(tx, owner, updated)
        change('goal', id, old, updated)
        for (const p of s.plans.filter((p) => p.goal === id && !p.paused && !p.deleted))
          await savePlan({ ...p, paused: true }, p)
        break
      }
      case 'startGoal': {
        const { goal: input, steps } = value as Payload<'startGoal'>
        const issue = goalBatchIssue([input], s.goals)
        if (issue) throw error(issue, 409)
        const g: Goal = {
          id: randomUUID(),
          category: input.category,
          name: input.name.trim(),
          metric: input.metric.trim(),
          archived: false,
        }
        await putGoal(tx, owner, g)
        changes.push({ kind: 'goal', id: g.id, after: g, removeOnUndo: true })
        s.goals.push(g)
        for (const [i, step] of steps.entries()) {
          const item = {
            ...empty(step.day, g.category, g.id),
            name: step.name.trim(),
            minutes: step.minutes,
            next: step.next,
          }
          if (
            [
              ...s.tasks.filter((t) => !t.deleted && !t.skipped),
              ...steps.slice(0, i).map((t) => ({ ...empty(), ...t })),
            ].some((t) => sameSchedule(t, item))
          )
            throw error('已有相似安排「' + item.name + '」，请修改名称或日期', 409)
          await saveTask(newTask(item, randomUUID(), Date.now() + i))
        }
        break
      }
      case 'createGoals': {
        const { items, allowSimilar } = value as Payload<'createGoals'>
        const issue = goalBatchIssue(items, s.goals)
        if (issue) throw error(issue, 409)
        const drafts: Payload<'create'>['items'] = []
        for (const { name, metric, category, steps } of items) {
          const g: Goal = {
            id: randomUUID(),
            name: name.trim(),
            category,
            metric: metric.trim(),
            archived: false,
          }
          await putGoal(tx, owner, g)
          s.goals.push(g)
          changes.push({ kind: 'goal', id: g.id, after: g, removeOnUndo: true })
          for (const step of steps ?? []) drafts.push({ ...step, category, goal: g.id })
        }
        await createItems({ items: drafts, allowSimilar })
        break
      }
      case 'goal': {
        const g = value as Goal,
          old = s.goals.find((x) => x.id === g.id)
        if (old && old.category !== g.category && goalHasLinks(s, g.id))
          throw error('目标已关联任务或计划，无法更换类型')
        if (old?.winId) g.winId = old.winId
        if (old?.completedOn && g.archived) g.completedOn = old.completedOn
        if (old?.position !== undefined) g.position = old.position
        else delete g.position
        await putGoal(tx, owner, g)
        change('goal', g.id, old, g)
        if (old && g.archived && !old.archived)
          for (const p of s.plans.filter((i) => i.goal === g.id && !i.paused && !i.deleted))
            await savePlan({ ...p, paused: true }, p)
        break
      }
      case 'prefs': {
        await tx.execute(sql`UPDATE sw_spaces SET prefs=${stamp(value)}::jsonb WHERE owner=${owner}`)
        change('prefs', owner, s.prefs, value)
        break
      }
      case 'create': {
        const input = value as Payload<'create'>
        if (
          input.jobId &&
          (input.items.some((i) => i.days.length > 0) || !(await findRecord(tx, owner, 'job', input.jobId)))
        )
          throw error('岗位已移除，或该任务设置了重复。请创建单次任务。', 409)
        await createItems(input)
        break
      }
      case 'task': {
        const t = value as Task,
          old = s.tasks.find((x) => x.id === t.id)
        t.jobId = old?.jobId
        if ((t.skipped || t.deleted) && (await getTimer(tx, owner))?.task === t.id)
          throw error('请先结束这项任务的专注计时。')
        if (old) {
          if (old.version !== t.version)
            throw error('任务在其他窗口已修改，已刷新看板。请保留草稿并重新打开任务。', 409)
          t.routine = old.routine
          t.occurrence = old.occurrence
        } else {
          const p = s.plans.find((p) => p.id === t.routine && !p.deleted && !p.paused)
          if (
            !p ||
            t.version !== 0 ||
            !occurs(p, t.occurrence) ||
            instance(p, t.occurrence).id !== t.id ||
            t.occurrence < today()
          )
            throw error('任务不存在或规则已改变', 404)
        }
        await saveTask(t, old)
        break
      }
      case 'plan': {
        const p = value as Plan,
          old = s.plans.find((x) => x.id === p.id)
        if (!old || old.version !== p.version) throw error('计划已变更，请重新打开', 409)
        await savePlan(p, old)
        break
      }
      case 'undo': {
        const target = (value as Payload<'undo'>).command
        const row = (
          await tx.execute(
            sql`SELECT changes FROM sw_commands WHERE owner=${owner} AND id=${target} AND created>now()-interval '30 minutes' FOR UPDATE`,
          )
        ).rows[0]
        const edits = row?.changes as Change[] | null
        if (!edits?.length) throw error('该操作已撤销或超时', 409)
        let afterSteps: Awaited<ReturnType<typeof readSpace>> | undefined
        for (const x of [...edits].reverse()) {
          const table =
            x.kind === 'task' ? s.tasks : x.kind === 'plan' ? s.plans : x.kind === 'goal' ? s.goals : []
          const cur = table.find((i) => i.id === x.id)
          if (x.kind === 'win') {
            await removeRecord(tx, owner, { kind: 'win', id: x.id, version: x.after as number })
          } else if (x.kind === 'prefs') {
            if (stamp(s.prefs) !== stamp(x.after)) throw error('个人设置已被修改', 409)
            await tx.execute(sql`UPDATE sw_spaces SET prefs=${stamp(x.old)}::jsonb WHERE owner=${owner}`)
          } else if (x.kind === 'goal') {
            if (x.after === null) {
              if (cur) throw error('同一目标已存在，无法撤销', 409)
              await tx.execute(
                sql`INSERT INTO sw_goals(owner,id,data,created) VALUES(${owner},${x.id},${stamp(x.old)}::jsonb,${x.created}::timestamptz)`,
              )
              continue
            }
            if (stamp(cur) !== stamp(x.after)) throw error('目标已更新', 409)
            if (x.removeOnUndo) {
              // Steps created in the same transaction have already been undone in reverse order.
              const current = edits.some((c) => c.kind === 'task' || c.kind === 'plan')
                ? (afterSteps ??= await readSpace(tx, owner))
                : s
              if (goalHasLinks(current, x.id)) throw error('目标已有新关联，无法撤销', 409)
              await tx.execute(sql`DELETE FROM sw_goals WHERE owner=${owner} AND id=${x.id}`)
              continue
            }
            if (!x.old && goalHasLinks(await readSpace(tx, owner), x.id))
              throw error('目标已有新关联，无法撤销', 409)
            await putGoal(tx, owner, (x.old as Goal) || { ...(cur as Goal), archived: true })
          } else {
            if (!cur || !('version' in cur) || cur.version !== x.after)
              throw error('记录已有新变化，为避免覆盖，无法撤销', 409)
            if (x.kind === 'task') {
              if (!x.old) await tx.execute(sql`DELETE FROM sw_tasks WHERE owner=${owner} AND id=${x.id}`)
              else await putTask(tx, owner, { ...(x.old as Task), version: cur.version + 1 })
            } else {
              const p = cur as Plan
              if (!x.old && s.tasks.some((t) => t.routine === x.id && !edits.some((c) => c.id === t.id)))
                throw error('该计划已生成新任务，请改为暂停', 409)
              await putPlan(tx, owner, {
                ...((x.old as Plan) || { ...p, deleted: true }),
                version: p.version + 1,
              })
            }
          }
        }
        // An older undo record must not restore a link to a removed or retyped goal.
        const restored = await readSpace(tx, owner)
        const timer = await getTimer(tx, owner)
        if (timer && !restored.tasks.some((t) => t.id === timer.task && !t.deleted && !t.skipped))
          throw error('请先结束专注计时。', 409)
        const byId = new Map(restored.goals.map((g) => [g.id, g]))
        for (const item of [...restored.tasks, ...restored.plans]) {
          if (item.deleted) continue
          const target = byId.get(item.goal)
          if (
            !target ||
            target.category !== item.category ||
            (target.archived && 'paused' in item && !item.paused)
          )
            throw error('目标已变化，无法恢复原关联', 409)
        }
        await tx.execute(sql`UPDATE sw_commands SET changes=null WHERE owner=${owner} AND id=${target}`)
        break
      }
      default:
        throw error('不支持的操作')
    }
    const result = { command: changes.length ? id : undefined, ids: changes.map((c) => c.id) }
    await tx.execute(
      sql`INSERT INTO sw_commands(owner,id,fingerprint,result,changes) VALUES(${owner},${id},${fingerprint},${stamp(result)}::jsonb,${stamp(changes)}::jsonb)`,
    )
    return result
  })
}
