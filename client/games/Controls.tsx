import { useEffect, useRef, type ReactNode, type PointerEvent } from 'react'
import { ArrowDown, ArrowUp, ArrowLeft, ArrowRight } from 'lucide-react'
const dirs = ['arrowup', 'arrowright', 'arrowdown', 'arrowleft', 'w', 'd', 's', 'a']
export function useKeys(keys: string[], onKey: (key: string) => void) {
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
      if (
        !keys.includes(k) ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.isComposing ||
        document.hidden ||
        e.defaultPrevented
      )
        return
      if (document.querySelector('.playArea[inert]')) return
      if (k === ' ' && (e.target as HTMLElement)?.closest('button:not(.arcadeTap)')) return
      e.preventDefault()
      if (!e.repeat || dirs.includes(k)) onKey(k)
    }
    document.addEventListener('keydown', press)
    return () => document.removeEventListener('keydown', press)
  }, [keys, onKey])
}
export function useSwipe(onSwipe: (dir: number, cell: number) => void) {
  const from = useRef<{ x: number; y: number; i: number } | undefined>(undefined)
  const skip = useRef(false)
  return {
    onPointerDown(e: PointerEvent) {
      if (!e.isPrimary) return
      skip.current = false
      from.current = {
        x: e.clientX,
        y: e.clientY,
        i: Number((e.target as HTMLElement).closest('[data-cell]')?.getAttribute('data-cell') ?? -1),
      }
    },
    onPointerCancel() {
      from.current = undefined
    },
    onPointerUp(e: PointerEvent) {
      if (!e.isPrimary || !from.current) return
      const dx = e.clientX - from.current.x,
        dy = e.clientY - from.current.y
      if (Math.max(Math.abs(dx), Math.abs(dy)) > 16) {
        skip.current = true
        onSwipe(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0, from.current.i)
      }
      from.current = undefined
    },
    onClickCapture(e: React.MouseEvent) {
      if (skip.current && e.detail) {
        e.stopPropagation()
        skip.current = false
      }
    },
  }
}
export function Directions({
  move,
  children,
  disabled = false,
}: {
  move: (direction: number) => void
  children: ReactNode
  disabled?: boolean
}) {
  const go = (d: number) => {
    if (!disabled) move(d)
  }
  const swipe = useSwipe(go)
  useKeys(dirs, (k) => go(dirs.indexOf(k) % 4))
  return (
    <>
      <div {...swipe} className="arcadeSwipe">
        {children}
      </div>
      <div className="gameTools gameArrows">
        {[ArrowLeft, ArrowUp, ArrowDown, ArrowRight].map((Icon, i) => (
          <button
            key={i}
            disabled={disabled}
            aria-label={'向' + '左上下右'[i]}
            onClick={() => go([3, 0, 2, 1][i])}
          >
            <Icon />
          </button>
        ))}
      </div>
    </>
  )
}
