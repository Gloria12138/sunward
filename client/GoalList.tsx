import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  pointerWithin,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical } from 'lucide-react'
import { type Goal } from '../shared/domain'
import { useApp } from './store'
import { icons, Menu, Progress } from './ui'

function GoalEntry({ goal }: { goal: Goal }) {
  const { go, groups, activeGoal, setSheet } = useApp()
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: goal.id })
  const Icon = icons[goal.category]
  const tasks = groups.get(goal.id) || []
  const n = tasks.filter((t) => t.status === 2).length
  return (
    <div
      className={
        'goalRow cat' +
        goal.category +
        (activeGoal === goal.id ? ' chosen' : '') +
        (isDragging ? ' dragging' : '')
      }
      ref={setNodeRef}
      onPointerDownCapture={() => window.scrollTo({ top: window.scrollY, behavior: 'instant' })}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <button
        className="grip"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={'拖动排序 ' + goal.name}
        title="拖动排序，或按空格键后用方向键移动"
      >
        <GripVertical />
      </button>
      <button
        className="goalButton"
        title={goal.metric || goal.name}
        aria-current={activeGoal === goal.id ? 'location' : undefined}
        onPointerDown={(event) => {
          if (event.pointerType === 'mouse') listeners?.onPointerDown?.(event)
        }}
        onClick={() => go(0, goal.id)}
      >
        <Icon />
        <div>
          <span>{goal.name}</span>
          <Progress n={n} total={tasks.length} />
        </div>
        <small>
          {n}/{tasks.length}
        </small>
      </button>
      <Menu
        label={'管理目标 ' + goal.name}
        items={[
          ['确认完成', () => setSheet({ type: 'completeGoal', goal })],
          ['编辑目标', () => setSheet({ type: 'goal', goal })],
          ['删除目标', () => setSheet({ type: 'deleteGoal', goal })],
        ]}
      />
    </div>
  )
}
export default function GoalList() {
  const { data, save, attempt } = useApp()
  const goals = data.goals.filter((g) => !g.archived)
  const previous = goals.map((g) => g.id)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  function drop({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return
    const from = previous.indexOf(String(active.id)),
      to = previous.indexOf(String(over.id))
    if (from < 0 || to < 0) return
    attempt(save('orderGoals', { previous, ids: arrayMove(previous, from, to) }, '目标顺序已保存'))
  }
  return (
    <div className="goals">
      <DndContext
        sensors={sensors}
        autoScroll={{
          canScroll: (element) =>
            element.classList.contains('sidebar') || element.classList.contains('navDialog'),
        }}
        collisionDetection={(args) => {
          const hits = pointerWithin(args)
          return hits.length ? hits : closestCenter(args)
        }}
        onDragEnd={drop}
        accessibility={{
          announcements: {
            onDragStart: ({ active }) => '已选中「' + goals.find((g) => g.id === active.id)?.name + '」。',
            onDragOver: ({ over }) =>
              over
                ? '移到第 ' +
                  (previous.indexOf(String(over.id)) + 1) +
                  ' 位，共 ' +
                  goals.length +
                  ' 个目标。'
                : undefined,
            onDragEnd: ({ over }) =>
              over ? '已放到第 ' + (previous.indexOf(String(over.id)) + 1) + ' 位。' : '未改变顺序。',
            onDragCancel: () => '已取消排序。',
          },
          screenReaderInstructions: {
            draggable: '按空格键选中目标，用上下方向键调整顺序，再按空格键放下。按 Esc 取消。',
          },
        }}
      >
        <SortableContext items={previous} strategy={verticalListSortingStrategy}>
          {goals.map((goal) => (
            <GoalEntry key={goal.id} goal={goal} />
          ))}
        </SortableContext>
      </DndContext>
    </div>
  )
}
