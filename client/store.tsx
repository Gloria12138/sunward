import { useContext, createContext, useState, useRef, useEffect, useMemo } from 'react'
import { QueryClient, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  type Snapshot,
  type Task,
  type Goal,
  type Plan,
  type Draft,
  type Payload,
  payloads,
  groupByGoal,
  activeTasks,
  empty,
  today,
  timeNow,
} from '../shared/domain'
export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true }, mutations: { retry: false } },
})
import { key, space, account, storage, local, HttpError, connect } from './account'
import { demoRequest } from './demo'
import { label } from './model'
export { key, space, HttpError }
async function request(path: string, body?: unknown, opts: { id?: string; signal?: AbortSignal } = {}) {
  const id = opts.id || crypto.randomUUID()
  for (let attempt = 0; ; attempt++) {
    try {
      const value =
        space === 'demo' ? demoRequest(path, body, id) : await connect(path, body, { ...opts, id })
      return path === 'state' ? { ...value, ...(await label()) } : value
    } catch (e) {
      if (space === 'demo' || e instanceof HttpError || opts.signal?.aborted) throw e
      if (attempt) throw new HttpError('连接中断，输入已保留，请检查网络和服务后重试。')
    }
  }
}
import type { Extras, Job, Letter, Win } from '../shared/life'
export const routes = [
  'board',
  'plans',
  'growth',
  'backlog',
  'home',
  'more',
  'jobs',
  'letters',
  'wins',
  'relax',
  'skills',
  'benefits',
  'surprise',
  'mood',
  'resume',
]
function currentView() {
  const page = routes.indexOf(location.hash.slice(1))
  return page < 0 ? 4 : page
}
export type Sheet =
  | { type: 'timer'; id: string }
  | { type: 'win'; item?: Win }
  | { type: 'job'; item?: Job; schedule?: boolean; importing?: boolean }
  | { type: 'completeGoal'; goal: Goal }
  | { type: 'letter'; item?: Letter }
  | { type: 'task'; task: Task }
  | { type: 'create'; initial: Draft; status: number; jobId?: string }
  | { type: 'goal'; goal?: Goal }
  | { type: 'deleteGoal'; goal: Goal }
  | { type: 'plan'; plan: Plan }
  | { type: 'goalSetup' | 'auth' | 'prefs' | 'mobile' | 'review' }
type Kind = Exclude<keyof typeof payloads, 'chat'>
type Notice = { text: string; command?: string; taskId?: string }
function toolList(name: string): number[] {
  try {
    const saved: unknown = JSON.parse(local.getItem(storage(name)) || '[]')
    if (Array.isArray(saved)) return Array.from(new Set(saved.filter((n) => Number.isInteger(n))))
  } catch {
    /* A corrupted preference can be replaced on the next move. */
  }
  return []
}
export function useWorkspace() {
  const cache = useQueryClient()
  const query = useQuery<Snapshot & Extras>({
    queryKey: key,
    queryFn: ({ signal }) => request('state', undefined, { signal }),
    refetchInterval: 15000,
  })
  const data = query.data!
  const [view, setView] = useState(currentView),
    [anchor, setAnchor] = useState<string>()
  const groups = useMemo(() => (data ? groupByGoal(data) : new Map<string, Task[]>()), [data])
  const [pins, setPins] = useState(() => toolList('pinned-tools'))
  const [toolOrder, setToolOrder] = useState(() => toolList('tool-order'))
  function persistTools(name: string, items: number[]) {
    try {
      local.setItem(storage(name), JSON.stringify(items))
    } catch {
      notify('浏览器无法保存，排序设置仅本次有效')
    }
  }
  function reorderTools(ids: number[]) {
    const pinned = ids.filter((id) => pins.includes(id))
    setPins(pinned)
    setToolOrder(ids)
    persistTools('pinned-tools', pinned)
    persistTools('tool-order', ids)
  }
  function togglePin(id: number) {
    const next = pins.includes(id) ? pins.filter((n) => n !== id) : [...pins, id]
    setPins(next)
    persistTools('pinned-tools', next)
  }
  const [folds, setFolds] = useState(() => {
    const remembered = new Map<string, boolean>()
    try {
      const values = JSON.parse(local.getItem(storage('goal-visibility')) || '{}')
      for (const [id, open] of Object.entries(values)) {
        if (typeof open === 'boolean') remembered.set(id, open)
      }
    } catch {
      /* Ignore unavailable storage or a corrupted preference. */
    }
    return remembered
  })
  useEffect(() => {
    if (!folds.size) return
    try {
      local.setItem(storage('goal-visibility'), JSON.stringify(Object.fromEntries(folds)))
    } catch {
      /* Keep the current session usable when storage is unavailable. */
    }
  }, [folds])
  function expandGoal(id: string, open = true) {
    setFolds((prev) => (prev.get(id) === open ? prev : new Map(prev).set(id, open)))
  }
  const expanded = (id: string) => folds.get(id) ?? Boolean(groups.get(id)?.length)
  const activeGoal = data?.goals.some((g) => g.id === anchor && !g.archived) ? anchor : undefined
  const [sheet, setSheet] = useState<Sheet | null>(null),
    [chat, setChat] = useState(false),
    [quiet, setQuiet] = useState(false),
    [focus, setFocus] = useState(0)
  // Only inspect the first loaded snapshot. Polling and navigation must not reopen a skipped dialog.
  const checkedGoals = useRef(false)
  useEffect(() => {
    if (!data || checkedGoals.current) return
    checkedGoals.current = true
    if (space === 'home' && data.goals.every((g) => g.archived)) setSheet({ type: 'goalSetup' })
  }, [data])
  const [notice, show] = useState<Notice | null>(null),
    timer = useRef<number>(0)
  const [busy, setBusy] = useState(false)
  const writing = useRef(false)
  const notify = (text: string, command?: string, taskId?: string) => {
    clearTimeout(timer.current)
    show({ text, command, taskId })
    timer.current = window.setTimeout(() => show(null), 6500)
  }
  useEffect(() => {
    function onNavigate() {
      setView(currentView())
      setAnchor(undefined)
      setSheet(null)
      setChat(false)
      setQuiet(false)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onNavigate)
    return () => window.removeEventListener('hashchange', onNavigate)
  }, [])
  function go(page: number, goalId?: string, open = true) {
    if (currentView() !== page) history.pushState(null, '', '#' + routes[page])
    setView(page)
    if (goalId && open) expandGoal(goalId)
    setAnchor(goalId)
    requestAnimationFrame(() => {
      const group = goalId !== undefined && document.getElementById('goal-' + goalId)
      if (group)
        group.scrollIntoView({
          block: 'start',
          behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        })
      else window.scrollTo({ top: 0 })
    })
    setFocus(0)
    setQuiet(false)
    if (sheet?.type === 'mobile') setSheet(null)
  }
  function openStudio(target: { jobId?: string; materialId?: string }) {
    history.pushState({ studio: target }, '', '#resume')
    go(14)
  }
  function openSkillMap(jobId: string) {
    // Only the job ID travels with this history entry. Resolve it in the current account.
    history.pushState({ skillJob: jobId }, '', '#' + routes[10])
    go(10)
  }
  function create(status = 0, repeated = view === 1, goalId = activeGoal) {
    const goals = data.goals.filter((g) => !g.archived)
    const g =
      goals.find((g) => g.id === goalId) ??
      (repeated ? goals.find((g) => g.category === 3) : undefined) ??
      (goals.length === 1 ? goals[0] : undefined)
    const draft = empty(data.today, g?.category ?? (repeated ? 3 : 4), g?.id || '')
    if (repeated) draft.days = [1, 2, 3, 4, 5, 6, 7]
    setSheet({ type: 'create', initial: draft, status })
  }
  async function save<K extends Kind>(
    kind: K,
    body: Payload<K>,
    message: string,
    optimistic?: Task,
    id?: string,
  ) {
    if (writing.current) throw new HttpError('上一项正在保存，请稍候')
    writing.current = true
    setBusy(true)
    await cache.cancelQueries({ queryKey: key })
    const before = cache.getQueryData<Snapshot>(key)
    if (kind === 'orderGoals') {
      const { ids } = body as Payload<'orderGoals'>
      const positions = new Map(ids.map((id, i) => [id, i]))
      cache.setQueryData<Snapshot>(
        key,
        (v) =>
          v && {
            ...v,
            goals: [...v.goals].sort(
              (a, b) => (positions.get(a.id) ?? Infinity) - (positions.get(b.id) ?? Infinity),
            ),
          },
      )
    }
    if (optimistic)
      cache.setQueryData<Snapshot>(
        key,
        (v) => v && { ...v, tasks: [...v.tasks.filter((t) => t.id !== optimistic.id), optimistic] },
      )
    try {
      const res = await request(kind, body, { id })
      await cache.invalidateQueries({ queryKey: key })
      if (message)
        notify(
          message,
          kind !== 'undo' ? res.command : undefined,
          optimistic?.status === 2 ? optimistic.id : undefined,
        )
      return res
    } catch (e) {
      if (optimistic || kind === 'orderGoals') cache.setQueryData(key, before)
      if ((e as HttpError).status === 409) await cache.invalidateQueries({ queryKey: key })
      throw e
    } finally {
      writing.current = false
      setBusy(false)
    }
  }
  const attempt = (p: Promise<any>) =>
    p.catch((e) => {
      notify(e.message)
      return undefined
    })
  function move(t: Task, status: number, rank = Date.now()) {
    const updated = { ...t, status, rank, doneAt: status === 2 ? t.doneAt || new Date().toISOString() : '' }
    return attempt(
      save(
        'task',
        updated,
        status === t.status
          ? '顺序已更新'
          : status === 2
            ? '做完了，辛苦了。'
            : status === 1
              ? '已移至进行中'
              : '已移至待开始',
        updated,
      ),
    )
  }
  function edit(task: Task) {
    setSheet({ type: 'task', task })
  }
  function switchSpace() {
    if (!account.user) setSheet({ type: 'auth' })
    else {
      history.replaceState(null, '', space === 'home' ? '/?demo=1#home' : '/#home')
      location.reload()
    }
  }
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (
        !data ||
        sheet ||
        document.querySelector('[role=dialog]') ||
        chat ||
        e.isComposing ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        (e.target as HTMLElement)?.closest('input,textarea,select,[contenteditable]')
      )
        return
      if (e.key.toLowerCase() === 'n') {
        e.preventDefault()
        create()
      }
      if (e.key === '/') {
        e.preventDefault()
        setChat(true)
      }
    }
    document.addEventListener('keydown', handle)
    return () => document.removeEventListener('keydown', handle)
  })
  useEffect(() => {
    if (!data) return
    const remind = () => {
      if (document.hidden) return
      const now = timeNow()
      for (const t of activeTasks(data).filter(
        (t) => t.remind && t.day === today() && t.status !== 2 && !t.deleted && !t.skipped && t.remind <= now,
      )) {
        const tag = storage(t.id + t.remind + t.day)
        if (local.getItem(tag)) continue
        local.setItem(tag, 'seen')
        notify('到时间了 · ' + t.name, undefined, t.id)
        break
      }
    }
    remind()
    const id = window.setInterval(remind, 10000)
    return () => clearInterval(id)
  }, [data])
  return {
    data,
    query,
    view,
    go,
    openSkillMap,
    openStudio,
    sheet,
    setSheet,
    activeGoal,
    pins,
    togglePin,
    toolOrder,
    reorderTools,
    expanded,
    expandGoal,
    groups,
    chat,
    setChat,
    quiet,
    setQuiet,
    focus,
    setFocus,
    edit,
    move,
    notify,
    notice,
    show,
    save,
    busy,
    attempt,
    create,
    switchSpace,
  }
}
export const Store = createContext<ReturnType<typeof useWorkspace>>(null!)
export const useApp = () => useContext(Store)
export function useDraft<T>(name: string, initial: T) {
  const k = storage('draft:' + name)
  const [value, set] = useState<T>(() => {
    try {
      return JSON.parse(local.getItem(k) || 'null') || initial
    } catch {
      return initial
    }
  })
  const [dirty, setDirty] = useState(!!local.getItem(k))
  const change = (v: T) => {
    set(v)
    setDirty(true)
    try {
      local.setItem(k, JSON.stringify(v))
    } catch {}
  }
  const clear = () => {
    local.removeItem(k)
    setDirty(false)
    set(initial)
  }
  return { v: value, set: change, clear, dirty }
}
