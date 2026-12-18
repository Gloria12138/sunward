import { useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Check, Plus, X } from 'lucide-react'
import { goalNameKey, goalBatchIssue, labels, type GoalInput } from '../shared/domain'
import { useApp } from './store'
import { Button, IconButton, icons } from './ui'
import './goal-setup.css'

const presets: GoalInput[] = [
  { category: 3, name: '健康生活', metric: '每天出去走一走、坚持健身、早睡早起。' },
  { category: 0, name: '求职准备', metric: '更新简历、投递心仪岗位、复盘面试。' },
  { category: 2, name: '学习成长', metric: '读一本好书、练习新技能、写下收获。' },
  { category: 1, name: '创业与项目', metric: '验证创业想法、做出原型、收集反馈。' },
  { category: 4, name: '生活与关系', metric: '做顿喜欢的饭、约朋友、享受独处。' },
]
type CustomGoal = GoalInput & { key: string }

export function GoalSetup() {
  const { data, save, busy, setSheet, go } = useApp()
  const [picked, select] = useState<number[]>([])
  const [custom, update] = useState<CustomGoal[]>([])
  const [error, report] = useState('')
  const title = useRef<HTMLHeadingElement>(null)
  const existing = new Set(data.goals.filter((g) => !g.archived).map((g) => goalNameKey(g.name)))
  const selected = presets.filter((g) => picked.includes(g.category) && !existing.has(goalNameKey(g.name)))
  const items = [
    ...selected,
    ...custom.map(({ name, metric, category }) => ({ name: name.trim(), metric: metric.trim(), category })),
  ]
  const count = selected.length + custom.filter((g) => g.name.trim()).length
  const issue = items.length > 50 ? '一次最多创建 50 个目标。' : goalBatchIssue(items, data.goals)
  function close() {
    if (!busy) setSheet(null)
  }
  function add() {
    report('')
    update([...custom, { key: crypto.randomUUID(), name: '', category: 4, metric: '' }])
  }
  function edit(key: string, patch: Partial<GoalInput>) {
    report('')
    update(custom.map((g) => (g.key === key ? { ...g, ...patch } : g)))
  }
  async function create() {
    if (busy || !items.length || issue) return
    report('')
    try {
      await save('createGoals', { items }, '已创建 ' + items.length + ' 个目标')
      setSheet(null)
      go(0)
    } catch (e) {
      report((e as Error).message)
    }
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="veil setupVeil" />
        <Dialog.Content
          className="goalSetup"
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            title.current?.focus()
          }}
          onPointerDownOutside={(e) => e.preventDefault()}
        >
          <div className="setupBody">
            <div className="setupIntro">
              <Dialog.Title tabIndex={-1} ref={title}>
                今天，想从哪里开始？
              </Dialog.Title>
              <Dialog.Description>
                不用一下子想清楚未来。
                <br />
                哪怕只迈出一小步，也值得为自己高兴。
              </Dialog.Description>
            </div>
            <div className="setupOptions">
              <div className="row between">
                <strong>
                  选择目标 <small>可多选</small>
                </strong>
                <span aria-live="polite">{count ? '已选 ' + count + ' 个' : ''}</span>
              </div>
              {presets.map((g) => {
                const Icon = icons[g.category]
                const exists = existing.has(goalNameKey(g.name))
                const checked = picked.includes(g.category) && !exists
                return (
                  <label key={g.category} className={'goalChoice cat' + g.category}>
                    <input
                      type="checkbox"
                      className="choiceInput"
                      aria-label={g.name}
                      disabled={busy || exists}
                      checked={checked}
                      onChange={() => {
                        report('')
                        select(checked ? picked.filter((c) => c !== g.category) : [...picked, g.category])
                      }}
                    />
                    <span className="choiceIcon">
                      <Icon />
                    </span>
                    <span>
                      <strong>{g.name}</strong>
                      <small>{g.metric}</small>
                    </span>
                    {exists ? (
                      <small>已添加</small>
                    ) : (
                      <span className="choiceCheck">{checked && <Check />}</span>
                    )}
                  </label>
                )
              })}
              {custom.map((g, i) => (
                <section className="setupCustom" key={g.key}>
                  <div className="row between">
                    <strong>自定义目标 {i + 1}</strong>
                    <IconButton
                      label={'移除自定义目标 ' + (i + 1)}
                      disabled={busy}
                      onClick={() => {
                        update(custom.filter((c) => c.key !== g.key))
                        report('')
                      }}
                    >
                      <X />
                    </IconButton>
                  </div>
                  <div className="setupFields">
                    <select
                      aria-label={'目标类型 ' + (i + 1)}
                      disabled={busy}
                      value={g.category}
                      onChange={(e) => edit(g.key, { category: +e.target.value })}
                    >
                      {labels.map((label, n) => (
                        <option key={n} value={n}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <input
                      autoFocus
                      maxLength={60}
                      disabled={busy}
                      aria-label={'目标名称 ' + (i + 1)}
                      placeholder="目标名称，如学会游泳"
                      value={g.name}
                      onFocus={(e) =>
                        e.currentTarget.closest('section')?.scrollIntoView({ block: 'nearest' })
                      }
                      onChange={(e) => edit(g.key, { name: e.target.value })}
                    />
                  </div>
                  <input
                    maxLength={200}
                    disabled={busy}
                    aria-label={'目标描述 ' + (i + 1)}
                    placeholder="目标描述（选填），如每周去泳池两次"
                    value={g.metric}
                    onChange={(e) => edit(g.key, { metric: e.target.value })}
                  />
                </section>
              ))}
              <button type="button" className="setupAdd" disabled={busy || items.length >= 50} onClick={add}>
                <Plus />
                新增自定义目标
              </button>
            </div>
          </div>
          <div className="setupFoot">
            {(error || (issue && (count > 0 || custom.some((g) => g.metric.trim())))) && (
              <p role="alert">{error || issue}</p>
            )}
            <div className="row between">
              <Button variant="ghost" disabled={busy} onClick={close}>
                暂时跳过
              </Button>
              <Button variant="default" disabled={!items.length || !!issue} busy={busy} onClick={create}>
                确定创建
              </Button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
