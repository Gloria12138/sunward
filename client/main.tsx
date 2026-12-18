import { account, bootstrap } from './account'
import { AccountForm } from './AccountForm'
import { lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import {
  Columns3,
  House,
  Trees,
  LayoutGrid,
  ChevronLeft,
  Feather,
  Settings2,
  Plus,
  Sparkles,
  Menu,
  LoaderCircle,
  X,
  ArrowRightLeft,
} from 'lucide-react'
import GoalList from './GoalList'
import { Store, useWorkspace, useApp, queryClient, space, HttpError } from './store'
import { Button, IconButton, Sheet } from './ui'
import Board from './Board'
import { Plans, Backlog } from './Pages'
import More from './More'
import { Home, toolCards, PinTool } from './Home'
import { Journal } from './Growth'
import { Jobs, JobEditor } from './Jobs'
import { Wins, Letters, WinEditor, LetterEditor } from './Keepsakes'
import { FocusTimer, MiniTimer } from './FocusTimer'
import Editors from './Editors'
import Assistant from './Assistant'
import './styles.css'
import './life.css'
import './workspace.css'
import './toolkit.css'
import './themes.css'
import { useTheme } from './Theme'
import MoodCalendar from './Moods'
const Studio = lazy(() => import('./studio/Studio'))
const SkillMap = lazy(() => import('./SkillMap'))
const Benefits = lazy(() => import('./Benefits'))
const Surprise = lazy(() => import('./Surprise'))
const Arcade = lazy(() => import('./games/Arcade'))
const tabs = [
  '目标看板',
  '定时任务',
  '成长轨迹',
  '待安排',
  '首页',
  '更多功能',
  '求职管理中心',
  '写给未来的自己',
  '微小成就墙',
  '轻松一下',
  '职业技能地图',
  '失业金申领指南',
  '随机生活盲盒',
  '心情日历',
  'AI 简历工作室',
]
const nav = [
  [4, House],
  [0, Columns3],
  [2, Trees],
  [5, LayoutGrid],
] as const
const isTool = (i: number) => i === 1 || i === 3 || i >= 6

function Navigation() {
  const { data, go, view, activeGoal, setSheet, quiet, setQuiet, switchSpace, pins } = useApp()
  const tools = toolCards(data)
  const pinned = pins.flatMap((id) => tools.filter((t) => t.id === id))

  return (
    <>
      <button className="brand" onClick={() => go(4)}>
        <span className="row">
          <img src="/logo.svg" alt="" />
          向晴
        </span>
        <small>陪你过好每一天</small>
      </button>
      <nav>
        {nav.map(([i, Icon]) => (
          <button
            className={
              'navItem ' +
              ((view === i && !activeGoal) || (i === 5 && isTool(view) && !pins.includes(view))
                ? 'active'
                : '')
            }
            key={i}
            onClick={() => go(i)}
          >
            <Icon />
            {tabs[i]}
          </button>
        ))}
        {pinned.map((t) => (
          <div className="pinnedRow" key={t.id}>
            <button className={'navItem ' + (view === t.id ? 'active' : '')} onClick={() => go(t.id)}>
              <t.icon />
              {t.name}
            </button>
            <PinTool {...t} />
          </div>
        ))}
      </nav>
      <div className="goalsHeader">
        <span>我的目标</span>
        <span className="spacer" />
        <IconButton label="新增目标" onClick={() => setSheet({ type: 'goal' })}>
          <Plus />
        </IconButton>
      </div>
      <GoalList />
      <div className="railEnd">
        <button
          className="quietToggle"
          aria-pressed={view === 0 && quiet}
          onClick={() => {
            go(0)
            setQuiet(!quiet || view !== 0)
          }}
        >
          <Feather />
          只看一件
          <span className="switcher" />
        </button>
        <div className="user">
          <button className="profile" onClick={() => setSheet({ type: 'prefs' })}>
            <span className="avatar">{(data.prefs.name || '我').slice(0, 1)}</span>
            <span>
              {data.prefs.name || '我的空间'}
              <small>{space === 'demo' ? '体验空间' : '个人空间'}</small>
            </span>
          </button>
          <IconButton label="空间设置" onClick={() => setSheet({ type: 'prefs' })}>
            <Settings2 />
          </IconButton>
        </div>
        <button className="switchSpace" onClick={switchSpace}>
          <ArrowRightLeft />
          {!account.user ? '登录 / 注册' : space === 'demo' ? '返回个人空间' : '切换到体验空间'}
        </button>
      </div>
    </>
  )
}
function AppShell() {
  const { data, query, view, go, create, sheet, setSheet, setChat, show, notice, save, attempt, edit } =
    useApp()
  useTheme(data.prefs.theme, sheet?.type === 'prefs')
  return (
    <div className="appShell">
      <aside className="sidebar">
        <Navigation />
      </aside>
      <main>
        <div className="workspace">
          <header>
            <IconButton label="打开导航" className="navTrigger" onClick={() => setSheet({ type: 'mobile' })}>
              <Menu />
            </IconButton>
            {isTool(view) && (
              <IconButton label="返回更多功能" onClick={() => go(5)}>
                <ChevronLeft />
              </IconButton>
            )}
            <h1>{tabs[view]}</h1>
            <div className="spacer" />
            {view < 5 && (
              <Button className="aiBtn" title="打开助手（/）" onClick={() => setChat(true)}>
                <Sparkles />
                AI 助手
              </Button>
            )}
            {view < 5 && (
              <Button
                variant="default"
                title={view === 1 ? '新建定时任务（N）' : '新建任务（N）'}
                onClick={() => create()}
              >
                <Plus />
                <span>
                  新建<span className="long">{view === 1 ? '定时任务' : '任务'}</span>
                </span>
              </Button>
            )}
            {view === 6 && (
              <Button className="jdAction" onClick={() => setSheet({ type: 'job', importing: true })}>
                <Sparkles />
                AI 识别
              </Button>
            )}
            {view >= 6 && view <= 8 && (
              <Button
                variant="default"
                onClick={() => setSheet({ type: view === 6 ? 'job' : view === 7 ? 'letter' : 'win' })}
              >
                <Plus />
                {view === 6 ? '新增岗位' : view === 7 ? '写信' : '记录成就'}
              </Button>
            )}
          </header>
          {query.isError && (
            <div className="warning">
              服务连接中断。你仍可以查看已加载的记录，编辑时会保留草稿。
              <button onClick={() => query.refetch()}>重试</button>
            </div>
          )}
          {
            [
              <Board />,
              <Plans />,
              <Journal />,
              <Backlog />,
              <Home />,
              <More />,
              <Jobs />,
              <Letters />,
              <Wins />,
              <Suspense fallback={<p role="status">正在打开游戏…</p>}>
                <Arcade />
              </Suspense>,
              <Suspense fallback={<p role="status">正在打开技能地图…</p>}>
                <SkillMap />
              </Suspense>,
              <Suspense fallback={<p role="status">正在打开指南…</p>}>
                <Benefits />
              </Suspense>,
              <Suspense fallback={<p role="status">正在打开盲盒…</p>}>
                <Surprise />
              </Suspense>,
              <MoodCalendar />,
              <Suspense fallback={<p role="status">正在打开简历工作室…</p>}>
                <Studio />
              </Suspense>,
            ][view]
          }
        </div>
      </main>
      <Assistant />
      {data.timer && !sheet && <MiniTimer timer={data.timer} />}
      {sheet?.type === 'auth' ? (
        <AccountForm close={() => setSheet(null)} />
      ) : sheet?.type === 'mobile' ? (
        <Sheet cls="navDialog" title="导航" close={() => setSheet(null)}>
          <Navigation />
        </Sheet>
      ) : sheet?.type === 'timer' ? (
        <FocusTimer id={sheet.id} />
      ) : sheet?.type === 'job' ? (
        <JobEditor item={sheet.item} schedule={sheet.schedule} importing={sheet.importing} />
      ) : sheet?.type === 'letter' ? (
        <LetterEditor item={sheet.item} />
      ) : sheet?.type === 'win' ? (
        <WinEditor item={sheet.item} />
      ) : (
        sheet && <Editors sheet={sheet} />
      )}
      {notice && (
        <div className="snack" role="status">
          <span>{notice.text}</span>
          {notice.taskId && (
            <button
              onClick={() => {
                const t = data.tasks.find((t) => t.id === notice.taskId)
                if (t) edit(t)
                show(null)
              }}
            >
              {notice.command ? '补一句成果' : '查看'}
            </button>
          )}
          {notice.command && (
            <button onClick={() => attempt(save('undo', { command: notice.command! }, '已撤销'))}>
              撤销
            </button>
          )}
          <IconButton label="关闭提示" onClick={() => show(null)}>
            <X />
          </IconButton>
        </div>
      )}
    </div>
  )
}
function Root() {
  const app = useWorkspace(),
    q = app.query
  if (q.isPending || !app.data || (q.error instanceof HttpError && q.error.status === 401))
    return (
      <div className="welcome">
        <div>
          <img src="/logo.svg" />
          <h1>向晴</h1>
          {q.isPending ? (
            <LoaderCircle className="animate-spin" />
          ) : (
            <>
              <p>暂时连不上向晴服务。</p>
              <Button onClick={() => q.refetch()}>重新连接</Button>
            </>
          )}
        </div>
      </div>
    )
  return (
    <Store.Provider value={app}>
      <AppShell />
    </Store.Provider>
  )
}
const root = createRoot(document.getElementById('root')!)
root.render(
  <div className="welcome">
    <LoaderCircle className="animate-spin" />
  </div>,
)
bootstrap()
  .then(() =>
    root.render(
      <QueryClientProvider client={queryClient}>
        <Root />
      </QueryClientProvider>,
    ),
  )
  .catch(() =>
    root.render(
      <div className="welcome">
        <div>
          <p>暂时连不上向晴服务。</p>
          <Button onClick={() => location.reload()}>重新连接</Button>
        </div>
      </div>,
    ),
  )
