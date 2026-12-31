import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { ButtonFace } from './ButtonFace'
import { move } from './move'

/**
 * A button that acts when it is held for `ms`; a fill under its words shows how far. An extra way beside an ordinary button, never
 * the only one, and not drawn at all with "Remove animations" (the caller asks useStill).
 * It stops, and nothing is sent, when the finger lifts, slides `slop` px off, or scrolls, on a second finger, when the app is left,
 * or when `words` change: nobody agrees to what they haven't read. Held to the end it acts once, without waiting for the finger to
 * lift, and that lift does nothing, here or on the page that comes.
 * @param ready    asked when a finger comes down; one put down before that never counts, however long it stays
 * @param onShort  let go before the end, on the button: say how it works
 * @param onKey    a click without a finger (keyboard, screen reader)
 * @param words    what the person has read; a change stops the hold
 * @param saying   said to a screen reader while it is sent, as the loader is only drawn
 * @param about    the id of the line that says how it works
 */
export function HoldButton({ ms, slop, ready, onHeld, onShort, onKey, words, busy = false, done = false, off = false, saying, about, fill = 'bg-bad/34', lit = 'text-ink', className = '', children }: {
  ms: number
  slop: number
  ready: (button: HTMLButtonElement) => boolean
  onHeld: () => void
  onShort: () => void
  onKey: () => void
  words: string
  busy?: boolean
  done?: boolean
  /** Can't be used now */
  off?: boolean
  saying?: ReactNode
  about?: string
  fill?: string
  /** The words' colour on the fill */
  lit?: string
  className?: string
  children: ReactNode
}) {
  const button = useRef<HTMLButtonElement>(null)
  const bar = useRef<HTMLSpanElement>(null)
  const [holding, setHolding] = useState(false)
  const hold = useRef<{ stop: () => void; id: number } | null>(null)
  const latest = useRef({ onHeld, onShort })
  useEffect(() => {
    latest.current = { onHeld, onShort }
  })
  const stop = useCallback(() => hold.current?.stop(), [])
  // Other words than those that were read, or the panel gone: the hold is over
  useEffect(() => stop, [words, stop])

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    const el = button.current
    if (e.button > 0 || busy || done || off || !el) return
    // A second finger on it is no hold (its own listener has just stopped the first)
    if (hold.current || !e.isPrimary || !ready(el)) return
    try {
      el.setPointerCapture(e.pointerId)
    } catch {
      /* the finger is gone already */
    }
    const id = e.pointerId
    const off_ = new AbortController()
    const on = { capture: true, signal: off_.signal }
    const end = (back: boolean) => {
      clearTimeout(timer)
      off_.abort()
      hold.current = null
      setHolding(false)
      if (back && bar.current) void move(bar.current, { transform: 'scaleX(0)' }, 150, { ease: 'ease-out' })
    }
    const timer = setTimeout(() => {
      end(false)
      swallowLift(id)
      latest.current.onHeld()
    }, ms)
    hold.current = { id, stop: () => end(true) }
    window.addEventListener('pointerup', (up) => {
      if (up.pointerId !== id) return
      end(true)
      const over = noClick()
      setTimeout(() => over.abort(), CLICK_MS)
      latest.current.onShort()
    }, on)
    window.addEventListener('pointermove', (m) => {
      if (m.pointerId !== id) return
      const r = el.getBoundingClientRect()
      if (m.clientX < r.left - slop || m.clientX > r.right + slop || m.clientY < r.top - slop || m.clientY > r.bottom + slop) end(true)
    }, on)
    window.addEventListener('pointercancel', () => end(true), on)
    window.addEventListener('pointerdown', () => end(true), on)
    window.addEventListener('scroll', () => end(true), on)
    // The window's own; a text field that loses the focus to this button is heard here too
    window.addEventListener('blur', (b) => !(b.target instanceof Node) && end(true), on)
    document.addEventListener('visibilitychange', () => end(true), on)
    setHolding(true)
    if (bar.current) void move(bar.current, { transform: 'scaleX(1)' }, ms, { ease: 'linear', from: { transform: 'scaleX(0)' } })
  }
  // Sent: the fill goes. Failed: it starts empty again
  useEffect(() => {
    const el = bar.current
    if (!el || !(busy || done)) return
    void move(el, { opacity: '0' }, 120, { ease: 'linear' })
    return () => {
      void move(el, { transform: 'scaleX(0)', opacity: '1' }, 0)
    }
  }, [busy, done])

  return (
    <button
      ref={button}
      type="button"
      // Never `disabled` while it is sent: the finger still on it must keep telling when it lifts
      disabled={off}
      aria-busy={busy || undefined}
      aria-disabled={busy || done || undefined}
      aria-describedby={about}
      onPointerDown={down}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        if (e.detail === 0 && !busy && !done) onKey()
      }}
      className={`m-hold ${className}`}
    >
      {busy && saying}
      <span ref={bar} aria-hidden data-fill className={`pointer-events-none absolute inset-0 origin-left ${fill}`} style={{ transform: 'scaleX(0)' }} />
      <span className={`relative flex w-full transition-colors duration-150 ${holding ? lit : ''}`}>
        <ButtonFace busy={busy} done={done}>
          {children}
        </ButtonFace>
      </span>
    </button>
  )
}

/** How long after a lift the click that some phones make of it can still come. */
const CLICK_MS = 60

/** Until it is over, or another finger comes, a click made by a finger lands on nothing: it would hit whatever has come in the button's place. */
function noClick(): AbortController {
  const over = new AbortController()
  const on = { capture: true, signal: over.signal }
  window.addEventListener('click', (e) => {
    if (e.detail === 0) return
    e.preventDefault()
    e.stopImmediatePropagation()
  }, on)
  window.addEventListener('pointerdown', () => over.abort(), on)
  return over
}

/** After a full hold the finger is still down: its lift, and the click of it, land on nothing. The next tap counts. */
function swallowLift(id: number) {
  const over = noClick()
  const lifted = (e: globalThis.PointerEvent) => {
    if (e.pointerId === id) setTimeout(() => over.abort(), CLICK_MS)
  }
  for (const type of ['pointerup', 'pointercancel'] as const) window.addEventListener(type, lifted, { capture: true, signal: over.signal })
}
