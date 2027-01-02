import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type TouchEvent } from 'react'
import { move, shiftX, still } from './move'

/** Between two photos while they move, in px. */
const GAP = 16
/** A finger moved this far has said which way it goes. */
const LOCK_PX = 10
const NEXT_MS = 220
const BACK_MS = 180

interface Touch {
  x: number
  y: number
  /** Where the photo began to follow; null: not yet known whether it goes sideways */
  from: number | null
  lastX: number
  lastAt: number
  speed: number
}

/**
 * One photo that follows the finger and leans with its speed; let go far enough, the next one comes. At rest there is only the one
 * photo, without any movement on it. `render` draws a photo; `near`: it is only passing or waiting beside the one shown, so nothing
 * big is downloaded for it. With "Remove animations" a swipe changes the photo at once.
 * @param maxDeg     the most it leans; 0: it only follows
 * @param fullSpeed  px per ms at which it leans that much
 * @param far        px at which letting go moves on
 */
export function SwipePhotos({ count, index, onIndex, render, maxDeg, fullSpeed, far, className = '' }: {
  count: number
  index: number
  onIndex: (i: number) => void
  render: (i: number, near: boolean) => ReactNode
  maxDeg: number
  fullSpeed: number
  far: number
  className?: string
}) {
  const frame = useRef<HTMLDivElement>(null)
  const slides = useRef(new Map<number, HTMLDivElement>())
  const touch = useRef<Touch | null>(null)
  const place = useRef({ x: 0, deg: 0 })
  const quiet = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  // The two beside it, from the moment a finger is down
  const [near, setNear] = useState(false)
  const [was, setWas] = useState(index)
  // The one shown before, on its way out
  const [leaving, setLeaving] = useState<number | null>(null)
  if (was !== index) {
    setWas(index)
    setLeaving(!still() && Math.abs(index - was) === 1 ? was : null)
  }
  const shown = [...new Set([index, ...(near ? [index - 1, index + 1] : []), ...(leaving === null ? [] : [leaving])])].filter((i) => i >= 0 && i < count).sort((a, b) => a - b)

  const width = () => (frame.current?.clientWidth ?? 0) + GAP
  const pose = (i: number, x: number, deg: number) => `translateX(${(i - index) * width() + x}px) rotateY(${deg}deg)`
  const set = (x: number, deg: number) => {
    place.current = { x, deg }
    for (const [i, el] of slides.current) void move(el, { transform: pose(i, x, deg) }, 0)
  }
  const glide = (x: number, ms: number, from?: { x: number; deg: number }) => {
    place.current = { x, deg: 0 }
    return Promise.all(
      Array.from(slides.current, ([i, el]) => move(el, { transform: pose(i, x, 0) }, ms, { from: from && { transform: pose(i, from.x, from.deg) } })),
    ).then((all) => all.every(Boolean))
  }
  /**
   * As it stands when nothing moves: one photo, no movement on it. The others wait beside it until they are gone from the page, a frame
   * or two later: without their place they would lie over it.
   */
  const rest = () => {
    place.current = { x: 0, deg: 0 }
    for (const [i, el] of slides.current) {
      void move(el, { transform: i === index ? 'none' : pose(i, 0, 0) }, 0)
      if (i === index) el.style.transform = ''
    }
    setNear(false)
    setLeaving(null)
  }
  const back = () => void glide(0, BACK_MS).then((there) => there && !touch.current && rest())

  // The ones beside it stand in their places before they are first seen
  useLayoutEffect(() => {
    if (near && leaving === null) set(place.current.x, place.current.deg)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when they come
  }, [near])
  const before = useRef(index)
  useLayoutEffect(() => {
    const old = before.current
    before.current = index
    if (old === index) return
    const el = slides.current.get(old)
    if (leaving === null || !el) {
      rest()
      return
    }
    // From where the old one is at this moment, in the middle of a movement too
    const x = shiftX(el) + (index - old) * width()
    void glide(0, NEXT_MS, { x, deg: place.current.deg }).then((there) => there && !touch.current && rest())
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when another photo is chosen
  }, [index])
  useEffect(() => () => clearTimeout(quiet.current), [])

  const start = (e: TouchEvent) => {
    if (e.touches.length !== 1) {
      const moved = touch.current?.from != null
      touch.current = null
      clearTimeout(quiet.current)
      if (moved) back()
      return
    }
    const { clientX: x, clientY: y } = e.touches[0]
    // A new finger: the photo still sliding is there at once
    if (!still() && (leaving !== null || place.current.x !== 0)) rest()
    touch.current = { x, y, from: null, lastX: x, lastAt: e.timeStamp, speed: 0 }
    if (!still() && count > 1) setNear(true)
  }
  /** Whether the finger goes sideways by now; up or down: it isn't ours. */
  const sideways = (t: Touch, x: number, y: number): boolean => {
    if (t.from !== null) return true
    const [dx, dy] = [Math.abs(x - t.x), Math.abs(y - t.y)]
    if (dy > LOCK_PX && dy >= dx) {
      touch.current = null
      rest()
      return false
    }
    if (dx <= LOCK_PX || dx <= dy) return false
    t.from = t.x + (x > t.x ? LOCK_PX : -LOCK_PX)
    return true
  }
  /** Answers whether the move is ours and not the page's. */
  const drag = (e: globalThis.TouchEvent): boolean => {
    const t = touch.current
    if (!t || count < 2) return false
    const { clientX: x, clientY: y } = e.touches[0]
    if (still()) return Math.abs(x - t.x) > Math.max(LOCK_PX, Math.abs(y - t.y))
    if (!sideways(t, x, y)) return false
    const dt = Math.max(1, e.timeStamp - t.lastAt)
    t.speed += ((x - t.lastX) / dt - t.speed) * (1 - Math.exp(-dt / 45))
    t.lastX = x
    t.lastAt = e.timeStamp
    let to = x - t.from!
    // Nothing further that way: a short pull
    const end = (to > 0 && index === 0) || (to < 0 && index === count - 1)
    if (end) to = Math.sign(to) * Math.min(48, Math.abs(to) / 3)
    const lean = end ? 0 : Math.max(-1, Math.min(1, t.speed / fullSpeed)) * maxDeg
    const { deg } = place.current
    set(to, deg + (lean - deg) * (1 - Math.exp(-dt / 40)))
    clearTimeout(quiet.current)
    quiet.current = setTimeout(() => {
      if (!touch.current) return
      touch.current.speed = 0
      void glide(place.current.x, 120)
    }, 50)
    return true
  }
  const latestDrag = useRef(drag)
  useEffect(() => {
    latestDrag.current = drag
  })
  // Said to the browser that the move is taken, which React's own listener can't. Else a quick swipe still counts as a page rolling on
  // for a while, and the tap that would stop it, on an arrow, is lost
  useEffect(() => {
    const el = frame.current
    const onMove = (e: globalThis.TouchEvent) => {
      if (latestDrag.current(e) && e.cancelable) e.preventDefault()
    }
    el?.addEventListener('touchmove', onMove, { passive: false })
    return () => el?.removeEventListener('touchmove', onMove)
  }, [])
  const end = (e: TouchEvent) => {
    const t = touch.current
    touch.current = null
    clearTimeout(quiet.current)
    const at = e.changedTouches[0]
    if (!t || !at) return
    const dx = at.clientX - t.x
    const next = index + (dx < 0 ? 1 : -1)
    const on = Math.abs(dx) >= far && next >= 0 && next < count
    if (still()) {
      if (on) onIndex(next)
      return
    }
    if (!sideways(t, at.clientX, at.clientY)) {
      if (t.from === null) rest()
      return
    }
    if (on) onIndex(next)
    else back()
  }
  const cancel = () => {
    if (!touch.current) return
    touch.current = null
    clearTimeout(quiet.current)
    if (!still()) back()
  }

  const moves = near || leaving !== null
  return (
    <div
      ref={frame}
      className={`touch-pan-y touch-pinch-zoom ${moves ? 'overflow-hidden [perspective:900px]' : ''} ${className}`}
      onTouchStart={start}
      onTouchEnd={end}
      onTouchCancel={cancel}
    >
      {shown.map((i) => (
        <div
          key={i}
          ref={(el) => {
            if (el) slides.current.set(i, el)
            else slides.current.delete(i)
          }}
          aria-hidden={i === index ? undefined : true}
          inert={i !== index}
          data-slide={i === index ? 'shown' : 'near'}
          className={`absolute inset-0 ${moves ? 'will-change-transform' : ''}`}
        >
          {render(i, i !== index)}
        </div>
      ))}
    </div>
  )
}
