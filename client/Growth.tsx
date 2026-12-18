import { useMemo, useState } from 'react'
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Leaf,
  Download,
  FileText,
  Timer,
  Star,
  RotateCcw,
} from 'lucide-react'
import { labels, prompts, columns, date, offset, type Task } from '../shared/domain'
import { duration, stageOf, treeNames, type Win } from '../shared/life'
import { outcomeDay, periods, nextPeriod, rangeFor, spanLabel, recorded } from '../shared/growth'
import { useApp } from './store'
import { Button, Tag, Sheet, IconButton, Empty } from './ui'
import { download } from './Editors'
import { Tree, treeStats } from './Tree'

type Row = {
  id: string
  name: string
  day: string
  cat: number
  body: string
  task?: Task
  win?: Win
  focus?: number
  main?: boolean
}
function reportText(r: Row) {
  const t = r.task
  const lines = [
    '## ' + r.name,
    '- ' +
      r.day +
      ' · ' +
      (r.win ? '微小成就' : labels[r.cat]) +
      (r.focus ? ' · 专注 ' + duration(r.focus) : ''),
  ]
  if (t && r.main) {
    lines.push('- ' + columns[t.status] + (t.real != null ? ' · ' + t.real + ' 分钟' : ''))
    if (t.total) lines.push('- 完成 ' + t.count + ' / ' + t.total + ' 项')
    ;[t.first, t.second, t.next].forEach((s, i) => {
      if (s) lines.push('- ' + prompts[t.category][i] + '　' + s)
    })
    if (t.link) lines.push('- ' + t.link)
  } else if (r.body) lines.push('- ' + r.body)
  return lines.join('\n')
}
export function Journal() {
  const { data, edit, setSheet, openStudio } = useApp()
  const [mode, setMode] = useState(1),
    [cursor, point] = useState(''),
    [first, from] = useState(offset(data.today, -6)),
    [last, to] = useState(data.today)
  const [cat, select] = useState(-1),
    [limit, more] = useState(24)
  const [review, write] = useState<string | null>(null),
    [chosen, pick] = useState<string[]>([])
  const anchor = cursor || data.today
  const { start, end } = rangeFor(mode, anchor, first, last)
  const valid = mode !== 6 || !!(start && end && start <= end && date(start).isValid && date(end).isValid)
  const caption = spanLabel(start, end)
  const reportName = ['日报', '周报', '月报', '季报', '年报', '成长报告', '成长报告'][mode]
  const all = useMemo(() => {
    const rows: Row[] = []
    const tasks = data.tasks.filter(recorded)
    const byId = new Map(tasks.map((t) => [t.id, t]))
    const logs = new Set(data.sessions.map((s) => s.task + '|' + s.day + '|' + s.note))
    for (const t of tasks) {
      const day = outcomeDay(t)
      if (t.status === 2 || t.first || t.second || t.count || t.real != null || t.link || t.reported)
        rows.push({
          id: t.id,
          name: t.name,
          day,
          cat: t.category,
          main: true,
          task: t,
          body: t.first || t.second || (t.real ? '实际投入 ' + t.real + ' 分钟' : ''),
        })
      t.entries.forEach((entry, i) => {
        const d = date(entry.at).toISODate() || day
        if (!logs.has(t.id + '|' + d + '|' + entry.note))
          rows.push({
            id: 'step-' + i + t.id,
            name: t.name,
            task: t,
            cat: t.category,
            day: d,
            body: entry.note,
          })
      })
    }
    for (const w of data.wins)
      rows.push({ id: 'win-' + w.id, name: w.title, win: w, cat: 5, day: w.day, body: w.body })
    for (const s of data.sessions)
      rows.push({
        id: 'focus-' + s.id,
        name: s.name,
        focus: s.seconds,
        task: byId.get(s.task),
        cat: s.category,
        day: s.day,
        body: s.note,
      })
    return rows.sort((a, b) => b.day.localeCompare(a.day))
  }, [data.tasks, data.sessions, data.wins])
  const rows = all.filter((r) => valid && (mode === 5 || (r.day >= start && r.day <= end)))
  const picked = rows.filter((r) => cat === -1 || (cat === 6 ? r.focus : r.cat === cat))
  const tasks = picked.flatMap((r) => (r.main && r.task ? [r.task] : []))
  const tree = treeStats(data)
  const { count } = tree
  const stage = stageOf(count)
  const next = [1, 5, 15, 35, 75][stage]
  const totalFocus = picked.reduce((n, x) => n + (x.focus || 0), 0)
  const generate = (ids: string[]) => {
    const wanted = new Set(ids)
    return (
      '# 向晴 · ' +
      reportName +
      '　' +
      caption +
      '\n\n' +
      picked
        .filter((r) => wanted.has(r.id))
        .map(reportText)
        .join('\n\n') +
      '\n\n## 接下来想继续的事\n\n'
    )
  }
  const reset = () => {
    more(24)
  }
  function change(m: number) {
    if (m === 6 && mode !== 6) {
      from(start || all.at(-1)?.day || data.today)
      to(end || data.today)
    }
    setMode(m)
    reset()
  }
  function step(by: number) {
    const target = nextPeriod(mode, anchor, by)
    point(target)
    reset()
  }
  function open() {
    let ids = picked.filter((r) => [1, 2].includes(r.cat)).map((r) => r.id)
    if (cat !== -1) ids = picked.map((r) => r.id)
    pick(ids)
    write(generate(ids))
  }
  return (
    <>
      <section className="growthBanner blockCard">
        <div className="treeScene">
          <Tree {...tree} />
        </div>
        <div className="treeText">
          <div className="row">
            <Leaf />
            我的成长树 <span className="tinyPill">{treeNames[stage]}期</span>
          </div>
          <h2>{count ? '已经收获了 ' + count + ' 份成长' : '第一片新叶，从今天开始'}</h2>
          <p>
            累计完成 {count - data.wins.length} 件任务，记下 {data.wins.length} 个微小成就。
          </p>
          {next ? (
            <>
              <progress max={next} value={count} />
              <small>
                还有 {next - count} 份收获，就到「{treeNames[stage + 1]}」期
              </small>
            </>
          ) : (
            <small>树上结满了果实。每一步，都值得珍惜。</small>
          )}
        </div>
        <div className="treeAside">
          <strong>每一份收获都算数</strong>
          <p>做完任务，或记下一件值得肯定的小事，树都会长大一点。休息时，它会等你。</p>
          <button className="textBtn" onClick={() => setSheet({ type: 'win' })}>
            <Star />
            记下微小成就
          </button>
        </div>
      </section>
      <div className="growToolbar row between wrap">
        <div className="filterRow periodSwitch">
          {periods.map((x, i) => (
            <button key={x} aria-pressed={mode === i} onClick={() => change(i)}>
              {x}
            </button>
          ))}
        </div>
        <Button size="sm" disabled={!picked.length} onClick={open}>
          <FileText />
          整理{reportName}
        </Button>
      </div>
      <div className="periodNav row wrap">
        {mode < 5 && (
          <IconButton label={'上一' + periods[mode]} onClick={() => step(-1)}>
            <ChevronLeft />
          </IconButton>
        )}
        {mode === 6 ? (
          <>
            <input
              aria-label="起始日期"
              type="date"
              value={first}
              min="2000-01-01"
              max="2099-12-31"
              onChange={(e) => {
                from(e.target.value)
                reset()
              }}
            />
            <span>至</span>
            <input
              aria-label="结束日期"
              type="date"
              value={last}
              min="2000-01-01"
              max="2099-12-31"
              onChange={(e) => {
                to(e.target.value)
                reset()
              }}
            />
            <div className="row dateShortcuts">
              {[7, 30, 90, 365].map((n) => (
                <button
                  key={n}
                  className="textBtn"
                  onClick={() => {
                    from(offset(data.today, 1 - n))
                    to(data.today)
                    reset()
                  }}
                >
                  近 {n} 天
                </button>
              ))}
            </div>
          </>
        ) : (
          <strong>{caption}</strong>
        )}
        {mode < 5 && (
          <>
            <IconButton label={'下一' + periods[mode]} onClick={() => step(1)}>
              <ChevronRight />
            </IconButton>
            {cursor && (
              <button
                className="textBtn"
                onClick={() => {
                  point('')
                  reset()
                }}
              >
                <RotateCcw />
                回到本期
              </button>
            )}
          </>
        )}
      </div>
      {!valid ? (
        <p role="alert" className="warning">
          请填写有效日期，结束日期不能早于起始日期。
        </p>
      ) : (
        <>
          <div className="growthStats blockCard">
            {['完成任务', '学习交付', '健康活动', '专注时间', '微小成就'].map((x, i) => (
              <div key={x}>
                <small>{x}</small>
                <strong>
                  {
                    [
                      tasks.filter((t) => t.status === 2).length + ' 件',
                      tasks.filter((t) => t.category === 2 && t.reported).length + ' 份',
                      tasks.filter((t) => t.category === 3).reduce((n, t) => n + (t.real || 0), 0) + ' 分钟',
                      duration(totalFocus),
                      picked.filter((r) => r.win).length + ' 个',
                    ][i]
                  }
                </strong>
              </div>
            ))}
          </div>
          <div className="filterRow growthFilters">
            {['全部记录', ...labels, '微小成就', '专注'].map((l, i) => (
              <button
                key={i}
                aria-pressed={cat === i - 1}
                onClick={() => {
                  select(i - 1)
                  reset()
                }}
              >
                {l}
              </button>
            ))}
          </div>
          {!picked.length && (
            <Empty>这段时间还没有对应的记录。完成任务、保存进展或记下一件小事，都会出现在这里。</Empty>
          )}
          <div className="story">
            {picked.slice(0, limit).map((r, i) => (
              <div key={r.id}>
                {r.day !== picked[i - 1]?.day && (
                  <h3>{date(r.day).setLocale('zh-CN').toFormat('yyyy年M月d日　ccc')}</h3>
                )}
                <article className="storyRow">
                  <div className="row wrap">
                    {r.win ? (
                      <span className="tinyPill starTag">
                        <Star />
                        微小成就
                      </span>
                    ) : (
                      <Tag n={r.cat} />
                    )}
                    <small>
                      {r.focus ? (
                        <span className="row">
                          <Timer />
                          专注 {duration(r.focus)}
                        </span>
                      ) : r.main ? (
                        columns[r.task!.status] + (r.task?.reported ? ' · 已交付' : '')
                      ) : r.win ? (
                        ''
                      ) : (
                        '阶段进展'
                      )}
                    </small>
                    <span className="spacer" />
                    {(r.win || (r.main && r.cat <= 2)) && (
                      <button className="textBtn" onClick={() => openStudio({ materialId: r.id })}>
                        <FileText />
                        用于简历
                      </button>
                    )}
                    {r.win ? (
                      <button className="textBtn" onClick={() => setSheet({ type: 'win', item: r.win })}>
                        查看成就
                        <ArrowUpRight />
                      </button>
                    ) : (
                      r.task && (
                        <button className="textBtn" onClick={() => edit(r.task!)}>
                          {r.cat === 2 ? '查看报告' : '查看记录'}
                          <ArrowUpRight />
                        </button>
                      )
                    )}
                  </div>
                  <h3>{r.name}</h3>
                  {r.body && <p>{r.body}</p>}
                  {r.main && r.task?.next && <small>下一步　{r.task.next}</small>}
                </article>
              </div>
            ))}
          </div>
          {picked.length > limit && (
            <Button onClick={() => more(limit + 48)}>查看更多（还有 {picked.length - limit} 条）</Button>
          )}
        </>
      )}
      {review !== null && (
        <Sheet title={'整理' + reportName} close={() => write(null)}>
          <div className="panelContent">
            <strong>{caption}</strong>
            <p className="hint">查看全部类别时默认只选工作和学习。请先勾选再编辑，重新勾选会覆盖手动修改。</p>
            <div className="row">
              <button
                className="textBtn"
                onClick={() => {
                  const ids = picked.map((r) => r.id)
                  pick(ids)
                  write(generate(ids))
                }}
              >
                全选
              </button>
              <button
                className="textBtn"
                onClick={() => {
                  pick([])
                  write(generate([]))
                }}
              >
                清空
              </button>
            </div>
            <div className="reportChoices">
              {picked.map((r) => (
                <label className="inlineCheck" key={r.id}>
                  <input
                    type="checkbox"
                    checked={chosen.includes(r.id)}
                    onChange={(e) => {
                      const ids = e.target.checked ? [...chosen, r.id] : chosen.filter((i) => i !== r.id)
                      pick(ids)
                      write(generate(ids))
                    }}
                  />
                  {r.day} · {r.focus ? '专注 · ' : ''}
                  {r.name}
                </label>
              ))}
            </div>
            <textarea
              rows={15}
              aria-label={reportName + '内容'}
              value={review}
              onChange={(e) => write(e.target.value)}
            />
          </div>
          <div className="panelHead">
            <Button
              variant="default"
              onClick={() =>
                download(
                  '向晴' + reportName + '-' + (start || '全部') + (end ? '-' + end : '') + '.md',
                  review,
                )
              }
            >
              <Download />
              导出 Markdown
            </Button>
          </div>
        </Sheet>
      )}
    </>
  )
}
