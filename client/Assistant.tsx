import { ChatHistory } from './ChatHistory'
import { blank, useChatBook } from './chatBook'
import { GoalPreview } from './GoalPreview'
import { ChatMessage, CopyButton, copyText, previewText, Thought } from './ChatMessage'
import AISettingsButton from './AISettings'
import { useState, useRef, useEffect, type ReactNode } from 'react'
import { ask } from './model'
import { account, connect } from './account'
import { HttpError, useApp } from './store'
import {
  goalBatchIssue,
  fallbackNote,
  type GoalStep,
  type Proposal,
  type Draft,
  frequencies,
  preview,
  dateLabel,
} from '../shared/domain'
import { Button, IconButton, Tag } from './ui'
import { Schedule } from './Editors'
import {
  Sparkles,
  X,
  ArrowUp,
  ChevronRight,
  Brain,
  CircleAlert,
  Pencil,
  Trash2,
  Check,
  SquarePen,
  History,
  ArrowLeft,
  LoaderCircle,
  ShieldCheck,
} from 'lucide-react'
const examples = [
  '帮我创建几个目标：创业项目、健康（每天散步30分钟）、学习',
  '从明天起，每天晚上七点健身一小时',
  '明天下午三点改简历 30 分钟',
  '每天早上散步半小时，周一三五学习 Java 一小时',
]
export default function Assistant({ children }: { children: ReactNode }) {
  const { chat, setChat, data, save, go, expandGoal, busy, notify } = useApp()
  const { current, threads, update, commit, begin, open, remove } = useChatBook(notify)
  const { messages, proposal, selected, input: sentence, partial, warning, waiting } = current
  const thinking = !!waiting
  const [historyOpen, showHistory] = useState(false)
  const [editing, edit] = useState(-1),
    [draft, set] = useState<Draft>()
  const warn = (warning: string) => update({ warning })
  const shared = data.model.startsWith('向晴免费 AI')
  const [mode, setMode] = useState<{ revision: string; enabled: boolean }>()
  const available = data.model !== '本地规则' && !data.model.startsWith('免费 · 本地模型')
  const showThought = available && (mode?.revision === data.aiRevision ? mode.enabled : shared)
  const service = account.providers.find((p) => p.id === 'public')
  const [quota, setQuota] = useState('')
  useEffect(() => {
    if (!chat || !shared || thinking) return
    let valid = true
    connect('public-quota')
      .then((v) => {
        if (valid)
          setQuota(
            v.unlimited
              ? '内测账号 · 不限个人次数'
              : '今日剩余 ' + v.dayLeft + '/' + v.daily + ' 次 · 北京时间零点重置',
          )
      })
      .catch(() => {
        if (valid) setQuota('')
      })
    return () => {
      valid = false
    }
  }, [chat, shared, thinking])
  const ref = useRef<HTMLTextAreaElement>(null),
    end = useRef<HTMLDivElement>(null)
  const composing = useRef(false)
  const requests = useRef(new Map<string, AbortController>())
  useEffect(
    () => () => {
      for (const c of requests.current.values()) c.abort()
    },
    [],
  )
  const drafts = proposal.items
  const goals = proposal.goals ?? []
  const currentMessages = messages.map((m, i) =>
    !thinking && i === messages.length - 1 && proposal.id && m.engine === proposal.engine
      ? { ...m, preview: previewText(proposal, data.goals) }
      : m,
  )
  if (waiting) currentMessages.push({ text: waiting })
  const suggestions = goals.flatMap((g) => g.steps)
  const chosen = suggestions.filter((step) => selected.has(step))
  const batch = goals.map(({ steps, ...g }) => ({ ...g, steps: steps.filter((step) => selected.has(step)) }))
  const issue = goalBatchIssue(batch, data.goals)
  const replyStart = useRef<HTMLDivElement>(null)
  function updateGoals(next: typeof goals) {
    const kept = new Set(next.flatMap((g) => g.steps).filter((step) => selected.has(step)))
    commit({ proposal: next.length ? { ...proposal, goals: next } : blank, selected: kept }, { warning: '' })
  }
  function choose(selected: Set<GoalStep>) {
    commit({ selected }, { warning: '' })
  }
  const goalFor = (d: Draft) =>
    data.goals.find((g) => !g.archived && g.id === d.goal && g.category === d.category)
  const draftGoals = drafts.map(goalFor)
  const missingCount = draftGoals.filter((goal) => !goal).length
  const firstMissing = draftGoals.findIndex((goal) => !goal)
  const firstBinding = useRef<HTMLButtonElement>(null)
  const returnFromBinding = useRef(false)
  function locateMissing() {
    const button = firstBinding.current
    button?.focus({ preventScroll: true })
    button?.scrollIntoView({ block: 'center' })
  }
  useEffect(() => {
    if (!chat || historyOpen || editing >= 0) return
    if (returnFromBinding.current) {
      returnFromBinding.current = false
      if (firstBinding.current) return locateMissing()
      end.current?.scrollIntoView({ block: 'nearest' })
      return
    }
    if (!drafts.length || !matchMedia('(pointer: coarse)').matches)
      ref.current?.focus({ preventScroll: true })
    if ((goals.length || proposal.thought) && !thinking)
      replyStart.current?.scrollIntoView({ block: 'start' })
    else end.current?.scrollIntoView({ block: 'nearest' })
  }, [chat, current.id, historyOpen, proposal.id, messages.length, editing, thinking])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (chat && e.key === 'Escape' && !document.querySelector('[role=dialog]')) {
        if (historyOpen) showHistory(false)
        else if (editing >= 0) edit(-1)
        else setChat(false)
      }
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [chat, editing, historyOpen])
  async function send(q: string) {
    const text = q.trim()
    if (!text || thinking || busy || requests.current.has(current.id)) return
    const c = new AbortController()
    requests.current.set(current.id, c)
    begin(text)
    const service = JSON.stringify([data.model, data.aiRevision])
    const contextFrom = current.service === service ? current.contextFrom : messages.length
    const history = messages
      .slice(contextFrom)
      .slice(-6)
      .map((m) => m.text)
    try {
      const answer: Proposal = await ask(
        { text, items: drafts, history, revision: data.aiRevision },
        data.goals,
        c.signal,
        showThought
          ? (delta) => {
              if (!c.signal.aborted) update((t) => ({ partial: delta ? t.partial + delta : '' }))
            }
          : undefined,
      )
      if (c.signal.aborted) return
      commit(
        {
          service,
          contextFrom,
          proposal: answer,
          selected: new Set(),
          messages: [
            ...messages,
            { text },
            { text: answer.message, engine: answer.engine, thought: answer.thought, requested: showThought },
          ],
        },
        { partial: '', waiting: '' },
      )
    } catch (e) {
      if (c.signal.aborted) return
      const warning =
        e instanceof HttpError && e.status === 429
          ? '已超出限制'
          : e instanceof HttpError && e.status === 409
            ? e.message
            : '暂时没有收到回复，原句已保留。可以重试或手动创建。'
      update((t) => ({ waiting: '', partial: '', warning, input: t.input || text }))
    } finally {
      requests.current.delete(current.id)
    }
  }
  function revise(items: Draft[]) {
    commit({ proposal: items.length ? { ...proposal, items } : blank }, { warning: '' })
    edit(-1)
  }
  function confirmed(text: string) {
    commit(
      { messages: [...messages.slice(0, -1), { text }], proposal: blank, selected: new Set() },
      { warning: '' },
    )
  }
  async function confirmItems(allowSimilar = false) {
    warn('')
    try {
      if (goals.length) {
        if (issue) throw new Error(issue)
        const message =
          '已创建 ' + goals.length + ' 个目标' + (chosen.length ? '和 ' + chosen.length + ' 项安排' : '')
        const result = await save(
          'createGoals',
          { items: batch, allowSimilar },
          message,
          undefined,
          proposal.id,
        )
        go(0, result.ids[0])
        confirmed(message + '，可在目标看板查看。')
        return
      }
      if (missingCount) {
        locateMissing()
        return
      }
      await save(
        'create',
        { items: drafts, allowSimilar },
        '已创建 ' + drafts.length + ' 项安排',
        undefined,
        proposal.id,
      )
      const hasPlans = drafts.some((d) => d.days.length)
      for (const draft of drafts) expandGoal(draft.goal)
      if (hasPlans) go(1)
      else go(0, drafts[0].goal)
      const tasks = drafts.filter((d) => !d.days.length).length
      const plans = drafts.length - tasks
      const count = [tasks && tasks + ' 项任务', plans && plans + ' 项定时任务'].filter(Boolean).join('和')
      const target = draftGoals.every((g) => g?.id === draftGoals[0]?.id) ? draftGoals[0]?.name : ''
      confirmed('已' + (target ? '在「' + target + '」下' : '') + '创建 ' + count + '。')
    } catch (e) {
      warn((e as Error).message)
    }
  }
  function switchThread(id?: string) {
    composing.current = false
    returnFromBinding.current = false
    edit(-1)
    set(undefined)
    open(id)
    showHistory(false)
  }
  if (!chat) return null
  return (
    <>
      <button
        type="button"
        aria-label="收起对话"
        className="chatBackdrop"
        onClick={() => {
          showHistory(false)
          setChat(false)
        }}
      />
      <aside className="chatPanel" aria-label="向晴 AI 助手">
        <div className="panelHead assistantHead">
          {historyOpen ? (
            <IconButton label="返回对话" onClick={() => showHistory(false)}>
              <ArrowLeft />
            </IconButton>
          ) : null}
          <h2>
            {!historyOpen && <Sparkles />} {historyOpen ? '历史对话' : 'AI 助手'}
          </h2>
          <div className="spacer" />
          {editing < 0 && (
            <>
              {!historyOpen && !!currentMessages.length && (
                <CopyButton
                  label="复制全部对话"
                  text={currentMessages.map((m, i) => (i % 2 ? '向晴　' : '我　') + copyText(m)).join('\n\n')}
                />
              )}
              {!historyOpen && (
                <IconButton label="历史对话" disabled={busy} onClick={() => showHistory(true)}>
                  <History />
                </IconButton>
              )}
              <Button
                className="newChat"
                size="sm"
                variant="quiet"
                disabled={busy}
                onClick={() => switchThread()}
              >
                <SquarePen />
                新对话
              </Button>
            </>
          )}
          <IconButton
            onClick={() => {
              showHistory(false)
              setChat(false)
            }}
            label="收起 AI 助手"
          >
            <X />
          </IconButton>
        </div>
        {children}
        {historyOpen ? (
          <ChatHistory active={current.id} threads={threads} open={switchThread} remove={remove} />
        ) : editing >= 0 && draft ? (
          <form
            className="sheetForm"
            onSubmit={(e) => {
              e.preventDefault()
              returnFromBinding.current = !draftGoals[editing]
              revise(drafts.map((x, i) => (i === editing ? draft : x)))
            }}
          >
            <div className="panelContent">
              <strong>调整第 {editing + 1} 项</strong>
              <Schedule v={draft} set={set} focusGoal={!draftGoals[editing]} />
            </div>
            <div className="panelHead">
              <Button onClick={() => edit(-1)}>取消</Button>
              <Button variant="default" type="submit">
                更新预览
              </Button>
            </div>
          </form>
        ) : (
          <>
            <div className="thread" key={current.id}>
              <div className="aiLabel">
                <ShieldCheck />
                <span>{data.model}</span>
                <div className="spacer" />
                <AISettingsButton compact />
              </div>
              {!currentMessages.length && (
                <div className="bubble answer">
                  想创建目标，还是安排任务？一次可以说好几件事，确认后才会保存。
                </div>
              )}
              {shared && quota && (
                <div className="hint mb-2" role="status">
                  {quota}
                </div>
              )}
              {!currentMessages.length && (
                <div className="exampleList">
                  {examples.map((x) => (
                    <button key={x} onClick={() => send(x)}>
                      {x}
                      <ChevronRight />
                    </button>
                  ))}
                </div>
              )}
              {currentMessages.map((m, i) => (
                <div
                  key={i}
                  ref={i === messages.length - 1 && proposal.thought && !thinking ? replyStart : null}
                >
                  <ChatMessage message={m} mine={i % 2 === 0} />
                </div>
              ))}
              {!proposal.thought && <div ref={replyStart} />}
              {thinking &&
                (partial ? (
                  <Thought text={partial} live />
                ) : (
                  <div className="row hint" role="status">
                    <LoaderCircle className="animate-spin" />
                    正在整理你的话…
                  </div>
                ))}
              {!thinking && !!goals.length && (
                <GoalPreview
                  goals={goals}
                  change={updateGoals}
                  selected={selected}
                  choose={choose}
                  busy={busy}
                />
              )}
              {!thinking &&
                drafts.map((v, i) => (
                  <div className={draftGoals[i] ? 'aiDraft' : 'aiDraft missingGoal'} key={i}>
                    <div className="row">
                      <Tag n={v.category} />
                      <div className="spacer" />
                      <IconButton
                        label="编辑这项"
                        disabled={busy}
                        onClick={() => {
                          set(v)
                          edit(i)
                        }}
                      >
                        <Pencil />
                      </IconButton>
                      <IconButton
                        label="移除这项"
                        disabled={busy}
                        onClick={() => revise(drafts.filter((_, k) => k !== i))}
                      >
                        <Trash2 />
                      </IconButton>
                    </div>
                    <strong id={'draft-title-' + i}>{v.name}</strong>
                    <div className="hint">
                      {dateLabel(v.day)}
                      {v.days.length ? '起' : ''} · {frequencies(v.days)} · {v.time || '时间不限'}
                      {v.minutes ? ' · ' + v.minutes + ' 分钟' : ''}
                    </div>
                    <div className="hint">
                      {draftGoals[i] && draftGoals[i]?.name + ' · '}
                      {v.days.length ? v.generate + ' 生成 · ' : ''}
                      {v.remind ? '站内提醒 ' + v.remind : '未设提醒'}
                    </div>
                    {!draftGoals[i] && (
                      <div className="draftBinding row between wrap">
                        <span id={'draft-error-' + i}>
                          <CircleAlert aria-hidden="true" />
                          请先绑定目标
                        </span>
                        <button
                          type="button"
                          className="bindGoal"
                          disabled={busy}
                          ref={i === firstMissing ? firstBinding : null}
                          aria-describedby={'draft-title-' + i + ' draft-error-' + i}
                          onClick={() => {
                            set({ ...v, goal: '' })
                            edit(i)
                          }}
                        >
                          选择或新建目标
                        </button>
                      </div>
                    )}
                    {!!v.days.length && (
                      <div className="hint">
                        近期　
                        {preview(v, data.today)
                          .map((x) => x.slice(5).replace('-', '/'))
                          .join('、') || '无'}
                      </div>
                    )}
                    {v.next && <div className="aiStep">第一步　{v.next}</div>}
                  </div>
                ))}
              {!goals.length && warning && (
                <div className={warning === '已超出限制' ? 'bubble answer' : 'warning'} role="alert">
                  {warning}
                </div>
              )}
              <div ref={end} />
            </div>
            <div className="composer">
              {goals.length > 0 && !thinking && (
                <>
                  {suggestions.length > 0 && (
                    <label className="goalOptions">
                      <input
                        type="checkbox"
                        checked={chosen.length === suggestions.length}
                        disabled={busy}
                        onChange={(e) => choose(new Set(e.target.checked ? suggestions : []))}
                      />
                      同时创建全部安排
                      <span className="hint">
                        {chosen.length
                          ? '已选 ' + chosen.length + ' / ' + suggestions.length + ' 项'
                          : '当前只建目标'}
                      </span>
                    </label>
                  )}
                  {(issue || warning) && (
                    <div role="alert" className="warning">
                      {issue || warning}
                    </div>
                  )}
                  <div className="row between">
                    <Button variant="ghost" size="sm" disabled={busy} onClick={() => updateGoals([])}>
                      放弃草稿
                    </Button>
                    <Button
                      busy={busy}
                      disabled={!!issue}
                      variant="default"
                      onClick={() => confirmItems(warning.startsWith('已有相似安排'))}
                    >
                      <Check />
                      {warning.startsWith('已有相似安排')
                        ? '仍然创建'
                        : '确认创建 ' + goals.length + ' 个目标'}
                    </Button>
                  </div>
                </>
              )}
              {!thinking && missingCount > 0 && (
                <div className="draftSummary row between">
                  <span role="status">
                    <CircleAlert aria-hidden="true" />
                    还有 {missingCount} 项未绑定目标
                  </span>
                  <button type="button" onClick={locateMissing}>
                    定位第 {firstMissing + 1} 项
                  </button>
                </div>
              )}
              {!thinking && !!drafts.length && (
                <div className="row between">
                  <Button variant="ghost" size="sm" disabled={busy} onClick={() => revise([])}>
                    放弃草稿
                  </Button>
                  <Button
                    busy={busy}
                    variant="default"
                    onClick={() => confirmItems(warning.startsWith('已有相似安排'))}
                  >
                    <Check />
                    {warning.startsWith('已有相似安排') ? '仍然创建' : '确认创建 ' + drafts.length + ' 项'}
                  </Button>
                </div>
              )}
              {!goals.length && (
                <>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      if (!composing.current) send(sentence)
                    }}
                  >
                    <textarea
                      ref={ref}
                      rows={2}
                      maxLength={1000}
                      placeholder={drafts.length ? '继续调整，例如“健身改成周一三五”' : '告诉我想做的事…'}
                      value={sentence}
                      aria-label="输入消息"
                      enterKeyHint="send"
                      onChange={(e) => update({ input: e.target.value })}
                      onCompositionStart={() => {
                        composing.current = true
                      }}
                      onCompositionEnd={() => {
                        composing.current = false
                      }}
                      onBlur={() => {
                        composing.current = false
                      }}
                      onKeyDown={(e) => {
                        if (
                          e.key !== 'Enter' ||
                          e.shiftKey ||
                          composing.current ||
                          e.nativeEvent.isComposing ||
                          e.nativeEvent.keyCode === 229
                        )
                          return
                        e.preventDefault()
                        if (!e.repeat) e.currentTarget.form?.requestSubmit()
                      }}
                    />
                    {available && (
                      <button
                        type="button"
                        className="thinkingMode"
                        aria-pressed={showThought}
                        disabled={thinking}
                        onClick={() => setMode({ revision: data.aiRevision, enabled: !showThought })}
                      >
                        <Brain /> 深度思考
                      </button>
                    )}
                    <span className="enterHint">Enter 发送 · Shift + Enter 换行</span>
                    <IconButton
                      variant="default"
                      disabled={!sentence.trim() || thinking || busy}
                      type="submit"
                      label="发送"
                    >
                      <ArrowUp />
                    </IconButton>
                  </form>
                  <small>
                    {showThought ? '思考可能增加耗时和用量。' : '请核对日期与时间。'}
                    {shared
                      ? '消息和草稿标题经向晴发送至智谱' + fallbackNote(service) + '。'
                      : data.model !== '本地规则'
                        ? '消息与待确认任务名称会发给所选服务。'
                        : '当前使用本地规则，不调用外部模型。'}
                  </small>
                </>
              )}
            </div>
          </>
        )}
      </aside>
    </>
  )
}
