import { useSyncExternalStore } from 'react'

/** From here the phone's text counts as large (the Android and browser setting people use to read better). */
const LARGE = 1.18
/** A screen this low has no room to spare at large text (360x640, with the browser's own bars less). */
const SHORT_SCREEN = 700

/**
 * How much larger than usual the phone draws text, 1 when usual. Measured, not asked: a browser grows the page's base
 * size, while the Android app's web view grows the drawn letters and leaves every size the page can read as it was. So
 * a word is drawn at the base size, and its width compared with the same word on a canvas, which neither changes.
 */
export function textScale(): number {
  if (typeof document === 'undefined' || !document.body) return 1
  const word = 'Clozest 0123456789'
  const probe = document.createElement('span')
  probe.textContent = word
  probe.setAttribute('aria-hidden', 'true')
  probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font:400 1rem sans-serif;letter-spacing:0'
  document.body.append(probe)
  const drawn = probe.getBoundingClientRect().width
  probe.remove()
  let usual = 0
  try {
    const pen = document.createElement('canvas').getContext('2d')
    if (pen) {
      pen.font = '400 16px sans-serif'
      usual = pen.measureText(word).width
    }
  } catch {
    /* no canvas: taken as usual */
  }
  return drawn > 0 && usual > 0 ? drawn / usual : 1
}

const read = () => window.innerHeight < SHORT_SCREEN && textScale() >= LARGE

let now: boolean | null = null
function subscribe(changed: () => void) {
  // Another text size or a turned phone changes the window's size, or the app was left to change it
  const again = () => {
    now = read()
    changed()
  }
  window.addEventListener('resize', again)
  document.addEventListener('visibilitychange', again)
  return () => {
    window.removeEventListener('resize', again)
    document.removeEventListener('visibilitychange', again)
    now = null
  }
}

/** Large text on a low screen: a screen that must show more than it has room for draws its pictures smaller. */
export function useTightScreen(): boolean {
  return useSyncExternalStore(subscribe, () => (now ??= read()), () => false)
}
