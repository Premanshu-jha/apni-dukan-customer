import { useEffect, type RefObject } from 'react'
import { adSeen } from './model'

/** How long at least half of the picture must really be on the screen. */
export const SEEN_AFTER_MS = 3000
/** The tab bar covers the foot of the screen: what is under it isn't on screen. */
const UNDER_TABS = '0px 0px -64px 0px'

/**
 * Counts an ad as shown once at least half of its picture has been on the screen for 3 seconds in one go: not while
 * the app is in the background, nor while something lies over it (`covered`).
 */
export function useSeenOnScreen(ref: RefObject<Element | null>, id: string, covered: boolean) {
  useEffect(() => {
    const el = ref.current
    if (!el || covered || typeof IntersectionObserver === 'undefined') return
    let visible = false
    let timer: number | undefined
    const stop = () => {
      window.clearTimeout(timer)
      timer = undefined
    }
    const start = () => {
      if (visible && timer === undefined && document.visibilityState === 'visible') timer = window.setTimeout(() => adSeen(id, 'SHOWN'), SEEN_AFTER_MS)
    }
    const watch = new IntersectionObserver(
      (found) => {
        visible = found.some((x) => x.isIntersecting && x.intersectionRatio >= 0.5)
        if (visible) start()
        else stop()
      },
      { threshold: 0.5, rootMargin: UNDER_TABS },
    )
    watch.observe(el)
    const onVisibility = () => (document.visibilityState === 'visible' ? start() : stop())
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      stop()
      watch.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [ref, id, covered])
}
