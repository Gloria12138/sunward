import { useState } from 'react'
import { Check, MessageSquare, MessagesSquare, Search, Trash2 } from 'lucide-react'
import { space } from './account'
import { Button, IconButton } from './ui'
import type { Thread } from './chatBook'

const when = new Intl.DateTimeFormat('zh-CN', {
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

export function ChatHistory({
  threads,
  active,
  open,
  remove,
}: {
  threads: Thread[]
  active: string
  open: (id: string) => void
  remove: (id: string) => void
}) {
  const [filter, search] = useState('')
  const [deleting, confirm] = useState('')
  const query = filter.trim().toLowerCase()
  const entries = threads.filter((t) => t.messages.length || t.waiting || t.input.trim())
  const matches = entries
    .filter(
      (t) =>
        !query ||
        [
          t.input,
          t.waiting,
          ...t.messages.map((m) => m.text),
          ...t.proposal.items.map((d) => d.name),
          ...(t.proposal.goals?.map((g) => g.name) ?? []),
        ].some((text) => text.toLowerCase().includes(query)),
    )
    .sort((a, b) => b.updated - a.updated)
  return (
    <section className="chatHistory" aria-label="历史对话列表">
      <label className="historySearch">
        <Search />
        <input
          type="search"
          value={filter}
          placeholder="搜索历史对话"
          aria-label="搜索历史对话"
          onChange={(e) => {
            search(e.target.value)
            confirm('')
          }}
        />
      </label>
      <p className="hint">
        {space === 'home'
          ? '记录仅加密保存在此浏览器，清除站点数据后会丢失。'
          : '体验空间的对话仅本次有效，刷新后清空。'}
      </p>
      <div className="historyList">
        {!matches.length && (
          <div className="historyEmpty">
            <MessagesSquare />
            {entries.length ? '没有找到相关对话' : '还没有历史对话'}
          </div>
        )}
        {matches.map((t) => {
          const title = (t.messages[0]?.text || t.waiting || t.input).trim().replace(/\s+/g, ' ')
          const pending = t.proposal.goals?.length || t.proposal.items.length
          return (
            <div key={t.id} className="historyItem" data-active={active === t.id}>
              <button
                type="button"
                className="historyOpen"
                onClick={() => open(t.id)}
                aria-current={active === t.id ? 'true' : undefined}
                aria-label={'打开对话 ' + title}
              >
                <MessageSquare />
                <span>
                  <strong>{title}</strong>
                  <small>
                    {when.format(t.updated)}
                    <span>
                      {t.waiting
                        ? '正在回复'
                        : pending
                          ? pending + ' 项待确认'
                          : !t.messages.length
                            ? '未发送'
                            : t.messages.length / 2 + ' 轮对话'}
                    </span>
                    {active === t.id && <span>当前</span>}
                  </small>
                </span>
              </button>
              <IconButton label={'删除对话 ' + title} disabled={!!t.waiting} onClick={() => confirm(t.id)}>
                <Trash2 />
              </IconButton>
              {deleting === t.id && (
                <div className="historyConfirm row">
                  <small>删除记录和草稿？已创建的内容不受影响。</small>
                  <Button size="sm" variant="ghost" onClick={() => confirm('')}>
                    取消
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      remove(t.id)
                      confirm('')
                    }}
                  >
                    <Check />
                    确认删除
                  </Button>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
