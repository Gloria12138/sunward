import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Compass, Sparkles, Route, Plus, Check } from 'lucide-react'
import { Button } from './ui'
import { useApp } from './store'
import { useJobReader } from './JobImport'
import type { Recognition } from '../shared/jobAI'
import { analyze } from './skillPlan'
import { offset, date } from '../shared/domain'

const sample = '数据分析师。熟练使用 SQL、Python 与 Excel，能独立完成用户分析和数据可视化，具备沟通能力。'
type Step = { skill: string; exercise: string; checked: boolean }
function jobText(info: Recognition) {
  return [info.role, info.skills, info.description, info.details].filter(Boolean).join('\n').slice(0, 8000)
}
function mapDraft(text: string, role?: string, extra = '', info?: Recognition) {
  // Keep the role in the goal title, without turning it into a practice task.
  const requirements = role && text.startsWith(role + '\n') ? text.slice(role.length).trim() : text
  const topics = info?.lessons?.length ? info.lessons : analyze(requirements, extra)
  const name =
    role ||
    topics
      .slice(0, 2)
      .map((t) => t.skill)
      .join('与')
  return {
    title: info?.learningGoal || (name ? (name + ' · 技能提升').slice(0, 120) : ''),
    steps: topics.map((t) => ({ ...t, checked: true })),
  }
}
export default function SkillMap() {
  const { data, save, busy, go } = useApp()
  const [initial] = useState(() => {
    const entry = data.jobs.find((j) => j.id === history.state?.skillJob)
    const text = entry ? jobText(entry) : ''
    return { id: entry?.id ?? '', text, ...mapDraft(text, entry?.role) }
  })
  const reader = useJobReader(true)
  const hasImages = reader.images.length > 0
  const pending = reader.busy || reader.loading
  const [source, setSource] = useState(initial.text),
    [job, setJob] = useState(initial.id)
  const [steps, update] = useState<Step[]>(initial.steps),
    [title, setTitle] = useState(initial.title),
    [start, setStart] = useState(data.today)
  const [error, warn] = useState(
    initial.id && !initial.steps.length ? '岗位信息较少，可以再补充职位描述或截图。' : '',
  )
  const [photoResult, showResult] = useState(false)
  const [pace, setPace] = useState(1),
    [minutes, duration] = useState(30)
  const [add, custom] = useState('')
  const preview = useRef<HTMLElement>(null)
  function reveal() {
    if (innerWidth <= 1000) preview.current?.scrollIntoView({ block: 'start' })
  }
  useEffect(() => {
    if (!initial.steps.length) return
    const id = requestAnimationFrame(reveal)
    return () => cancelAnimationFrame(id)
  }, [initial])
  const chosen = steps.filter((s) => s.checked)
  const reset = (s: string, id = '') => {
    setSource(s)
    showResult(false)
    setJob(id)
    update([])
    warn('')
    custom('')
  }
  const patch = (i: number, item: Partial<Step>) =>
    update(steps.map((s, n) => (i === n ? { ...s, ...item } : s)))
  function plan(extra = '', info?: Recognition) {
    const text = info ? jobText(info) || info.lessons?.map((l) => l.skill).join('、') || '' : source
    const role = info?.role || data.jobs.find((j) => j.id === job)?.role
    const draft = mapDraft(text, role, extra, info)
    if (!draft.steps.length) {
      const message = '暂时没找到学习方向。试试填写具体技能或工作内容。'
      if (info) throw Error(message)
      warn(message)
      return
    }
    if (info) {
      setSource(text)
      setJob('')
      reader.clear()
    }
    showResult(!!info)
    setTitle(draft.title)
    update(draft.steps)
    custom('')
    warn('')
    requestAnimationFrame(reveal)
  }
  async function submit() {
    try {
      const res = await save(
        'startGoal',
        {
          goal: {
            name: title.trim(),
            category: 2,
            metric: ('独立完成并复盘 ' + chosen.map((x) => x.skill).join('、') + ' 练习').slice(0, 200),
          },
          steps: chosen.map((s, i) => ({
            name: '练习 · ' + s.skill.trim(),
            minutes,
            next: s.exercise.trim(),
            day: offset(start, i * pace),
          })),
        },
        '学习目标和 ' + chosen.length + ' 项练习已加入看板',
      )
      go(0, res.ids[0])
    } catch (e) {
      warn((e as Error).message)
    }
  }
  const validStart =
    start >= '2000-01-01' &&
    date(start).isValid &&
    offset(start, Math.max(0, chosen.length - 1) * pace) <= '2099-12-31'
  const canSubmit =
    !pending &&
    !hasImages &&
    !busy &&
    chosen.length > 0 &&
    title.trim() &&
    validStart &&
    chosen.every((s) => s.skill.trim() && s.exercise.trim())
  return (
    <div className="skillLayout" {...reader.drop}>
      <section className="blockCard toolForm">
        <h2 className="row">
          <Compass />
          想学些什么？
        </h2>
        <p>放入同一岗位的 BOSS 直聘截图，或直接输入职位要求。</p>
        {reader.photos}
        <label>
          从求职管理中心带入
          <select
            value={job}
            disabled={pending}
            onChange={(e) => {
              const j = data.jobs.find((j) => j.id === e.target.value)
              reset(j ? jobText(j) : '', j?.id)
            }}
          >
            <option value="">手动输入</option>
            {data.jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.company} · {j.role}
              </option>
            ))}
          </select>
        </label>
        <label>
          {hasImages ? '岗位文字或补充说明（选填）' : '岗位描述或学习想法'}
          <textarea
            maxLength={8000}
            rows={hasImages ? 3 : 6}
            value={source}
            disabled={pending}
            onChange={(e) => reset(e.target.value)}
            placeholder={hasImages ? '例如，重点练习数据分析，用一个作品验证学习成果。' : sample}
          />
        </label>
        <div className="row between">
          <button className="textBtn" disabled={pending} onClick={() => reset(sample)}>
            填入示例
          </button>
          <small>{source.length} / 8000</small>
        </div>
        {hasImages ? (
          <>
            {reader.modelPanel}
            <Button
              variant="default"
              disabled={!reader.ready}
              busy={reader.busy}
              onClick={() => reader.run(source, (info) => plan('', info))}
            >
              <Sparkles />
              {reader.busy ? reader.progress || '识别中…' : '识别截图并生成技能地图'}
            </Button>
          </>
        ) : (
          <>
            <Button variant="default" disabled={pending || !source.trim()} onClick={() => plan()}>
              <Route />
              生成技能地图
            </Button>
            <small>默认在浏览器内解析，原文不会随学习目标保存。</small>
            <details>
              <summary>使用助手补充识别</summary>
              <p>
                点击后会把上方文字交给当前助手（{data.model}
                ）提取技能，请先删除隐私信息。规则模式只识别标注字段。重新识别会替换草稿。
              </p>
              <Button
                size="sm"
                disabled={!source.trim() || !reader.ready}
                busy={reader.busy}
                onClick={() => reader.run(source, (info) => plan(info.skills || ''))}
              >
                <Sparkles />
                用助手生成
              </Button>
            </details>
          </>
        )}
        {reader.error && <p role="alert">{reader.error}</p>}
        {error && !steps.length && <p role="alert">{error}</p>}
      </section>
      <section className="blockCard toolForm skillPreview" ref={preview}>
        <h2 className="row">
          <Route />
          学习路线
        </h2>
        {photoResult && !hasImages && (
          <small className="sourceNotice">
            已从截图生成草稿，请核对技能和练习后再创建。截图已从本页移除。
          </small>
        )}
        {hasImages && steps.length > 0 && (
          <small className="sourceNotice">重新识别将替换当前草稿。移除截图可继续使用这份草稿。</small>
        )}
        {!steps.length ? (
          <div className="planEmpty">
            <p>学习目标和练习会先显示在这里，确认后再加入看板。</p>
            {['找出岗位里的关键技能', '每项安排一次具体练习', '在任务详情提交学习报告'].map((x, i) => (
              <div key={i}>
                <b>0{i + 1}</b>
                {x}
              </div>
            ))}
          </div>
        ) : (
          <>
            <label>
              学习目标
              <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <div className="scheduleFields">
              <label>
                开始日期
                <input
                  type="date"
                  value={start}
                  min="2000-01-01"
                  max="2099-12-31"
                  onChange={(e) => setStart(e.target.value)}
                />
              </label>
              <label>
                节奏
                <select value={pace} onChange={(e) => setPace(+e.target.value)}>
                  {[1, 2, 3, 7].map((n) => (
                    <option key={n} value={n}>
                      {n === 1 ? '每天' : '每 ' + n + ' 天'}一项
                    </option>
                  ))}
                </select>
              </label>
              <label>
                每次
                <select value={minutes} onChange={(e) => duration(+e.target.value)}>
                  {[15, 30, 45, 60, 90].map((n) => (
                    <option key={n} value={n}>
                      {n} 分钟
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {!validStart && <p role="alert">请选择合适的日期，最后一项练习不能晚于 2099 年 12 月 31 日。</p>}
            <p>勾选想练的技能，点击文字就能改。练习内容会写进任务的「下一步」。</p>
            <div className="skillSteps">
              {steps.map((s, i) => (
                <div className={s.checked ? '' : 'skipped'} key={i}>
                  <input
                    type="checkbox"
                    aria-label={'学习 ' + s.skill}
                    checked={s.checked}
                    onChange={(e) => patch(i, { checked: e.target.checked })}
                  />
                  <div>
                    <div className="row">
                      <input
                        aria-label={'技能 ' + (i + 1)}
                        maxLength={50}
                        value={s.skill}
                        onChange={(e) => patch(i, { skill: e.target.value })}
                      />
                      <small>
                        {s.checked && validStart ? offset(start, chosen.indexOf(s) * pace)?.slice(5) : '略过'}
                      </small>
                    </div>
                    <textarea
                      rows={2}
                      aria-label={'练习 ' + (i + 1)}
                      value={s.exercise}
                      maxLength={500}
                      onChange={(e) => patch(i, { exercise: e.target.value })}
                    />
                  </div>
                </div>
              ))}
            </div>
            {steps.length < 15 && (
              <form
                className="row"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!add.trim()) return
                  update([
                    ...steps,
                    { skill: add.trim(), exercise: '完成一个独立练习，整理过程和成果。', checked: true },
                  ])
                  custom('')
                }}
              >
                <input
                  value={add}
                  maxLength={50}
                  aria-label="补充技能"
                  placeholder="还想学习什么？"
                  onChange={(e) => custom(e.target.value)}
                />
                <Button disabled={!add.trim()} type="submit">
                  <Plus />
                  补充技能
                </Button>
              </form>
            )}
            {error && <p role="alert">{error}</p>}
            <Button variant="default" onClick={submit} disabled={!canSubmit} busy={busy}>
              <Check />
              创建学习目标和 {chosen.length} 项任务
              <ArrowRight />
            </Button>
          </>
        )}
      </section>
    </div>
  )
}
