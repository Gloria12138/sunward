import { useState, useEffect } from 'react'
import {
  ArrowRight,
  FilePenLine,
  BookOpen,
  Footprints,
  CircleCheck,
  LogIn,
  ChevronRight,
  CalendarClock,
  CalendarSync,
  Gamepad2,
  Route,
  BookOpenCheck,
  Gift,
  CalendarHeart,
  BriefcaseBusiness,
  Mail,
  Plus,
  Star,
  Leaf,
  Sun,
  Pin,
  CheckCheck,
  MailOpen,
  Timer,
  CalendarDays,
  CornerDownRight,
} from 'lucide-react'
import { useApp } from './store'
import { Button, IconButton, Checkbox, Tag } from './ui'
import { activeTasks, board, date, daysOfWeek, offset, dateLabel, zone } from '../shared/domain'
import { recorded, outcomeDay, sevenDays } from '../shared/growth'
import { upcomingRounds } from '../shared/jobs'
import { rounds, duration, treeNames, stageOf } from '../shared/life'
import { pendingTasks } from './Pages'
import { FocusButton } from './FocusTimer'
import { DateTime } from 'luxon'
import { account, space } from './account'
import { TodayMood } from './Moods'
import { Encouragement } from './Encouragement'
import { Tree, treeStats } from './Tree'
function LiveClock() {
  const now = () => DateTime.now().setZone(zone).setLocale('zh-CN')
  const [time, setTime] = useState(now)
  useEffect(() => {
    const update = () => setTime(now())
    const timer = window.setInterval(update, 1000)
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  return (
    <time className="liveClock" dateTime={time.toISO()!} title="当前时间 · 北京时间">
      <span>{dateLabel(time.toISODate()!)}</span>
      <b>{time.toFormat('HH:mm:ss')}</b>
    </time>
  )
}
function Hero() {
  const { data, go, switchSpace } = useApp(),
    day = data.today,
    tasks = board(data, day)
  const tree = treeStats(data)
  const n = DateTime.now().setZone(zone).hour
  const name = data.prefs.name
  const greeting =
    (n < 6 ? '夜深了' : n < 12 ? '早上好' : n < 14 ? '中午好' : n < 18 ? '下午好' : '晚上好') +
    (name ? '，' + name : '')
  const sum = (kind: number) =>
    tasks.filter((t) => t.category === kind).reduce((s, t) => s + (t.real || 0), 0)
  const finished = data.tasks.filter(
    (t) =>
      !t.deleted &&
      !t.skipped &&
      t.status === 2 &&
      (t.doneAt ? DateTime.fromISO(t.doneAt).setZone(zone).toISODate() : t.day) === day,
  ).length
  return (
    <section className="hero homeHero">
      <button className="homeTree" onClick={() => go(2)} title="查看成长轨迹">
        <Tree {...tree} />
        <span className="treeLabel">
          成长树 · {treeNames[stageOf(tree.count)]}期 <ChevronRight />
        </span>
      </button>
      <div className="greeting">
        <div className="helloLine">
          <h2>{greeting}</h2>
          <TodayMood />
        </div>
        <LiveClock />
      </div>
      {data.prefs.quote && <Encouragement day={day} custom={data.prefs.custom.trim()} />}
      <div className="metrics">
        <span>
          <CircleCheck />
          今日已完成 <b>{finished}</b> 件
        </span>
        <span>
          <BookOpen />
          学习 <b>{sum(2)}</b> 分钟
        </span>
        <span>
          <Footprints />
          户外与运动 <b>{sum(3)}</b> 分钟
        </span>
      </div>
      {space === 'demo' && (
        <div className="demoNote">
          <span>体验空间</span>刷新后恢复示例
          <button onClick={switchSpace}>
            <LogIn />
            {account.user ? '返回个人空间' : '登录 / 注册'}
          </button>
        </div>
      )}
    </section>
  )
}

export function toolCards(data: ReturnType<typeof useApp>['data']) {
  const pending = pendingTasks(activeTasks(data), data.today).length
  const active = data.plans.filter((p) => !p.paused && (!p.end || p.end >= data.today)).length
  return [
    {
      id: 1,
      name: '定时任务',
      icon: CalendarSync,
      count: active + ' 项启用',
      desc: '设置重复频率，让日常计划按时生成。',
    },
    {
      id: 3,
      name: '待安排',
      icon: CalendarClock,
      count: pending + ' 件待安排',
      desc: '重新安排未完成的事，查看未来任务和求职跟进。',
    },
    {
      id: 6,
      name: '求职管理中心',
      icon: BriefcaseBusiness,
      count: data.jobs.filter((j) => j.stage < 4).length + ' 个在跟进',
      desc: '整理岗位与投递进度，记录面试和下一步。',
    },
    {
      id: 14,
      name: 'AI 简历工作室',
      icon: FilePenLine,
      count: '在线编辑 · PDF / Word',
      desc: '从成长轨迹选取真实成果，为目标岗位定制简历。',
    },
    {
      id: 7,
      name: '写给未来的自己',
      icon: Mail,
      count: data.letters.filter((l) => !!l.body).length + ' 封可读',
      desc: '把此刻的心情写进信里，约好日子再打开。',
    },
    {
      id: 8,
      name: '微小成就墙',
      icon: Star,
      count: data.wins.length + ' 个成就',
      desc: '记下那些没有列进计划、却让你感到开心的小事。',
    },
    {
      id: 9,
      name: '轻松一下',
      icon: Gamepad2,
      count: '12 款小游戏',
      desc: '消除、跳跃、解谜，给自己留几分钟。',
    },
    {
      id: 10,
      name: '职业技能地图',
      icon: Route,
      count: '生成学习目标',
      desc: '从招聘要求中找出值得练习的技能，排成学习计划。',
    },
    {
      id: 11,
      name: '失业金申领指南',
      icon: BookOpenCheck,
      count: '图解办理步骤',
      desc: '了解申领条件、办理渠道和领金期间的注意事项。',
    },
    {
      id: 12,
      name: '随机生活盲盒',
      icon: Gift,
      count: '12 种兴趣',
      desc: '从散步、摄影到手作，给今天加一点新鲜感。',
    },
    {
      id: 13,
      name: '心情日历',
      icon: CalendarHeart,
      count: data.moods.some((m) => m.day === data.today) ? '今天已记录' : '记录今天',
      desc: '用一枚表情和一句话，记下每一天的感受。',
    },
  ] as const
}
export function PinTool({ id, name }: { id: number; name: string }) {
  const { pins, togglePin } = useApp()
  const pinned = pins.includes(id)
  return (
    <IconButton
      className="pinTool"
      aria-pressed={pinned}
      label={(pinned ? '取消固定 ' : '固定到侧栏 ') + name}
      onClick={() => togglePin(id)}
    >
      <Pin fill={pinned ? 'currentColor' : 'none'} />
    </IconButton>
  )
}
export function Home() {
  const { data, edit, move, go, setSheet, create } = useApp()
  const [tab, change] = useState(0)
  const d = data.today
  const tasks = board(data, d)
    .filter((t) => t.status !== 2)
    .sort((a, b) => b.status - a.status || (a.time || '99').localeCompare(b.time || '99'))
  const previous = activeTasks(data).filter((t) => recorded(t) && t.status === 1 && t.day < d)
  const finished = data.tasks.filter((t) => recorded(t) && t.status === 2 && outcomeDay(t) === d)
  const list = [tasks, previous, finished][tab]
  const days = sevenDays(d, data.tasks)
  const total = days.reduce((n, a) => n + a.count, 0)
  const max = Math.max(2, ...days.map((a) => a.count))
  const minutes = data.sessions.filter((s) => s.day === d).reduce((n, s) => n + s.seconds, 0)
  const letter = data.letters.find((l) => l.body && l.day === d)
  const tomorrow = offset(d, 1)
  const tomorrowList = board(data, tomorrow).filter((t) => t.status !== 2)
  const upcoming = data.jobs
    .filter((j) => j.stage < 4)
    .flatMap((j) => [
      ...upcomingRounds(j, d).map((r) => ({
        day: r.day,
        time: r.time,
        job: j,
        name: rounds[r.round] + (r.round === 3 ? '' : '面试') + ' · ' + j.company,
      })),
      { day: j.follow, time: '', job: j, name: '跟进 · ' + j.company },
    ])
    .filter((x) => x.day >= d && x.day <= offset(d, 7))
    .sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time))
  const idea = data.wins.filter((w) => w.day <= d).sort((a, b) => b.day.localeCompare(a.day))[0]
  return (
    <>
      <Hero />
      {letter && (
        <button className="letterAlert row" onClick={() => setSheet({ type: 'letter', item: letter })}>
          <MailOpen />
          今天，过去的你寄来了一封信 · {letter.title}
          <span className="spacer" />
          <ChevronRight />
        </button>
      )}
      <div className="homeGrid">
        <div className="homeStack">
          <section className="blockCard todayCard">
            <div className="row between">
              <h2 className="row">
                <Sun />
                今天的安排
              </h2>
              <button className="textBtn" onClick={() => go(0)}>
                打开看板
                <ChevronRight />
              </button>
            </div>
            <div className="filterRow dayTabs">
              {['今天待办', '之前进行中', '今天完成'].map((x, i) => (
                <button onClick={() => change(i)} key={i} aria-pressed={tab === i}>
                  {x} <b>{[tasks, previous, finished][i].length}</b>
                </button>
              ))}
            </div>
            {list.length === 0 ? (
              <div className="noTasks">
                <span>
                  <CheckCheck />
                </span>
                <h3>{['今天有一段空闲', '之前的安排都已放好', '今天还没有完成的任务'][tab]}</h3>
                <p>
                  {
                    [
                      '可以安排一件想做的事，也可以安心休息。',
                      '想回顾其他安排，可以去「待安排」看看。',
                      '去做一件小事吧，完成后会出现在这里。',
                    ][tab]
                  }
                </p>
                {tab === 0 ? (
                  <Button size="sm" onClick={() => create()}>
                    <Plus />
                    添加今天的任务
                  </Button>
                ) : (
                  <button className="textBtn" onClick={() => (tab === 1 ? go(3) : change(0))}>
                    {tab === 1 ? '查看待安排' : '回到今天待办'}
                    <ArrowRight />
                  </button>
                )}
              </div>
            ) : (
              list.map((t) => (
                <div className="row dayTask" key={t.id}>
                  <Checkbox
                    checked={t.status === 2}
                    label={(t.status === 2 ? '重新打开' : '完成') + t.name}
                    onClick={() => move(t, t.status === 2 ? 0 : 2)}
                  />
                  <button className="dayName" onClick={() => edit(t)}>
                    <strong>{t.name}</strong>
                    <small>
                      {tab === 1 ? dateLabel(t.day) : t.time || '时间不限'}
                      {t.minutes ? ' · ' + t.minutes + ' 分钟' : ''}
                      {t.status === 1 ? ' · 进行中' : ''}
                    </small>
                  </button>
                  <Tag n={t.category} />
                  {t.status !== 2 ? (
                    <FocusButton task={t} />
                  ) : (
                    <button aria-label={'查看' + t.name} className="textBtn" onClick={() => edit(t)}>
                      <ChevronRight />
                    </button>
                  )}
                </div>
              ))
            )}
            {list.length > 0 && tab === 0 && (
              <button className="addLine" onClick={() => create()}>
                <Plus />
                添加任务
              </button>
            )}
          </section>
          <section className="blockCard upNext">
            <div className="row between">
              <h2 className="row">
                <CalendarDays />
                接下来的事
              </h2>
              <button className="textBtn" onClick={() => go(5)}>
                全部工具
                <ChevronRight />
              </button>
            </div>
            {upcoming.slice(0, 3).map((x) => (
              <button
                key={x.job.id + x.name}
                className="row nextRow"
                onClick={() => setSheet({ type: 'job', item: x.job })}
              >
                <BriefcaseBusiness />
                {x.name}
                <span className="spacer" />
                <small>
                  {dateLabel(x.day)} {x.time}
                </small>
                <ChevronRight />
              </button>
            ))}
            <button className="row nextRow" onClick={() => go(1)}>
              <CalendarSync />
              明天的安排
              <span className="spacer" />
              <small>{tomorrowList.length} 件 · 管理定时任务</small>
              <ChevronRight />
            </button>
            {tomorrowList.length > 0 && (
              <div className="tomorrowList">
                {tomorrowList.slice(0, 3).map((t) => (
                  <div className="row" key={t.id}>
                    <CornerDownRight />
                    {t.name}
                    <span className="spacer" />
                    {t.time}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
        <div className="homeStack">
          <section className="blockCard weekCard">
            <div className="row between">
              <h2 className="row">
                <Leaf />
                最近七天
              </h2>
              <button className="textBtn" onClick={() => go(2)}>
                查看成长轨迹
                <ChevronRight />
              </button>
            </div>
            <div className="weekFigure">
              <b>{total}</b> 件任务已完成
            </div>
            <div className="weekBars">
              {days.map((x) => (
                <div
                  key={x.day}
                  className={x.day === d ? 'today' : ''}
                  title={x.day + ' 完成 ' + x.count + ' 件'}
                >
                  <div>
                    <span style={{ height: (x.count ? Math.max(8, (72 * x.count) / max) : 4) + '%' }}>
                      <small>{x.count || ''}</small>
                    </span>
                  </div>
                  <small>{x.day === d ? '今天' : daysOfWeek[date(x.day).weekday - 1]}</small>
                </div>
              ))}
            </div>
            <div className="row between focusToday">
              <span className="row">
                <Timer />
                今日专注
              </span>
              <strong>{duration(minutes)}</strong>
            </div>
          </section>
          <section className="blockCard homeWin">
            <div className="row between">
              <h2 className="row">
                <Star />
                微小成就
              </h2>
              <button className="textBtn" onClick={() => go(8)}>
                成就墙
                <ChevronRight />
              </button>
            </div>
            {idea ? (
              <button onClick={() => setSheet({ type: 'win', item: idea })}>
                <small>{dateLabel(idea.day)}</small>
                <h3>{idea.title}</h3>
              </button>
            ) : (
              <p>今天有没有一件小事，让你想夸一夸自己？</p>
            )}
            <Button size="sm" onClick={() => setSheet({ type: 'win' })}>
              <Plus />
              记下一件小事
            </Button>
          </section>
          <div className="homeLinks row">
            <button onClick={() => go(6)}>
              <BriefcaseBusiness />
              求职管理
            </button>
            <button onClick={() => go(7)}>
              <Mail />
              给自己写信
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
