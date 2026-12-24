import { ApiError } from '../api/errors'

export type Seen = 'SHOWN' | 'OPENED' | 'LINK' | 'CALL'

/** Gathered for this long and sent together. */
const WAIT_MS = 3000
const MAX = 50

/**
 * Counts what was seen and sends it in batches (salon cards in messages, and ads, each with its own call). Once for
 * each card and thing while the app is open; with `period` (ads: the day in India), once in each, as an app can stay
 * open for days and the server gives the ads in turn by what was seen.
 */
export function seenCounter(post: (batch: { id: string; what: Seen }[]) => Promise<unknown>, period: () => string = () => '') {
  const told = new Set<string>()
  let waiting: { id: string; what: Seen }[] = []
  let timer: number | undefined

  async function send() {
    window.clearTimeout(timer)
    timer = undefined
    const batch = waiting.splice(0, MAX)
    if (!batch.length) return
    try {
      await post(batch)
    } catch (e) {
      // No internet, too many or the server busy: kept, and tried again. Anything else is dropped (only a count)
      if (e instanceof ApiError && (e.status === 0 || e.status === 429 || e.status >= 500)) waiting.unshift(...batch)
    }
    if (waiting.length) later()
  }

  function later() {
    timer ??= window.setTimeout(() => void send(), WAIT_MS)
  }

  // The app is being left: what waits goes now
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && waiting.length) void send()
    })
  }

  return {
    seen(id: string, what: Seen) {
      const key = `${id}|${what}|${period()}`
      if (told.has(key)) return
      told.add(key)
      waiting.push({ id, what })
      // A tap on the link or Call leaves the app, and Android may end it while it is away: sent at once
      if (what === 'LINK' || what === 'CALL') void send()
      else later()
    },
    /** For tests: as if the app had just been opened. */
    forget() {
      told.clear()
      waiting = []
      window.clearTimeout(timer)
      timer = undefined
    },
  }
}
