import { useApp } from './store'
import { Button, Tag, Menu, Empty } from './ui'
import { activeTasks, frequencies, preview, type Task } from '../shared/domain'
import { ChevronRight, Pause, Play } from 'lucide-react'
export function Plans() {
  const { data, setSheet, attempt, save } = useApp()
  return (
    <>
      <div className="row between planHeader">
        <h3>定时任务 · {data.plans.length}</h3>
        <small>按北京时间自动生成</small>
      </div>
      {!data.plans.length && <Empty>还没有定时任务。点击「新建定时任务」，安排每天的散步或健身。</Empty>}
      <div className="planList">
        {data.plans.map((p) => {
          const ended = !preview(p, data.today, 1).length
          const goal = data.goals.find((g) => g.id === p.goal)
          return (
            <section className="paper plan" key={p.id}>
              <div className="row">
                <Tag n={p.category} />
                <div className="spacer" />
                {!ended && !goal?.archived && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      attempt(
                        save('plan', { ...p, paused: !p.paused }, p.paused ? '计划已恢复' : '后续计划已暂停'),
                      )
                    }
                  >
                    {p.paused ? <Play /> : <Pause />}
                    {p.paused ? '恢复' : '暂停'}
                  </Button>
                )}
                <Menu
                  label={'管理' + p.name}
                  items={[
                    ['编辑后续安排', () => setSheet({ type: 'plan', plan: p })],
                    [
                      '移除计划，保留已生成的卡片',
                      () => attempt(save('plan', { ...p, deleted: true }, '计划已移除')),
                    ],
                  ]}
                />
              </div>
              <button className="cardTitle" onClick={() => setSheet({ type: 'plan', plan: p })}>
                {p.name}
              </button>
              <div className="hint">
                {frequencies(p.days)} · {p.time || '时间不限'}
                {p.minutes ? ' · ' + p.minutes + ' 分钟' : ''}
              </div>
              <div className="hint">
                {p.generate} 自动生成{p.remind ? ' · ' + p.remind + ' 站内提醒' : ''}
              </div>
              <div className="scheduleDates">
                <span className="planGoal">{goal?.name}</span>
                <span className="spacer" />
                <span className={!p.paused && !ended ? 'enabledRule' : ''}>
                  {goal?.archived ? '目标已归档' : p.paused ? '已暂停' : ended ? '已结束' : '已启用'}
                </span>
              </div>
            </section>
          )
        })}
      </div>
    </>
  )
}
const visible = (t: Task) => !t.skipped && !t.deleted
export function pendingTasks(tasks: Task[], d: string) {
  return tasks.filter((t) => visible(t) && t.status !== 2 && !t.routine && t.day < d)
}
export function Backlog() {
  const { data, save, attempt, edit } = useApp()
  const tasks = activeTasks(data)
  const items = pendingTasks(tasks, data.today)
  const future = tasks
    .filter((t) => visible(t) && !t.routine && t.day > data.today)
    .sort((a, b) => a.day.localeCompare(b.day))
  const jobs = tasks
    .filter((t) => visible(t) && t.category === 0 && t.follow)
    .sort((a, b) => a.follow.localeCompare(b.follow))
  return (
    <>
      <div className="pageHeader">
        <div>
          <h2>给计划一点弹性</h2>
          <p>之前未完成的单次任务收在这里。重复任务不会累积。</p>
        </div>
      </div>
      {[items, future, jobs].map((list, k) => (
        <section key={k}>
          <h3 className="sectionHeading">
            {['待安排', '未来的单次任务', '求职跟进'][k]} · {list.length}
          </h3>
          {!list.length && (
            <Empty>
              {
                [
                  '暂时没有需要重新安排的事。',
                  '可以给未来的自己留一件小事。',
                  '在求职任务详情里添加跟进日期。',
                ][k]
              }
            </Empty>
          )}
          {list.map((t) => (
            <div key={t.id} className="paper row wrap">
              <Tag n={t.category} />
              <button className="inlineTitle" onClick={() => edit(t)}>
                {t.name}
              </button>
              <small>{k === 2 ? t.follow : t.day}</small>
              <div className="spacer" />
              {k === 0 && (
                <Button
                  size="sm"
                  onClick={() => attempt(save('task', { ...t, day: data.today }, '已加入今天'))}
                >
                  今天继续
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => edit(t)}>
                详情 <ChevronRight />
              </Button>
            </div>
          ))}
        </section>
      ))}
      {data.tasks.some((t) => t.skipped && !t.deleted) && (
        <>
          <h3 className="sectionHeading">已跳过的日常</h3>
          {data.tasks
            .filter((t) => t.skipped && !t.deleted)
            .slice()
            .reverse()
            .map((t) => (
              <div className="row paper between" key={t.id}>
                {t.name} · {t.day}
                <Button
                  size="sm"
                  onClick={() => attempt(save('task', { ...t, skipped: false }, '已恢复到原日期'))}
                >
                  恢复
                </Button>
              </div>
            ))}
        </>
      )}
    </>
  )
}
