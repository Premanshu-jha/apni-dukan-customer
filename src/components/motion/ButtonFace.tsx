import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { fade, move } from './move'

/** How a button shows that it works, and that it is done. */
export interface Progress {
  /** The server said yes: a tick, once, then the words again. Never before that, and never on anything about paying */
  done?: boolean
  /** Still waiting after this long: the words come back beside the loader */
  wordsBackAfter?: number
  /** How long the tick stays */
  tickMs?: number
  /** A word beside the tick ("Saved.") */
  savedWord?: string
  /** Taps do nothing for so long after the tick came; as long as it stays when left out */
  lockMs?: number
}

/** A tick, drawn by the style: a copy of it draws itself again (a panel that leaves). `ms`, `wait`: how long and when; 0: simply there. */
export function DrawnTick({ size, ms, wait = 0 }: { size?: number; ms: number; wait?: number }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" width={size ?? '100%'} height={size ?? '100%'} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className={ms > 0 ? 'm-tick' : undefined} style={{ '--m-draw': `${ms}ms`, '--m-wait': `${wait}ms` } as React.CSSProperties}>
      <path pathLength={1} d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  )
}

/**
 * A button's words, its loader and its tick in one place, so that the button never changes its size: the words keep it while they
 * aren't seen, and stay its name for a screen reader.
 */
export function ButtonFace({ busy, done = false, wordsBackAfter = 2500, tickMs = 300, savedWord, lockMs, children }: Progress & { busy: boolean; children: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null)
  const words = useRef<HTMLSpanElement>(null)
  const loader = useRef<HTMLSpanElement>(null)
  const tick = useRef<HTMLSpanElement>(null)
  const state = done ? 'done' : busy ? 'busy' : 'words'
  const shown = useRef<string>('words')
  useLayoutEffect(() => {
    const [w, l, k] = [words.current, loader.current, tick.current]
    if (!w || !l || !k || shown.current === state) return
    shown.current = state
    let gone = false
    const loaderOff = () => void fade(l, 0, 120).then((there) => there && !gone && (l.style.display = 'none'))
    const wordsBack = (ms: number) => {
      void fade(w, 1, ms)
      void move(w, { transform: 'none' }, ms)
      void fade(k, 0, ms).then((there) => there && !gone && (k.style.display = 'none'))
    }
    let timer: ReturnType<typeof setTimeout> | undefined
    if (state === 'busy') {
      k.style.display = 'none'
      l.style.display = 'block'
      void move(l, { transform: 'none' }, 0)
      void fade(w, 0, 120)
      void fade(l, 1, 120)
      timer = setTimeout(() => {
        const [half, em] = [w.offsetWidth / 2, l.offsetWidth]
        const room = 8 + em * 0.8
        void fade(w, 1, 150)
        void move(w, { transform: `translateX(${room / 2}px)` }, 150)
        void move(l, { transform: `translateX(${-half - room / 2 + em * 0.4}px) scale(0.8)` }, 150)
      }, wordsBackAfter)
    } else if (state === 'done') {
      loaderOff()
      // A quick answer: the words are still seen. "Saved." comes when they are gone, never across them
      const wait = savedWord && getComputedStyle(w).opacity !== '0' ? 80 : 0
      void fade(w, 0, 80)
      k.style.display = 'inline-flex'
      if (savedWord) {
        void move(k, { opacity: '1' }, 200, { ease: 'linear', delay: wait, from: { opacity: '0' } })
        void move(k, { transform: 'none' }, 200, { delay: wait, from: { transform: 'scale(0.8)' } })
      } else void fade(k, 1, 80)
      timer = setTimeout(() => wordsBack(150), wait + tickMs)
    } else {
      loaderOff()
      wordsBack(120)
    }
    return () => {
      gone = true
      clearTimeout(timer)
    }
  }, [state, wordsBackAfter, tickMs, savedWord])
  // A tap on the tick was meant for the button as it was before
  useEffect(() => {
    const button = box.current?.closest('button')
    if (!done || !button) return
    const eat = (e: Event) => {
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    const free = () => button.removeEventListener('click', eat, true)
    button.addEventListener('click', eat, true)
    const timer = setTimeout(free, lockMs ?? tickMs)
    return () => {
      clearTimeout(timer)
      free()
    }
  }, [done, lockMs, tickMs])
  return (
    <span ref={box} className="grid w-full place-items-center *:[grid-area:1/1]">
      <span ref={words} className="inline-flex max-w-full items-center justify-center gap-2">
        {children}
      </span>
      <span ref={loader} aria-hidden data-loader className="pointer-events-none h-[1.25em] w-[1.25em]" style={{ opacity: 0, display: 'none' }}>
        <span className="m-turn block h-full w-full" />
      </span>
      <span ref={tick} aria-hidden data-tick className="pointer-events-none items-center gap-2" style={{ opacity: 0, display: 'none' }}>
        {done && (
          <>
            <span className="block h-[1.25em] w-[1.25em]">
              <DrawnTick ms={savedWord ? 0 : 120} />
            </span>
            {/* Drawn by the style: the page has the word once, where it is said */}
            {savedWord && <span className="m-glyph" data-ch={savedWord} />}
          </>
        )}
      </span>
    </span>
  )
}
