import { duration } from '../shared/life'
import { FocusButton } from './FocusTimer'
import { changeSession, account } from './account'
import { GoalSetup } from './GoalSetup'
import { ThemePicker } from './Theme'
import { GuideButton } from './Guide'
import AISettingsButton from './AISettings'
import { useState, type ReactNode } from 'react'
import { useApp, useDraft, space, HttpError, type Sheet as SheetType } from './store'
import { Button, Field, Sheet, Tag } from './ui'
import {
  type Draft,
  type Plan,
  type Task,
  type Goal,
  goalHasLinks,
  columns,
  labels,
  prompts,
  every,
  daysOfWeek,
  preview,
  frequencies,
  today,
  dateLabel,
} from '../shared/domain'
import { Check, ArrowUpRight, Trash2, ChevronDown, Download, LockKeyhole, Repeat2 } from 'lucide-react'
export function download(name: string, text: string, mime = 'text/markdown') {
  const url = URL.createObjectURL(new Blob([text], { type: mime + ';charset=utf-8' }))
  const a = document.createElement('a')
  a.download = name
  a.href = url
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export function Schedule<T extends Draft>({
  v,
  set,
  plan = false,
  task = false,
  focusGoal = false,
}: {
  v: T
  set: (v: T) => void
  plan?: boolean
  task?: boolean
  focusGoal?: boolean
}) {
  const { data, save, busy } = useApp()
  const [adding, setAdding] = useState(false)
  const [newName, setNewName] = useState('')
  const [goalError, setGoalError] = useState('')
  const options = data.goals.filter((g) => !g.archived || ((task || plan) && g.id === v.goal))
  const current = options.find((g) => g.id === v.goal && g.category === v.category)
  async function addGoal() {
    const name = newName.trim()
    if (!name || busy) return
    const id = crypto.randomUUID()
    try {
      await save('goal', { name, id, category: v.category, metric: '', archived: false }, '目标已添加')
      patch({ goal: id })
      setAdding(false)
      setNewName('')
      setGoalError('')
    } catch (e) {
      setGoalError((e as Error).message)
    }
  }
  const patch = (p: Partial<Draft>) => set({ ...v, ...p })
  const [custom, setCustom] = useState(!['', '1,2,3,4,5,6,7', '1,2,3,4,5'].includes(v.days.join()))
  const dates = v.day && v.days.length ? preview(v, data.today) : []
  return (
    <>
      <Field label="任务名称">
        <input
          autoFocus={!plan && !focusGoal}
          required
          maxLength={120}
          value={v.name}
          placeholder="想做点什么？"
          onChange={(e) => patch({ name: e.target.value })}
        />
      </Field>
      <div className="two">
        <Field label="任务类型">
          <select
            value={v.category}
            onChange={(e) => {
              const category = +e.target.value
              patch({
                category,
                goal: data.goals.find((g) => g.category === category && !g.archived)?.id || '',
              })
            }}
          >
            {labels.map((name, i) => (
              <option key={i} value={i}>
                {name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="关联目标">
          <select
            required
            autoFocus={focusGoal && !!options.length}
            value={current?.id ?? ''}
            onChange={(e) => {
              const g = options.find((g) => g.id === e.target.value)
              if (g) {
                patch({ goal: g.id, category: g.category })
                setAdding(false)
              }
            }}
          >
            <option value="" disabled>
              请选择目标
            </option>
            {options.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
                {g.archived ? '（已归档）' : ''}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {adding || (!current && !options.some((g) => g.category === v.category)) ? (
        <div className="goalInline">
          {!current && (
            <p className="hint">
              每个任务都需要关联目标。可以选择已有目标，或新建一个{labels[v.category]}目标。
            </p>
          )}
          <div className="row">
            <input
              aria-label="新目标名称"
              autoFocus={focusGoal && !options.length}
              placeholder="新目标名称"
              value={newName}
              maxLength={60}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  addGoal()
                }
              }}
            />
            <Button size="sm" onClick={addGoal} disabled={!newName.trim() || busy}>
              新建并关联
            </Button>
            {(current || !!options.length) && adding && (
              <Button size="sm" variant="ghost" onClick={() => setAdding(false)}>
                取消
              </Button>
            )}
          </div>
          {goalError && (
            <div className="warning" role="alert">
              {goalError}
            </div>
          )}
        </div>
      ) : (
        <button type="button" className="textBtn inlineGoalBtn" onClick={() => setAdding(true)}>
          ＋ 新建{labels[v.category]}目标
        </button>
      )}
      <div className="two">
        <Field label={v.days.length ? '开始日期' : '计划日期'}>
          <input
            type="date"
            required
            min="2000-01-01"
            max="2099-12-31"
            value={v.day}
            onChange={(e) => patch({ day: e.target.value })}
          />
        </Field>
        <Field label="计划时间">
          <input type="time" value={v.time} onChange={(e) => patch({ time: e.target.value })} />
        </Field>
      </div>
      <div className="two">
        <Field label="预计时长（分钟）">
          <input
            type="number"
            placeholder="不限"
            min="0"
            max="1440"
            value={v.minutes || ''}
            onChange={(e) => patch({ minutes: +e.target.value })}
          />
        </Field>
        {!task ? (
          <Field label="重复频率">
            <select
              value={custom ? 'own' : v.days.length === 7 ? 'd' : v.days.length === 5 ? 'w' : 'n'}
              onChange={(e) => {
                const k = e.target.value
                setCustom(k === 'own')
                patch({
                  days: k === 'n' ? [] : k === 'w' ? every.slice(0, 5) : k === 'd' ? every : [1, 3, 5],
                  end: k === 'n' ? '' : v.end,
                })
              }}
            >
              {!plan && <option value="n">不重复</option>}
              <option value="d">每天</option>
              <option value="w">周一至周五</option>
              <option value="own">自选星期</option>
            </select>
          </Field>
        ) : (
          <Field label="站内提醒">
            <input type="time" value={v.remind} onChange={(e) => patch({ remind: e.target.value })} />
          </Field>
        )}
      </div>
      {custom && !task && (
        <div className="days">
          {daysOfWeek.map((x, i) => (
            <button
              type="button"
              key={x}
              aria-pressed={v.days.includes(i + 1)}
              onClick={() =>
                patch({
                  days: v.days.includes(i + 1)
                    ? v.days.length === 1
                      ? v.days
                      : v.days.filter((n) => n !== i + 1)
                    : [...v.days, i + 1].sort(),
                })
              }
            >
              {x}
            </button>
          ))}
        </div>
      )}
      {!task && (
        <>
          {!!v.days.length && (
            <div className="schedulePreview">
              <Repeat2 />
              {frequencies(v.days)} · {v.generate} 生成
              <br />
              {dates.length
                ? '近期　' + dates.map((x) => x.slice(5).replace('-', '/')).join('、')
                : '所选日期内没有后续安排'}
            </div>
          )}
          <details className="expand">
            <summary>
              {v.days.length ? '生成时间、结束日期与提醒' : '提醒与下一步'}
              <ChevronDown />
            </summary>
            {!!v.days.length && (
              <div className="two">
                <Field label="每日生成时刻">
                  <input
                    type="time"
                    required
                    value={v.generate}
                    onChange={(e) => patch({ generate: e.target.value })}
                  />
                </Field>
                <Field label="结束日期（可选）">
                  <input
                    type="date"
                    min={v.day}
                    max="2099-12-31"
                    value={v.end}
                    onChange={(e) => patch({ end: e.target.value })}
                  />
                </Field>
              </div>
            )}
            <Field label="站内提醒（页面打开时）">
              <input type="time" value={v.remind} onChange={(e) => patch({ remind: e.target.value })} />
            </Field>
            <Field label="下一步">
              <input
                value={v.next}
                maxLength={240}
                placeholder="例如，换上运动鞋"
                onChange={(e) => patch({ next: e.target.value })}
              />
            </Field>
          </details>
        </>
      )}
    </>
  )
}
type FrameProps = {
  title: ReactNode
  children: ReactNode
  submit: () => Promise<any>
  label: string
  dirty?: boolean
  reset?: () => void
  extra?: ReactNode
  guard?: boolean
}
export function Frame({ title, children, submit, label, dirty, reset, extra, guard }: FrameProps) {
  const { setSheet, busy } = useApp(),
    [warning, warn] = useState('')
  function cancel() {
    if (!busy && (!guard || window.confirm('更改还没有保存，确定要放弃吗？'))) setSheet(null)
  }
  return (
    <Sheet title={title} close={cancel}>
      <form
        className="sheetForm"
        onSubmit={async (e) => {
          e.preventDefault()
          warn('')
          try {
            const result = await submit()
            if (result) {
              reset?.()
              setSheet(null)
            }
          } catch (e) {
            warn((e as Error).message)
          }
        }}
      >
        <div className="panelContent">{children}</div>
        <div className="footArea">
          {!!warning && (
            <div className="warning" role="alert">
              {warning}
            </div>
          )}
          <div className="row footerActions">
            {extra}
            {dirty && (
              <button type="button" className="mutedBtn" onClick={reset} title="点击放弃更改">
                放弃草稿
              </button>
            )}
            <div className="spacer" />
            <Button variant="ghost" onClick={cancel}>
              关闭
            </Button>
            <Button busy={busy} type="submit" variant="default">
              {label}
            </Button>
          </div>
        </div>
      </form>
    </Sheet>
  )
}
function NewTask({ initial, status, jobId }: { initial: Draft; status: number; jobId?: string }) {
  const { save, go, view } = useApp()
  const draft = useDraft(
    'new:' + initial.day + ':' + initial.goal + ':' + initial.name + ':' + !!initial.days.length,
    initial,
  )
  const { v, set, clear, dirty } = draft
  async function send() {
    if (view === 1 && !v.days.length) throw new Error('请设置重复频率')
    const body = { items: [v], status, jobId }
    try {
      await save('create', body, v.days.length ? '日常已安排' : '任务已创建')
    } catch (e) {
      if (e instanceof HttpError && e.message.startsWith('已有相似安排') && confirm(e.message))
        await save('create', { ...body, allowSimilar: true }, '已创建')
      else throw e
    }
    if (v.days.length) go(1)
    else if (!jobId && (view !== 4 || v.day !== initial.day)) go(0, v.goal)
    return true
  }
  return (
    <Frame
      title={v.days.length ? '新建定时任务' : '新建任务'}
      label={v.days.length ? '创建计划' : '创建任务'}
      submit={send}
      dirty={dirty}
      reset={clear}
    >
      {jobId && <p className="softHint">这张卡片会关联到该岗位，也会出现在目标看板中。</p>}
      <Schedule v={v} set={set} plan={view === 1} task={!!jobId} />
      {dirty && (
        <div className="hint">
          {space === 'demo' ? '草稿仅在本页保留，刷新即清除。' : '未提交的草稿已加密保存在此浏览器。'}
        </div>
      )}
    </Frame>
  )
}
function EditPlan({ plan }: { plan: Plan }) {
  const { save } = useApp(),
    { v, set, dirty, clear } = useDraft('plan:' + plan.id + ':' + plan.version, plan)
  return (
    <Frame
      title="编辑定时任务"
      label="保存计划"
      submit={() => save('plan', v, '后续安排已更新')}
      dirty={dirty}
      reset={clear}
    >
      <div className="softHint">调整会应用到后续自动生成的任务。已生成和单独修改过的任务会保留。</div>
      <Schedule v={v} set={set} plan />
    </Frame>
  )
}
function TaskForm({ task }: { task: Task }) {
  const { data, save, setSheet, attempt } = useApp()
  const { v, set, dirty, clear } = useDraft('task:' + task.id + ':' + task.version, task)
  const {
    v: entry,
    set: setEntry,
    clear: clearEntry,
    dirty: entryDirty,
  } = useDraft('entry:' + task.id + ':' + task.version, '')
  const patch = (p: Partial<Task>) => set({ ...v, ...p })
  const sessions = data.sessions.filter((s) => s.task === task.id)
  const related = data.jobs.find((j) => j.id === task.jobId)
  const l = prompts[v.category],
    learning = v.category === 2,
    plan = data.plans.find((p) => p.id === v.routine)
  async function post() {
    const t = {
      ...v,
      entries: entry.trim()
        ? [...v.entries, { at: new Date().toISOString(), note: entry.trim() }].slice(-100)
        : v.entries,
    }
    return save('task', t, learning && v.reported ? '学习报告已交付' : '记录已保存')
  }
  const remove = async () => {
    if (await attempt(save('task', { ...task, deleted: true }, '已移除这张卡片'))) {
      clear()
      clearEntry()
      setSheet(null)
    }
  }
  return (
    <Frame
      title={
        <>
          <Tag n={v.category} />
          {['求职进展', '工作进展', '学习报告', '健康记录', '生活手记'][v.category]}
        </>
      }
      label={learning && v.reported ? '保存报告' : '保存记录'}
      dirty={dirty || entryDirty}
      reset={() => {
        clear()
        clearEntry()
      }}
      submit={post}
      extra={
        <Button variant="ghost" aria-label="移除任务" size="icon" onClick={remove}>
          <Trash2 />
        </Button>
      }
    >
      <input
        className="nameInput"
        aria-label="任务标题"
        value={v.name}
        onChange={(e) => patch({ name: e.target.value })}
        required
        maxLength={120}
      />
      <div className="tinyMeta">
        {data.goals.find((g) => g.id === v.goal)?.name || labels[v.category]} · {dateLabel(v.day)} {v.time}{' '}
        {v.minutes ? ' · 预计 ' + v.minutes + ' 分钟' : ''}
      </div>
      {related && (
        <button className="textBtn" type="button" onClick={() => setSheet({ type: 'job', item: related })}>
          关联岗位 · {related.company} / {related.role}
          <ArrowUpRight />
        </button>
      )}
      {((!dirty && !entryDirty && task.status !== 2) || sessions.length > 0) && (
        <div className="row wrap between">
          {!dirty && !entryDirty && task.status !== 2 && <FocusButton task={task} full />}
          {!!sessions.length && (
            <small>
              专注 {sessions.length} 次 · {duration(sessions.reduce((n, x) => n + x.seconds, 0))}
            </small>
          )}
        </div>
      )}
      <div className="segmented">
        {columns.map((x, i) => (
          <button type="button" key={i} aria-pressed={i === v.status} onClick={() => patch({ status: i })}>
            {i === v.status && <Check />}
            {x}
          </button>
        ))}
      </div>
      {plan && (
        <div className="hint">
          仅更改本次。
          <button type="button" className="textBtn" onClick={() => setSheet({ type: 'plan', plan })}>
            编辑后续计划
          </button>
        </div>
      )}
      <details className="expand">
        <summary>
          调整时间、目标与类型
          <ChevronDown />
        </summary>
        <Schedule v={v} set={set} task />
      </details>
      <div className="two">
        <Field label="实际投入（分钟）">
          <input
            type="number"
            min="0"
            max="1440"
            placeholder="未记录"
            value={v.real ?? ''}
            onChange={(e) => patch({ real: e.target.value === '' ? null : +e.target.value })}
          />
        </Field>
        {v.category === 1 && (
          <Field label="完成项数 / 总项数">
            <div className="row">
              <input
                aria-label="完成项数"
                type="number"
                min={0}
                value={v.count || ''}
                onChange={(e) => patch({ count: +e.target.value })}
              />
              <span>/</span>
              <input
                aria-label="总项数"
                type="number"
                min={0}
                value={v.total || ''}
                onChange={(e) => patch({ total: +e.target.value })}
              />
            </div>
          </Field>
        )}
        {v.category === 0 && (
          <Field label="下次跟进日期">
            <input type="date" value={v.follow} onChange={(e) => patch({ follow: e.target.value })} />
          </Field>
        )}
      </div>
      <Field label={l[0]}>
        <textarea
          value={v.first}
          maxLength={4000}
          placeholder={learning ? '用自己的话说一遍…' : '写一句就好…'}
          onChange={(e) => patch({ first: e.target.value })}
        />
      </Field>
      <Field label={l[1]}>
        <textarea value={v.second} maxLength={4000} onChange={(e) => patch({ second: e.target.value })} />
      </Field>
      <Field label={l[2]}>
        <input value={v.next} onChange={(e) => patch({ next: e.target.value })} />
      </Field>
      {v.category < 3 && (
        <Field label="相关链接（可选）">
          <input
            type="url"
            placeholder="https://"
            value={v.link}
            onChange={(e) => patch({ link: e.target.value })}
          />
        </Field>
      )}
      {v.link && /^https?:\/\//i.test(v.link) && (
        <a className="textBtn" href={v.link} target="_blank" rel="noreferrer">
          打开链接 <ArrowUpRight />
        </a>
      )}
      {learning && (
        <label className="inlineCheck">
          <input
            type="checkbox"
            checked={v.reported}
            onChange={(e) => patch({ reported: e.target.checked })}
          />
          将这份报告标为已交付
        </label>
      )}
      <details className="expand" open={!!v.entries.length || entryDirty}>
        <summary>
          阶段进展 · {v.entries.length}
          <ChevronDown />
        </summary>
        {v.entries.map((it, i) => (
          <p className="entry" key={i}>
            {new Date(it.at).toLocaleDateString('zh-CN')}　{it.note}
          </p>
        ))}
        <textarea
          placeholder="新增一条阶段进展"
          value={entry}
          maxLength={4000}
          onChange={(e) => setEntry(e.target.value)}
        />
      </details>
      {dirty && (
        <p className="hint">
          {space === 'demo'
            ? '记录仅在当前页面生效，刷新后恢复示例。'
            : '已保留本机草稿。点保存记录后，统计和成长轨迹将同步更新。'}
        </p>
      )}
    </Frame>
  )
}
function GoalForm({ goal }: { goal?: Goal }) {
  const { save, go, data, setSheet } = useApp()
  const [g, set] = useState<Goal>(
    () => goal || { id: crypto.randomUUID(), name: '', metric: '', category: 4, archived: false },
  )
  const locked = !!goal && goalHasLinks(data, goal.id)
  const tasks = data.tasks.filter((t) => t.goal === g.id && !t.deleted && !t.skipped)
  return (
    <Frame
      title={goal ? '编辑目标' : '添加目标'}
      label="保存目标"
      extra={
        goal && (
          <Button
            variant="ghost"
            className="removeGoal"
            onClick={() => setSheet({ type: 'deleteGoal', goal })}
          >
            <Trash2 />
            删除目标
          </Button>
        )
      }
      submit={async () => {
        await save('goal', g, '目标已保存')
        go(0, g.archived ? undefined : g.id, false)
        return true
      }}
    >
      {!goal && !g.name && !g.metric && (
        <button className="textBtn" type="button" onClick={() => setSheet({ type: 'goalSetup' })}>
          <Check />
          从预设目标中选择
        </button>
      )}
      <Field label="目标名称">
        <input
          required
          maxLength={60}
          value={g.name}
          placeholder="例如，能独立完成一份分析报告"
          onChange={(e) => set({ ...g, name: e.target.value })}
        />
      </Field>
      <Field label="类型">
        <select
          disabled={locked}
          value={g.category}
          onChange={(e) => set({ ...g, category: +e.target.value })}
        >
          {labels.map((x, i) => (
            <option value={i} key={x}>
              {x}
            </option>
          ))}
        </select>
      </Field>
      {locked && <small>已有任务或日常计划关联此目标，解除关联后可以更改类型。</small>}
      <Field label="怎么知道自己在进步？">
        <textarea
          maxLength={200}
          value={g.metric}
          onChange={(e) => set({ ...g, metric: e.target.value })}
          placeholder="例如，每周写下一篇练习报告"
        />
      </Field>
      {goal && (
        <>
          <div className="softHint">
            累计完成 {tasks.filter((t) => t.status === 2).length} 件 · 实际投入{' '}
            {tasks.reduce((n, t) => n + (t.real || 0), 0)} 分钟
          </div>
          <label className="inlineCheck">
            <input
              type="checkbox"
              checked={g.archived}
              onChange={(e) => set({ ...g, archived: e.target.checked })}
            />
            归档目标并暂停关联的日常计划
          </label>
        </>
      )}
    </Frame>
  )
}
function CompleteGoal({ goal }: { goal: Goal }) {
  const { data, save } = useApp()
  const [note, write] = useState('')
  const tasks = data.tasks.filter((t) => t.goal === goal.id && !t.deleted && !t.skipped)
  const done = tasks.filter((t) => t.status === 2).length
  const plans = data.plans.filter((p) => p.goal === goal.id && !p.deleted && !p.paused).length
  const linked = data.wins.some((w) => w.id === goal.winId)
  return (
    <Frame
      title="确认完成目标"
      label="完成并归档"
      guard={!!note}
      submit={() =>
        save(
          'completeGoal',
          { id: goal.id, note },
          linked ? '目标已归档，原成就已保留' : '目标已完成，已同步到微小成就墙',
        )
      }
    >
      <section className="finishSummary">
        <Check />
        <h2>{goal.name}</h2>
        <p>{goal.metric}</p>
        <strong>
          已完成 {done} / {tasks.length} 件任务
        </strong>
      </section>
      <p>
        目标会移入「我的空间 → 已归档目标」。{plans > 0 ? '将暂停 ' + plans + ' 个定时任务。' : ''}
        {tasks.length > done ? '剩余任务保留原状态，归档后不再提醒。' : ''}
      </p>
      {linked ? (
        <p>这项目标已经在成就墙上了，将保留原有记录。</p>
      ) : (
        <Field label="给自己的成就留言（选填）">
          <textarea
            rows={3}
            maxLength={1000}
            placeholder="回头看，最让自己骄傲的是什么？"
            value={note}
            onChange={(e) => write(e.target.value)}
          />
        </Field>
      )}
      {!linked && <small>完成后会在微小成就墙自动记录这份收获。</small>}
    </Frame>
  )
}
function DeleteGoal({ goal }: { goal: Goal }) {
  const { data, setSheet, save, busy } = useApp()
  const [warning, warn] = useState('')
  const tasks = data.tasks.filter((t) => t.goal === goal.id && !t.deleted).length
  const options = data.goals.filter((g) => g.category === goal.category && g.id !== goal.id && !g.archived)
  const [target, setTarget] = useState(options.length ? '' : 'new')
  const [newName, setNewName] = useState('')
  const plans = data.plans.filter((p) => p.goal === goal.id && !p.deleted).length
  const linked = tasks + plans > 0
  async function remove() {
    try {
      const transfer = !linked
        ? {}
        : target === 'new'
          ? { newGoalName: newName.trim() }
          : { transferTo: target }
      await save(
        'deleteGoal',
        { id: goal.id, ...transfer },
        linked ? '目标已删除，关联内容已转移' : '已删除目标',
      )
      setSheet(null)
    } catch (e) {
      warn((e as Error).message)
    }
  }
  return (
    <Sheet title="删除目标" cls="confirmGoal" close={() => setSheet(null)}>
      <div className="panelContent">
        <h3>确定删除「{goal.name}」吗？</h3>
        {linked && (
          <>
            <p>
              请为 {tasks} 个任务和 {plans}{' '}
              个日常计划选择同类型的接收目标。任务记录、生成时间和启停状态都会保留。
            </p>
            {options.length > 0 && (
              <Field label="转移到">
                <select value={target} onChange={(e) => setTarget(e.target.value)}>
                  <option disabled value="">
                    请选择接收目标
                  </option>
                  {options.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                  <option value="new">新建{labels[goal.category]}目标</option>
                </select>
              </Field>
            )}
            {target === 'new' && (
              <Field label="新目标名称">
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  maxLength={60}
                  placeholder={'请输入新的' + labels[goal.category] + '目标名称'}
                />
              </Field>
            )}
          </>
        )}
        {!tasks && !plans && <p>这个目标下还没有任务或日常计划。</p>}
        {warning && (
          <div className="warning" role="alert">
            {warning}
          </div>
        )}
        <div className="row">
          <div className="spacer" />
          <Button onClick={() => setSheet(null)}>取消</Button>
          <Button
            variant="danger"
            busy={busy}
            disabled={linked && (!target || (target === 'new' && !newName.trim()))}
            onClick={remove}
          >
            {linked ? '转移并删除' : '确认删除'}
          </Button>
        </div>
      </div>
    </Sheet>
  )
}
function Preferences() {
  const { data, save, switchSpace, setSheet, notify } = useApp()
  const [v, set] = useState(data.prefs)
  return (
    <Frame title="我的空间" label="保存设置" submit={() => save('prefs', v, '个人设置已更新')}>
      <div className="softHint">
        {space === 'demo'
          ? '体验空间只在当前页面生效，刷新后恢复示例数据。'
          : '这是你的个人空间，数据保存在向晴的数据库中。'}
        <br />
        <button className="textBtn" type="button" onClick={switchSpace}>
          {!account.user ? '登录 / 注册' : space === 'demo' ? '返回个人空间' : '返回体验空间'}{' '}
          <ArrowUpRight />
        </button>
      </div>
      <GuideButton />
      <AISettingsButton />
      <ThemePicker value={v.theme} change={(theme) => set({ ...v, theme })} />
      <Field label="怎么称呼你">
        <input
          maxLength={32}
          value={v.name}
          placeholder="不填写也可以"
          onChange={(e) => set({ ...v, name: e.target.value })}
        />
      </Field>
      <label className="inlineCheck">
        <input type="checkbox" checked={v.quote} onChange={(e) => set({ ...v, quote: e.target.checked })} />
        显示每日鼓励
      </label>
      {v.quote && (
        <Field label="想对自己说的话">
          <textarea
            maxLength={120}
            placeholder="留空使用每日一句"
            value={v.custom}
            onChange={(e) => set({ ...v, custom: e.target.value })}
          />
        </Field>
      )}
      <div className="hint">
        中国标准时间 · Asia/Shanghai
        <br />
        日常调度 · {Date.now() - Date.parse(data.worker) < 35000 ? '运行中' : '等待启动或暂时离线'}
      </div>
      <Button
        onClick={async () => {
          try {
            const resumes = space === 'home' ? await (await import('./account')).connect('resumes') : []
            download(
              '向晴-' + space + '-' + today() + '.json',
              JSON.stringify({ ...data, resumes }, null, 2),
              'application/json',
            )
          } catch {
            notify('未能读取完整数据，请稍后重新导出。')
          }
        }}
      >
        <Download />
        导出此空间数据
      </Button>
      {data.goals.some((g) => g.archived) && <h3>已归档目标</h3>}
      {data.goals
        .filter((g) => g.archived)
        .map((g) => (
          <Button key={g.id} onClick={() => setSheet({ type: 'goal', goal: g })}>
            {g.name} · {g.completedOn ? g.completedOn + ' 已完成' : '查看'}
          </Button>
        ))}
      {account.user && (
        <Button
          onClick={async () => {
            await changeSession('logout').catch(() => window.alert('退出失败，请检查网络并重试'))
          }}
        >
          <LockKeyhole />
          退出登录 · {account.user.name}
        </Button>
      )}
    </Frame>
  )
}
export default function Editors({ sheet: s }: { sheet: SheetType }) {
  if (s.type === 'create') return <NewTask {...s} />
  if (s.type === 'task') return <TaskForm task={s.task} />
  if (s.type === 'plan') return <EditPlan plan={s.plan} />
  if (s.type === 'completeGoal') return <CompleteGoal goal={s.goal} />
  if (s.type === 'deleteGoal') return <DeleteGoal goal={s.goal} />
  if (s.type === 'goalSetup') return <GoalSetup />
  if (s.type === 'goal') return <GoalForm goal={s.goal} />
  if (s.type === 'prefs') return <Preferences />
  return null
}
