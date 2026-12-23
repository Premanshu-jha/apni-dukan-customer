import { useEffect, type RefObject } from 'react'
import { cardsApi } from '../../api/cards'
import { ApiError } from '../../api/errors'

export type Seen = 'SHOWN' | 'OPENED' | 'LINK' | 'CALL'

/** Gathered for this long and sent together. */
const WAIT_MS = 3000
const MAX = 50

// Once for each card and thing while the app is open; the server counts once per message anyway
const told = new Set<string>()
let waiting: { id: string; what: Seen }[] = []
let timer: number | undefined

async function send() {
  window.clearTimeout(timer)
  timer = undefined
  const batch = waiting.splice(0, MAX)
  if (!batch.length) return
  try {
    await cardsApi.seen(batch)
  } catch (e) {
    // No internet, too many or the server busy: kept, and tried again. Anything else is dropped (only a count)
    if (e instanceof ApiError && (e.status === 0 || e.status === 429 || e.status >= 500)) waiting.unshift(...batch)
  }
  if (waiting.length) later()
}

function later() {
  timer ??= window.setTimeout(() => void send(), WAIT_MS)
}

export function seen(id: string, what: Seen) {
  const key = `${id}|${what}`
  if (told.has(key)) return
  told.add(key)
  waiting.push({ id, what })
  // A tap on the link or Call leaves the app, and Android may end it while it is away: sent at once
  if (what === 'LINK' || what === 'CALL') void send()
  else later()
}

// The app is being left: what waits goes now
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && waiting.length) void send()
  })
}

/** For tests: as if the app had just been opened. */
export function forgetSeen() {
  told.clear()
  waiting = []
  window.clearTimeout(timer)
  timer = undefined
}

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
