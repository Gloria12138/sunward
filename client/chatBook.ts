import { useState } from 'react'
import type { GoalStep, Proposal } from '../shared/domain'
import { local, space, storage } from './account'
import type { Message } from './ChatMessage'
import { draftKeys, saveDraft } from './vault'

export const blank: Proposal = { id: '', items: [], message: '', engine: '' }

type Conversation = {
  id: string
  updated: number
  messages: Message[]
  proposal: Proposal
  selected: Set<GoalStep>
  service: string
  contextFrom: number
}
type Transient = {
  input: string
  warning: string
  waiting: string
  partial: string
}
export type Thread = Conversation & Transient

const prefix = () => storage('draft:chat:v1:')
const activeKey = () => storage('chat-active')
const steps = (p: Proposal) => p.goals?.flatMap((g) => g.steps) ?? []
const idle = { input: '', warning: '', waiting: '', partial: '' }
function fresh(): Thread {
  return {
    ...idle,
    id: crypto.randomUUID(),
    updated: Date.now(),
    messages: [],
    proposal: blank,
    selected: new Set(),
    service: '',
    contextFrom: 0,
  }
}

function restore() {
  const threads: Thread[] = []
  for (const key of draftKeys(prefix())) {
    try {
      const record = JSON.parse(local.getItem(key)!)
      if (key !== prefix() + record.id || !Array.isArray(record.messages) || record.messages.length % 2)
        continue
      const selected = new Set(steps(record.proposal).filter((_, i) => record.selected.includes(i)))
      threads.push({ ...record, ...idle, selected })
    } catch {
      // One bad record should not hide the rest of the account's history.
    }
  }
  threads.sort((a, b) => b.updated - a.updated)
  const id = local.getItem(activeKey())
  if (!threads.length || id === 'new') threads.unshift(fresh())
  return { threads, active: threads.find((t) => t.id === id)?.id ?? threads[0].id }
}

// Store only completed exchanges and the single actionable draft. Live output, model
// thoughts, copy-only previews, unsent input and credentials stay out of history.
function persist(t: Conversation) {
  const { id, updated, messages, selected, service, contextFrom, proposal } = t
  const { thought, ...draft } = proposal
  return saveDraft(
    prefix() + id,
    JSON.stringify({
      id,
      updated,
      service,
      contextFrom,
      messages: messages.map(({ text, engine }) => ({ text, engine })),
      proposal: draft,
      selected: steps(proposal).flatMap((step, i) => (selected.has(step) ? [i] : [])),
    }),
  )
}

export function useChatBook(notify: (message: string) => void) {
  const [{ threads, active }, setBook] = useState(restore)
  const current = threads.find((t) => t.id === active)!
  const storageError = () => notify('浏览器未能保存对话，请先复制需要保留的内容。')
  function remember(id: string) {
    try {
      local.setItem(activeKey(), id)
    } catch {
      storageError()
    }
  }
  // Each request captures its own thread ID, even if another thread opens mid-stream.
  function update(change: Partial<Transient> | ((t: Thread) => Partial<Transient>)) {
    setBook((book) => ({
      ...book,
      threads: book.threads.map((t) =>
        t.id === active ? { ...t, ...(typeof change === 'function' ? change(t) : change) } : t,
      ),
    }))
  }
  function commit(change: Partial<Conversation>, transient: Partial<Transient> = {}) {
    const record = { ...current, ...change, updated: Date.now() }
    setBook((book) => ({
      ...book,
      threads: book.threads.map((t) =>
        t.id === active ? { ...t, ...change, ...transient, updated: record.updated } : t,
      ),
    }))
    if (space === 'home') void persist(record).catch(storageError)
  }
  function open(id?: string) {
    const empty = fresh()
    setBook((book) => {
      const next = book.threads.find((t) => t.id === id) ?? empty
      const rest = book.threads.filter(
        (t) => t.id !== next.id && (t.messages.length || t.waiting || t.input.trim()),
      )
      return { threads: [next, ...rest], active: next.id }
    })
    remember(id ?? 'new')
  }
  function remove(id: string) {
    const next = threads.find((t) => t.id !== id) ?? fresh()
    setBook((book) => {
      const rest = book.threads.filter((t) => t.id !== id)
      return { threads: rest.length ? rest : [next], active: book.active === id ? next.id : book.active }
    })
    if (active === id) remember(next.messages.length || next.waiting ? next.id : 'new')
    if (space === 'home') local.removeItem(prefix() + id)
  }
  function begin(text: string) {
    remember(active)
    update({ input: '', waiting: text, partial: '', warning: '' })
  }
  return { current, threads, update, commit, begin, open, remove }
}
