import { useEffect, useRef } from 'react'
import { Brain, ChevronDown, Copy, LoaderCircle } from 'lucide-react'
import { frequencies, type Goal, type Proposal } from '../shared/domain'
import { IconButton } from './ui'
import { useApp } from './store'

export type Message = {
  text: string
  engine?: string
  thought?: string
  requested?: boolean
  preview?: string
}

// Keep copyable previews separate from the messages sent back to the model.
export function previewText(answer: Proposal, goals: Goal[]) {
  if (answer.goals?.length)
    return answer.goals.map((g, i) => `${i + 1}. ${g.name}${g.metric ? ' · ' + g.metric : ''}`).join('\n')
  return answer.items
    .map((item, i) => {
      const goal = goals.find((g) => g.id === item.goal && !g.archived && g.category === item.category)
      return [
        `${i + 1}. ${item.name}`,
        [
          goal?.name || '未绑定目标',
          item.day,
          frequencies(item.days),
          item.time,
          item.minutes && item.minutes + ' 分钟',
          item.remind && '提醒 ' + item.remind,
        ]
          .filter(Boolean)
          .join(' · '),
        item.next && '第一步　' + item.next,
      ]
        .filter(Boolean)
        .join('\n')
    })
    .join('\n')
}

export function copyText(m: Message) {
  return [m.text, m.preview].filter(Boolean).join('\n')
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const { notify } = useApp()
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const area = document.createElement('textarea')
      area.value = text
      area.readOnly = true
      area.style.cssText = 'position:fixed;left:-9999px;top:0'
      const active = document.activeElement
      document.body.append(area)
      try {
        area.select()
        if (!document.execCommand('copy')) throw Error()
      } catch {
        notify('复制失败，请选中文字手动复制')
        return
      } finally {
        area.remove()
        if (active instanceof HTMLElement) active.focus({ preventScroll: true })
      }
    }
    notify('已复制')
  }
  return (
    <IconButton label={label} onClick={copy}>
      <Copy />
    </IconButton>
  )
}

export function Thought({ text, live = false }: { text: string; live?: boolean }) {
  const pane = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  useEffect(() => {
    const element = pane.current
    if (!live || !element) return
    const observer = new ResizeObserver(() => {
      if (follow.current) element.scrollIntoView({ block: 'nearest' })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [live])
  useEffect(() => {
    if (live && follow.current && pane.current) pane.current.scrollTop = pane.current.scrollHeight
  }, [text, live])
  return (
    <div className="thoughtBox">
      <details open>
        <summary>
          {live ? <LoaderCircle className="animate-spin" /> : <Brain />}
          {live ? '正在思考…' : '模型思考过程'}
          <ChevronDown className="foldThought" />
        </summary>
        <div
          ref={pane}
          className="thoughtText"
          tabIndex={0}
          onScroll={(e) => {
            const el = e.currentTarget
            follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24
          }}
        >
          {text}
        </div>
      </details>
      {!live && <CopyButton label="复制思考过程" text={text} />}
    </div>
  )
}

export function ChatMessage({ message: m, mine }: { message: Message; mine: boolean }) {
  return (
    <div className="chatMessage">
      {m.thought ? (
        <Thought text={m.thought} />
      ) : m.requested && m.engine && !m.engine.includes('本地规则') ? (
        <p className="hint mb-2">本次模型未返回思考内容</p>
      ) : null}
      <div className={'bubble ' + (mine ? 'mine' : 'answer')}>{m.text}</div>
      <div className={'messageActions row' + (mine ? ' myActions' : '')}>
        {m.engine && <span className="hint">本次处理 · {m.engine}</span>}
        <CopyButton label={mine ? '复制我的消息' : '复制回复'} text={copyText(m)} />
      </div>
    </div>
  )
}
