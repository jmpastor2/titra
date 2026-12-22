import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'

/**
 * One observer for every chart on the page. It is told the widths once the browser has laid the
 * page out and before it paints, all together: asking each chart for its own width as it mounts
 * made the browser lay the whole page out again for every one of them.
 */
const listeners = new Map<Element, (width: number) => void>()
let observer: ResizeObserver | null = null

function follow(el: Element, listener: (width: number) => void) {
  observer ??= new ResizeObserver((entries) =>
    // Redrawn at once, in this same frame: a chart never shows at another width first.
    flushSync(() => {
      for (const e of entries) listeners.get(e.target)?.(Math.floor(e.contentRect.width))
    }),
  )
  listeners.set(el, listener)
  observer.observe(el)
  return () => {
    listeners.delete(el)
    observer?.unobserve(el)
  }
}

/** The last width seen: charts of a screen are mostly alike, so most start out right. */
let lastWidth = 0

/**
 * The width of the element the ref is attached to, in CSS px, followed through resizes. It is
 * the layout width: a transform on a parent (a card pressed down) does not rescale the chart.
 * Without layout (tests) it keeps `fallback`.
 */
export function useChartWidth(fallback = 320): [RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement | null>(null)
  const [width, setWidth] = useState(() => lastWidth || fallback)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    return follow(el, (w) => {
      if (w <= 0) return
      lastWidth = w
      setWidth(w)
    })
  }, [])
  return [ref, width]
}
