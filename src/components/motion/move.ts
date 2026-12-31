import { useSyncExternalStore } from 'react'

/*
 * The one way anything moves in the app (this folder is the same in both apps: every number comes in from outside).
 * 1. Starts from where it is now: a new call ends the old movement and goes on from there. Nothing queues.
 * 2. The final state is set first and the movement plays over it: if it never runs, the screen is still right.
 * 3. What is drawn only to move is aria-hidden and takes no taps.
 * 4. "Remove animations" is read at each call: then the final state at once.
 */

/** Arriving, or moving to a new place. */
export const EASE_IN = 'cubic-bezier(0.2, 0, 0, 1)'
/** Leaving. */
export const EASE_OUT = 'cubic-bezier(0.4, 0, 1, 1)'

const STILL = '(prefers-reduced-motion: reduce)'

/** Nothing may move now: the phone's "Remove animations", or a browser that can't (then everything is simply there). */
export function still(): boolean {
  return typeof Element.prototype.animate !== 'function' || window.matchMedia?.(STILL).matches === true
}

/** The same, for a part that isn't drawn at all then; follows the setting while the app is open. */
export function useStill(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const query = window.matchMedia?.(STILL)
      query?.addEventListener?.('change', changed)
      return () => query?.removeEventListener?.('change', changed)
    },
    still,
    () => true,
  )
}

type Look = Partial<Record<'opacity' | 'transform' | 'clipPath' | 'borderRadius' | 'strokeDashoffset', string>>
type Key = keyof Look

/** What moves now, by element and property. */
const moving = new WeakMap<Element, Map<Key, Animation>>()

export interface How {
  ease?: string
  delay?: number
  /** Where it starts, when that isn't where it is now */
  from?: Look
}

/** Moves an element to `to`. Answers true once it is there, false when a newer movement took over. */
export function move(el: HTMLElement | SVGElement, to: Look, ms: number, { ease = EASE_IN, delay = 0, from }: How = {}): Promise<boolean> {
  const keys = Object.keys(to) as Key[]
  const now = getComputedStyle(el)
  const start = keys.map((k) => from?.[k] ?? now[k])
  const own = moving.get(el) ?? new Map<Key, Animation>()
  moving.set(el, own)
  for (const k of keys) {
    own.get(k)?.cancel()
    own.delete(k)
    el.style[k] = to[k]!
  }
  if (still() || ms <= 0) return Promise.resolve(true)
  return Promise.all(
    keys.map((k, i) => {
      const run = el.animate([{ [k]: start[i] }, { [k]: to[k]! }], { duration: ms, delay, easing: ease, fill: 'backwards' })
      own.set(k, run)
      return run.finished.then(
        () => {
          if (own.get(k) === run) own.delete(k)
          return true
        },
        () => false,
      )
    }),
  ).then((all) => all.every(Boolean))
}

/** Every opacity change: the same speed all the way. */
export const fade = (el: HTMLElement | SVGElement, opacity: number, ms: number, from?: number) =>
  move(el, { opacity: String(opacity) }, ms, { ease: 'linear', from: from === undefined ? undefined : { opacity: String(from) } })

/** How far an element is moved sideways at this moment, in the middle of a movement too. */
export function shiftX(el: Element): number {
  const t = getComputedStyle(el).transform
  return t && t !== 'none' ? new DOMMatrixReadOnly(t).m41 : 0
}
