import { useLayoutEffect, useRef } from 'react'
import { EASE_IN, move } from './move'

/**
 * One line for a whole bar of tabs, sliding to the open one. Each tab draws the line's place empty, with `data-mark={its key}`; this
 * stands beside the tabs, in the same positioned parent, and covers that place exactly at rest. A new tab turns it round from where
 * it is. Another text size, language, font or a turned phone: measured again and put there without sliding. The first drawing too.
 * @param at       the open tab's key; null: none, no line
 * @param stretch  as wide as the place; false: `width` px, in the middle of it
 */
export function TabMarker({ at, ms, stretch = true, width = 28, className = '' }: { at: string | null; ms: number; stretch?: boolean; width?: number; className?: string }) {
  const line = useRef<HTMLSpanElement>(null)
  const shown = useRef<string | null>(null)
  useLayoutEffect(() => {
    const el = line.current
    const bar = el?.parentElement
    if (!el || !bar) return
    const put = (slide: boolean) => {
      const place = at === null ? null : bar.querySelector<HTMLElement>(`[data-mark="${CSS.escape(at)}"]`)
      el.hidden = place === null
      if (!place) return
      const box = bar.getBoundingClientRect()
      // Measured while the screen stands back behind a panel: back to its own size
      const size = bar.offsetWidth > 0 && box.width > 0 ? box.width / bar.offsetWidth : 1
      const r = place.getBoundingClientRect()
      const w = stretch ? r.width / size : width
      const x = (r.left - box.left) / size + (stretch ? 0 : (r.width / size - width) / 2)
      const y = (r.top - box.top) / size
      const was = slide ? el.getBoundingClientRect() : null
      // Its new width first, then the change in width as a scale: exact at rest
      el.style.width = `${w}px`
      void move(el, { transform: `translate(${x}px, ${y}px) scaleX(1)` }, was && w > 0 ? ms : 0, {
        ease: EASE_IN,
        from: was ? { transform: `translate(${(was.left - box.left) / size}px, ${(was.top - box.top) / size}px) scaleX(${was.width / size / w})` } : undefined,
      })
    }
    put(shown.current !== null && shown.current !== at)
    shown.current = at
    // What changes the words' sizes; the first look of the watcher is the one just taken
    let first = true
    const grown = typeof ResizeObserver === 'function' ? new ResizeObserver(() => (first ? (first = false) : put(false))) : null
    grown?.observe(bar)
    for (const place of bar.querySelectorAll('[data-mark]')) grown?.observe(place)
    let gone = false
    if (document.fonts?.status === 'loading') void document.fonts.ready.then(() => gone || put(false))
    return () => {
      gone = true
      grown?.disconnect()
    }
  }, [at, ms, stretch, width])
  return <span ref={line} aria-hidden data-marker={at ?? ''} className={`pointer-events-none absolute top-0 left-0 h-[3px] origin-left bg-link ${className}`} />
}
