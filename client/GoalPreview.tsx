import { Pencil, Trash2, Check } from 'lucide-react'
import { useState } from 'react'
import { Field, Tag, IconButton, Button } from './ui'
import { dateLabel, frequencies, labels, type GoalSuggestion, type GoalStep } from '../shared/domain'
import { goalSteps } from '../shared/chat'

export function GoalPreview({
  goals,
  change,
  selected,
  choose,
  busy,
}: {
  goals: GoalSuggestion[]
  change: (goals: GoalSuggestion[]) => void
  selected: Set<GoalStep>
  choose: (steps: Set<GoalStep>) => void
  busy: boolean
}) {
  const [editing, edit] = useState(-1)
  return goals.map((goal, i) => {
    const update = (patch: Partial<GoalSuggestion>) =>
      change(goals.map((g, k) => (k === i ? { ...g, ...patch } : g)))
    return (
      <section key={i} className="aiDraft goalPreview" aria-label={'目标草稿 ' + (i + 1)}>
        <div className="row">
          <Tag n={goal.category} />
          <strong>{goal.name || '未命名目标'}</strong>
          <div className="spacer" />
          <IconButton
            disabled={busy}
            label={'编辑目标 ' + goal.name}
            onClick={() => edit(editing === i ? -1 : i)}
          >
            <Pencil />
          </IconButton>
          <IconButton
            disabled={busy}
            label={'移除目标 ' + goal.name}
            onClick={() => {
              edit(-1)
              change(goals.filter((_, k) => i !== k))
            }}
          >
            <Trash2 />
          </IconButton>
        </div>
        {editing === i ? (
          <div className="goalReviewEdit">
            <Field label="目标名称">
              <input
                autoFocus
                maxLength={120}
                value={goal.name}
                onChange={(e) => update({ name: e.target.value })}
              />
            </Field>
            <Field label="目标类型">
              <select value={goal.category} onChange={(e) => update({ category: +e.target.value })}>
                {labels.map((s, k) => (
                  <option key={k} value={k}>
                    {s}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="目标描述">
              <textarea
                maxLength={200}
                value={goal.metric}
                placeholder="例如每天散步30分钟、每周一三五健身"
                onChange={(e) => update({ metric: e.target.value, steps: goalSteps(e.target.value) })}
              />
            </Field>
            <Button size="sm" onClick={() => edit(-1)}>
              <Check />
              完成编辑
            </Button>
          </div>
        ) : (
          goal.metric && <p className="hint">{goal.metric}</p>
        )}
        {goal.steps.map((step, k) => (
          <label key={k} className="goalStep">
            <input
              type="checkbox"
              disabled={busy}
              checked={selected.has(step)}
              onChange={(e) => {
                const next = new Set(selected)
                if (e.target.checked) next.add(step)
                else next.delete(step)
                choose(next)
              }}
            />
            <span>
              {step.name}
              <small>
                {step.days.length ? frequencies(step.days) : dateLabel(step.day) + ' · 单次'}
                {step.time ? ' · ' + step.time : ''}
                {step.minutes ? ' · ' + step.minutes + ' 分钟' : ''}
              </small>
            </span>
          </label>
        ))}
      </section>
    )
  })
}
