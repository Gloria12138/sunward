import { useState, useEffect } from 'react'
import { Shuffle, CalendarPlus, Clock3, Sprout, ArrowRight, Check } from 'lucide-react'
import { useApp } from './store'
import { Button } from './ui'
import { local, storage } from './account'
import { empty, goalNameKey } from '../shared/domain'
import { ideas, interests, pickIdea } from './ideas'

const key = () => storage('recent-ideas')
function recent() {
  try {
    const v = JSON.parse(local.getItem(key()) || '[]')
    if (Array.isArray(v)) return v.filter((x) => typeof x === 'string').slice(-24) as string[]
  } catch {
    /* Optional history */
  }
  return []
}
export default function Surprise() {
  const { data, save, busy, go } = useApp()
  const [topic, filter] = useState(''),
    [idea, set] = useState(() => pickIdea('', recent()))
  const [history, keep] = useState(() => [...recent(), idea.name].slice(-24))
  const [picked, choose] = useState('')
  const [error, warn] = useState('')
  const goals = data.goals.filter((g) => !g.archived)
  const defaultName = '生活小事'
  const fresh = goalNameKey(defaultName)
  const suggested =
    goals.find((g) => goalNameKey(g.name) === fresh) ??
    goals.find(
      (g) =>
        g.category === idea.category &&
        (idea.category === 3 ||
          /生活|日常|爱好|兴趣|新鲜|探索/.test(g.name) ||
          (idea.topic === '朋友家人' && /社交|关系|朋友|家人/.test(g.name))),
    )
  const target = goals.find((g) => g.id === picked) ?? suggested
  const existing = data.tasks.find(
    (t) =>
      !t.deleted &&
      !t.skipped &&
      t.day === data.today &&
      t.name === idea.name &&
      goals.some((g) => g.id === t.goal),
  )
  useEffect(() => {
    try {
      local.setItem(key(), JSON.stringify(history))
    } catch {
      /* Optional preference */
    }
  }, [history])
  function draw(next: string) {
    const item = pickIdea(next, history)
    const list = [...history, item.name].slice(-24)
    keep(list)
    set(item)
    filter(next)
    warn('')
  }
  async function join() {
    if (existing || busy) return
    const step = { name: idea.name, day: data.today, minutes: idea.minutes, next: idea.hint }
    const msg = '已加入今日任务 · ' + (target?.name ?? defaultName)
    try {
      if (target)
        await save('create', { items: [{ ...empty(data.today, target.category, target.id), ...step }] }, msg)
      else
        await save(
          'startGoal',
          { goal: { name: defaultName, category: 4, metric: '给日常生活留一些有趣的时间' }, steps: [step] },
          msg,
        )
    } catch (e) {
      warn((e as Error).message)
    }
  }
  return (
    <section className="surpriseLayout">
      <div className="blockCard boxIdea">
        <div className="paperGift" aria-hidden>
          <i />
          <b />
          <span>✦</span>
          <small>✧</small>
        </div>
        <div className="ideaBody" key={idea.name} aria-live="polite">
          <small>
            {idea.topic}
            <Clock3 />约 {idea.minutes} 分钟
          </small>
          <h2>{idea.name}</h2>
          <p>{idea.hint}</p>
        </div>
        <label>
          关联目标
          <select
            value={picked && goals.some((g) => g.id === picked) ? picked : ''}
            disabled={busy || !!existing}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">
              {existing
                ? goals.find((g) => g.id === existing.goal)?.name
                : suggested
                  ? '自动匹配 · ' + suggested.name
                  : '同时新建「' + defaultName + '」'}
            </option>
            {goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="row boxActions">
          <Button onClick={() => draw(topic)} disabled={busy}>
            <Shuffle />
            换一个
          </Button>
          {existing ? (
            <Button variant="default" onClick={() => go(0, existing.goal)}>
              <Check />
              已加入 · 查看
              <ArrowRight />
            </Button>
          ) : (
            <Button variant="default" busy={busy} onClick={join}>
              <CalendarPlus />
              加入今日任务
            </Button>
          )}
        </div>
      </div>
      <section className="blockCard interestPicker">
        <h2 className="row">
          <Sprout />
          想试试哪一类？
        </h2>
        <p>{ideas.length} 件低成本的小事，挑个兴趣再抽一次。</p>
        <div>
          {['', ...interests].map((t) => (
            <button key={t} disabled={busy} aria-pressed={topic === t} onClick={() => draw(t)}>
              {t || '全部兴趣'}
            </button>
          ))}
        </div>
      </section>
    </section>
  )
}
