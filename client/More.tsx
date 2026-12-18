import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  useSortable,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  arrayMove,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, Sunrise } from 'lucide-react'
import { PinTool, toolCards } from './Home'
import { useApp } from './store'

function Tool({ t }: { t: ReturnType<typeof toolCards>[number] }) {
  const { go } = useApp()
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: t.id })
  return (
    <div
      ref={setNodeRef}
      className={'toolSlot' + (isDragging ? ' moving' : '')}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <button
        className={'blockCard toolCard tool' + t.id}
        onClick={() => go(t.id)}
        aria-label={t.name}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse') listeners?.onPointerDown?.(e)
        }}
      >
        <div className="row between">
          <span className="toolIcon">
            <t.icon />
          </span>
        </div>
        <h2>{t.name}</h2>
        <p>{t.desc}</p>
        <small>{t.count}</small>
      </button>
      <button
        ref={setActivatorNodeRef}
        className="toolHandle"
        {...attributes}
        {...listeners}
        title="拖动排序，或按空格键后用方向键移动"
        aria-label={'拖动功能 ' + t.name}
      >
        <GripVertical />
      </button>
      <PinTool {...t} />
    </div>
  )
}

export default function More() {
  const { data, pins, toolOrder, reorderTools, notify } = useApp()
  const tools = toolCards(data)
  const sorted = [...new Set([...pins, ...toolOrder, ...tools.map((t) => t.id)])].flatMap((id) =>
    tools.filter((t) => t.id === id),
  )
  const ids = sorted.map((t) => t.id)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  function drop({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return
    const from = ids.findIndex((n) => n === active.id),
      to = ids.findIndex((n) => n === over.id)
    if (from < 0 || to < 0) return
    const split = ids.filter((n) => pins.includes(n)).length
    const target = from < split ? Math.min(to, split - 1) : Math.max(to, split)
    if (from !== target) reorderTools(arrayMove(ids, from, target))
    if (to !== target) notify('固定的功能排在前面，点图钉可更改分组')
  }
  return (
    <>
      <section className="toolQuote">
        <Sunrise />
        <p>
          离开了一份工作，你依然拥有自己的生活。
          <wbr />
          在下一段旅程开始之前，先好好照顾自己。
        </p>
      </section>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={drop}
        accessibility={{
          screenReaderInstructions: {
            draggable: '按空格键选中，用方向键移动，再按空格键放下。固定的功能排在前面。',
          },
          announcements: {
            onDragStart: () => '已选中功能',
            onDragOver: ({ over }) =>
              over ? '第 ' + (ids.findIndex((i) => i === over.id) + 1) + ' 位' : undefined,
            onDragEnd: () => '排序结束',
            onDragCancel: () => '已取消排序',
          },
        }}
      >
        <SortableContext items={ids} strategy={rectSortingStrategy}>
          <div className="toolGrid">
            {sorted.map((t) => (
              <Tool t={t} key={t.id} />
            ))}
          </div>
        </SortableContext>
      </DndContext>
    </>
  )
}
