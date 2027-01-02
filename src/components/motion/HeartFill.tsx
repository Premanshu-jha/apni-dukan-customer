import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { fade, move, still } from './move'

/**
 * A picture that fills from its foot when it is turned on, with one soft bounce; turned off, the fill fades. Only for the person's
 * own tap (`own`): on a refresh, or when the screen opens, it is simply full or empty.
 */
export function HeartFill({ on, own, outline, full }: { on: boolean; own: boolean; outline: ReactNode; full: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null)
  const fill = useRef<HTMLSpanElement>(null)
  const bounce = useRef<Animation | null>(null)
  const [was, setWas] = useState(on)
  // The filled one stays while it fades
  const [fading, setFading] = useState(false)
  if (was !== on) {
    setWas(on)
    setFading(!on && own && !still())
  }
  const before = useRef(on)
  useLayoutEffect(() => {
    if (before.current === on) return
    before.current = on
    const el = fill.current
    bounce.current?.cancel()
    if (!el || !own || still()) return
    if (on) {
      // Taken off and saved again while it fades
      void fade(el, 1, 0)
      void move(el, { clipPath: 'inset(14% 0% 0% 0%)' }, 280, { ease: 'ease-out', from: { clipPath: 'inset(88% 0% 0% 0%)' } }).then((there) => there && (el.style.clipPath = ''))
      bounce.current =
        box.current?.animate([{ transform: 'scale(1)', easing: 'ease-out' }, { transform: 'scale(1.18)', offset: 0.45, easing: 'ease-in-out' }, { transform: 'scale(1)' }], { duration: 220, delay: 200 }) ?? null
    } else {
      void fade(el, 0, 150).then((there) => there && setFading(false))
    }
  }, [on, own])
  return (
    <span ref={box} aria-hidden className="relative block">
      {outline}
      {(on || fading) && (
        <span ref={fill} data-filled={on || undefined} className="absolute inset-0">
          {full}
        </span>
      )}
    </span>
  )
}

/** What stands in `row` moves from its old place to its new one when `key` changes ("Save" to the wider "Saved"). */
export function useShift(row: RefObject<HTMLElement | null>, key: unknown, ms = 150) {
  const at = useRef<{ key: unknown; left: number[] } | null>(null)
  useLayoutEffect(() => {
    if (!row.current) return
    const parts = Array.from(row.current.children) as HTMLElement[]
    const left = parts.map((p) => p.offsetLeft)
    const old = at.current
    at.current = { key, left }
    if (!old || old.key === key) return
    parts.forEach((p, i) => {
      const d = (old.left[i] ?? left[i]) - left[i]
      if (d) void move(p, { transform: 'none' }, ms, { from: { transform: `translateX(${d}px)` } })
    })
  })
}
