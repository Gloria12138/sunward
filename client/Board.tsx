import { useState, useEffect } from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  useDroppable,
  useSensor,
  useSensors,
  pointerWithin,
  closestCenter,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  CalendarDays,
  ChevronRight,
  ChevronDown,
  Check,
  ArrowUpRight,
  CircleCheck,
  Clock3,
  FileText,
  Flag,
  MessageCircle,
  Repeat2,
  Feather,
  Plus,
  ArrowRight,
  Pencil,
  Trash2,
  Target,
  Sun,
} from 'lucide-react'
import { FocusButton } from './FocusTimer'
import { useApp, space } from './store'
import { date, offset, type Goal, type Task, columns } from '../shared/domain'
import { Button, IconButton, Tag, Progress, Menu, Checkbox, Empty, icons } from './ui'
function Slip({ t, dragging = false }: { t: Task; dragging?: boolean }) {
  const { edit, move, data, save, attempt } = useApp()
  const done = t.status === 2,
    dur = done ? t.real : t.minutes
  const note = done
    ? t.category === 2 && t.reported
      ? '查看学习报告'
      : t.first || '补一句成果'
    : t.status === 1
      ? t.second || t.next
      : ''
  const actions: [string, () => void][] = [
    ['查看详情', () => edit(t)],
    ...columns
      .map<[string, () => void]>((x, i) => ['移至' + x, () => move(t, i)])
      .filter((_, i) => i !== t.status),
    [
      t.routine ? '跳过本次' : '移到明天',
      () =>
        attempt(
          save(
            'task',
            t.routine ? { ...t, skipped: true } : { ...t, day: offset(data.today, 1) },
            t.routine ? '本次已跳过，后续计划照常' : '已移到明天',
          ),
        ),
    ],
    ['移除任务', () => attempt(save('task', { ...t, deleted: true }, '任务已移除'))],
  ]
  return (
    <article
      className={'slip cat' + t.category + (dragging ? ' lifting' : '')}
      onClick={(e) => {
        if (!(e.target as HTMLElement).closest('button,[role=menuitem],[role=menu]')) edit(t)
      }}
    >
      <div className="row">
        <Checkbox
          checked={done}
          label={(done ? '重新打开' : '完成') + t.name}
          onClick={() => move(t, done ? 0 : 2)}
        />
        <button className="cardTitle" onClick={() => edit(t)}>
          {t.name}
        </button>
        {!done && <FocusButton task={t} />}
        <Menu label={'管理' + t.name} items={actions} />
      </div>
      <div className="meta">
        <CalendarDays />
        <time dateTime={t.day} title={t.day}>
          {t.day === data.today
            ? '今天'
            : date(t.day).toFormat(t.day.slice(0, 4) === data.today.slice(0, 4) ? 'M月d日' : 'yyyy年M月d日')}
        </time>
        <i>·</i>
        <Clock3 />
        {!done && (t.time || '时间不限')}
        {!done && !!dur && <i>·</i>}
        {dur != null && dur > 0 ? dur + ' 分钟' : done ? (dur === 0 ? '0 分钟' : '未记录时长') : ''}
        {t.routine && (
          <>
            <i>·</i>
            <Repeat2 />
            日常
          </>
        )}
      </div>
      {t.status === 1 && t.total > 0 && (
        <div className="progressRow">
          <Progress n={t.count} total={t.total} />
          {t.count} / {t.total} 项
        </div>
      )}
      {note && (
        <button className={'note ' + (done && t.category === 2 ? 'linkNote' : '')} onClick={() => edit(t)}>
          {done ? t.category === 2 ? <FileText /> : <MessageCircle /> : t.second ? <Flag /> : <ArrowRight />}
          <span>{note}</span>
          {done && t.category === 2 && <ArrowUpRight />}
        </button>
      )}
    </article>
  )
}
function SortSlip({ t }: { t: Task }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: t.id })
  return (
    <div
      ref={setNodeRef}
      className="draggable"
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.25 : 1 }}
      {...attributes}
      {...listeners}
      aria-label={'拖动 ' + t.name}
    >
      <Slip t={t} />
    </div>
  )
}
const recentLimit = 3
function Lane({ k, items, goalId }: { k: number; items: Task[]; goalId: string }) {
  const { create } = useApp(),
    { setNodeRef, isOver } = useDroppable({ id: 'col' + k })
  const [showAll, setShowAll] = useState(false)
  const canExpand = k === 2 && items.length > recentLimit
  const visible = canExpand && !showAll ? items.slice(0, recentLimit) : items
  useEffect(() => {
    if (!canExpand) setShowAll(false)
  }, [canExpand])
  return (
    <section aria-label={columns[k]} ref={setNodeRef} className={'lane ' + (isOver ? 'over' : '')}>
      <div className="laneHead">
        <span className={'stateIcon s' + k}>{k === 2 && <CircleCheck />}</span>
        <h3>{columns[k]}</h3>
        <span className="qty">{items.length}</span>
        <div className="spacer" />
        {k < 2 && (
          <IconButton label={'在「' + columns[k] + '」添加任务'} onClick={() => create(k, false, goalId)}>
            <Plus />
          </IconButton>
        )}
      </div>
      <SortableContext items={visible.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        {visible.map((t) => (
          <SortSlip key={t.id} t={t} />
        ))}
      </SortableContext>
      {canExpand && (
        <button
          type="button"
          className="moreDone"
          aria-expanded={showAll}
          onClick={(e) => {
            const control = e.currentTarget
            setShowAll(!showAll)
            if (showAll) requestAnimationFrame(() => control.scrollIntoView({ block: 'nearest' }))
          }}
        >
          <ChevronDown />
          <span>{showAll ? '收起' : '查看更多'}</span>
          {!showAll && <small>还有 {items.length - recentLimit} 条</small>}
        </button>
      )}
      {!items.length &&
        (k === 0 ? (
          <button className="addLine" onClick={() => create(0, false, goalId)}>
            <Plus /> 添加任务
          </button>
        ) : (
          <div className="emptyLane">暂无任务</div>
        ))}
    </section>
  )
}
function Focus({ tasks }: { tasks: Task[] }) {
  const { setQuiet, focus, setFocus, edit, save, attempt } = useApp()
  const todo = tasks
    .filter((t) => t.status !== 2)
    .sort((a, b) => b.status - a.status || (a.minutes || 999) - (b.minutes || 999))
  const t = todo[focus % todo.length]
  const next = t?.next || '先给自己五分钟，试着开始就好。'
  const step = async () => {
    const res = await attempt(
      save(
        'task',
        {
          ...t,
          status: 1,
          step: next,
          entries: [...t.entries, { at: new Date().toISOString(), note: next }].slice(-100),
        },
        '已记下一小步，任务仍在进行中',
      ),
    )
    if (res) setQuiet(false)
  }
  return (
    <div className="focusBox">
      <div className="row between">
        <span className="row">
          <Feather />
          只看一件
        </span>
        <button className="textBtn" onClick={() => setQuiet(false)}>
          回到看板 <ArrowRight />
        </button>
      </div>
      {t ? (
        <div className="focusInner">
          <Tag n={t.category} />
          <h2>{t.name}</h2>
          <p>{next}</p>
          <div className="row wrap">
            <Button variant="default" onClick={step}>
              <Check />
              记下这一小步
            </Button>
            <FocusButton task={t} full />
            <Button onClick={() => edit(t)}>任务详情</Button>
            {todo.length > 1 && (
              <Button variant="ghost" onClick={() => setFocus(focus + 1)}>
                换一件
              </Button>
            )}
          </div>
        </div>
      ) : (
        <Empty>现在没有待办，可以安心休息。</Empty>
      )}
    </div>
  )
}
function GoalBoard({ goal, tasks }: { goal: Goal; tasks: Task[] }) {
  const { move, setSheet, activeGoal, expanded, expandGoal } = useApp()
  const [active, setActive] = useState<Task>()
  const { id, name: title } = goal
  const open = expanded(id)
  const Icon = icons[goal.category]
  const lanes = columns.map((_, k) => tasks.filter((t) => t.status === k))
  const done = lanes[2].length
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 7 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  function drop({ active, over }: DragEndEvent) {
    setActive(undefined)
    if (!over || active.id === over.id) return
    const t = tasks.find((t) => t.id === active.id)!,
      other = tasks.find((t) => t.id === over.id)
    const k = other?.status ?? Number(String(over.id).replace('col', ''))
    if (!t || !columns[k]) return
    if (k === 2) {
      // Completed cards follow completion time, independent of the drop position.
      if (t.status !== 2) move(t, 2)
      return
    }
    const list = tasks.filter((x) => x.status === k && x.id !== t.id)
    let index = list.length
    if (other) {
      const after =
        t.status === k
          ? t.rank < other.rank
          : (active.rect.current.translated?.top ?? 0) > over.rect.top + over.rect.height / 2
      index = list.indexOf(other) + Number(after)
    }
    const left = list[index - 1]?.rank,
      right = list[index]?.rank
    const rank =
      left == null
        ? right == null
          ? Date.now()
          : right - 1024
        : right == null
          ? left + 1024
          : (left + right) / 2
    move(t, k, rank)
  }
  return (
    <section
      className={
        'goalBoard cat' + goal.category + (activeGoal === id ? ' selectedGoal' : '') + (open ? '' : ' folded')
      }
      aria-label={title}
      id={'goal-' + id}
    >
      <div className="groupHead row">
        <button
          className="toggleGoal"
          aria-label={(open ? '折叠目标 ' : '展开目标 ') + title}
          aria-expanded={open}
          aria-controls={'lanes-' + id}
          onClick={() => expandGoal(id, !open)}
        >
          <ChevronRight className="foldArrow" />
          <span className="groupIcon">
            <Icon />
          </span>
          <span className="groupTitle">
            <span className="groupName" role="heading" aria-level={2}>
              {title}
            </span>
            {goal.metric && <small>{goal.metric}</small>}
          </span>
          <span className="groupProgress row">
            {tasks.length > 0 ? (
              <>
                <Progress n={done} total={tasks.length} />
                <span>
                  {done} / {tasks.length} 完成
                </span>
              </>
            ) : (
              <span>暂无任务</span>
            )}
          </span>
        </button>
        <div className="groupActions row">
          <IconButton
            label={'确认完成目标 ' + title}
            className="completeGoal"
            onClick={() => setSheet({ type: 'completeGoal', goal })}
          >
            <CircleCheck />
          </IconButton>
          <IconButton label={'编辑目标 ' + title} onClick={() => setSheet({ type: 'goal', goal })}>
            <Pencil />
          </IconButton>
          <IconButton
            label={'删除目标 ' + title}
            className="removeGoal"
            onClick={() => setSheet({ type: 'deleteGoal', goal })}
          >
            <Trash2 />
          </IconButton>
        </div>
      </div>
      <div id={'lanes-' + id} hidden={!open}>
        {open && (
          <DndContext
            sensors={sensors}
            collisionDetection={(args) => {
              const hits = pointerWithin(args)
              return hits.length
                ? hits.some((h) => !String(h.id).startsWith('col'))
                  ? hits.filter((h) => !String(h.id).startsWith('col'))
                  : hits
                : args.pointerCoordinates
                  ? []
                  : closestCenter(args)
            }}
            onDragStart={(e) => setActive(tasks.find((t) => t.id === e.active.id))}
            onDragEnd={drop}
            onDragCancel={() => setActive(undefined)}
          >
            <div className="lanes">
              {columns.map((_, k) => (
                <Lane key={k} k={k} goalId={id} items={lanes[k]} />
              ))}
            </div>
            <DragOverlay dropAnimation={null}>{active && <Slip t={active} dragging />}</DragOverlay>
          </DndContext>
        )}
      </div>
    </section>
  )
}
export default function Board() {
  const { data, groups, quiet, setQuiet, setSheet, create } = useApp()
  const day = data.today
  const active = data.goals.filter((g) => !g.archived)
  const health = active.find((g) => g.category === 3)
  return (
    <>
      <div className="mobileBar">
        <button onClick={() => setSheet({ type: 'mobile' })}>
          <Target />
          我的目标
        </button>
        <button onClick={() => setQuiet(!quiet)}>
          <Feather />
          {quiet ? '回到看板' : '只看一件'}
        </button>
      </div>
      {quiet ? (
        <Focus tasks={[...groups.values()].flat().filter((t) => t.day <= day)} />
      ) : (
        <>
          {active.map((g) => (
            <GoalBoard key={g.id} goal={g} tasks={groups.get(g.id) || []} />
          ))}
          <button className="addLine addGoal" onClick={() => setSheet({ type: 'goal' })}>
            <Plus />
            添加目标
          </button>
        </>
      )}
      {space === 'home' && health && !data.tasks.length && !data.plans.length && !quiet && (
        <div className="starter">
          <Sun />
          想从一件小事开始吗？
          <Button
            size="sm"
            onClick={() =>
              setSheet({
                type: 'create',
                initial: { ...emptyHealth(), goal: health.id, day },
                status: 0,
              })
            }
          >
            每天散步 30 分钟
          </Button>
          <Button size="sm" onClick={() => create()}>
            自己安排
          </Button>
        </div>
      )}
    </>
  )
}
function emptyHealth() {
  return {
    category: 3,
    name: '出去走走',
    time: '',
    minutes: 30,
    days: [1, 2, 3, 4, 5, 6, 7],
    end: '',
    generate: '00:00',
    remind: '',
    next: '穿上鞋，先走到楼下。',
  }
}
