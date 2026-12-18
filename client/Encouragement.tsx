import { useLayoutEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { space, local, storage } from './account'
import { IconButton } from './ui'
import { encouragements } from './encouragements'
import { advanceQuote, type QuoteCycle } from './quoteCycle'

// Account switches reload the page. Keep today's line stable during in-app navigation.
let current: { day: string; cycle: QuoteCycle } | undefined
let memoryOnly = false

function pick(day: string, change = false) {
  if (!change && current?.day === day) {
    // Returning home can create a new history entry with no saved order.
    if (space === 'demo' && history.state?.sunwardLines?.position !== current.cycle.position)
      rememberDemo(current.cycle)
    return line(current.cycle)
  }
  const key = storage('encouragements:v1')
  let previous: unknown = current?.cycle
  try {
    // A demo page only keeps anonymous line numbers in its own history entry.
    if (space === 'demo') previous ??= history.state?.sunwardLines
    else if (!memoryOnly) {
      const saved = local.getItem(key)
      if (saved) previous = JSON.parse(saved)
    }
  } catch {
    /* Keep using the in-memory order if browser storage is unavailable. */
  }
  const cycle = advanceQuote(previous)
  current = { day, cycle }
  if (space === 'demo') rememberDemo(cycle)
  else if (!memoryOnly) {
    try {
      local.setItem(key, JSON.stringify(cycle))
    } catch {
      memoryOnly = true
    }
  }
  return line(cycle)
}

function rememberDemo(cycle: QuoteCycle) {
  try {
    history.replaceState({ ...history.state, sunwardLines: cycle }, '')
  } catch {
    /* The current page can still rotate quotes. */
  }
}

const line = (cycle: QuoteCycle) => encouragements[cycle.order[cycle.position - 1]]

export function Encouragement({ day, custom }: { day: string; custom: string }) {
  const [text, display] = useState(custom)
  useLayoutEffect(() => {
    display(custom || pick(day))
  }, [day, custom])
  return (
    <div className="words">
      <span aria-live="polite">{text}</span>
      <IconButton label="换一句鼓励" onClick={() => display(pick(day, true))}>
        <RefreshCw />
      </IconButton>
    </div>
  )
}
