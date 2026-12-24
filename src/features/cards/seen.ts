import { useEffect, type RefObject } from 'react'
import { cardsApi } from '../../api/cards'
import { seenCounter, type Seen } from '../../lib/seenCounter'

export type { Seen }

const counter = seenCounter((batch) => cardsApi.seen(batch))
export const seen = counter.seen
export const forgetSeen = counter.forget

/** SHOWN once the picture is really on the screen (not one further down a list that was never scrolled to). */
export function useShown(ref: RefObject<Element | null>, id: string | null) {
  useEffect(() => {
    const el = ref.current
    if (!el || !id) return
    if (typeof IntersectionObserver === 'undefined') {
      seen(id, 'SHOWN')
      return
    }
    const watch = new IntersectionObserver(
      (found) => {
        if (!found.some((x) => x.isIntersecting)) return
        seen(id, 'SHOWN')
        watch.disconnect()
      },
      { threshold: 0.5 },
    )
    watch.observe(el)
    return () => watch.disconnect()
  }, [ref, id])
}
