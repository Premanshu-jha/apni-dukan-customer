import { clockUnsure } from '../lib/serverClock'
import { useSession } from '../store/session'
import { refreshSession, refreshUnanswered } from './client'
import { saysOffline } from './errors'

const LOOK_EVERY_MS = 15_000
/** After a try the server answered with "busy" or "too many": not again before this. */
const AGAIN_AFTER_MS = 60_000

/**
 * The phone's clock was changed while the app is open (lib/serverClock.ts): a new token is asked for, which says what time it really is.
 * Looked at every quarter of a minute on the screen, and asked for when it was so twice running: a phone just woken gets a moment to find
 * its internet. One call for each change. No screen waits for it: until it comes, a cancel is never called free that may be late.
 *
 * A refresh whose answer is lost is dangerous after 30 seconds (./client, `unanswered`): there the asking again is done, and this watch
 * keeps still until a screen's own call has brought a new token. Called once, when the app starts; returns how to stop.
 */
export function watchClock(): () => void {
  let triedAt: number | null = null
  let seen = false
  const timer = window.setInterval(() => {
    const unsure = document.visibilityState === 'visible' && clockUnsure() && !saysOffline() && useSession.getState().status === 'signedIn'
    const before = seen
    seen = unsure
    if (!unsure || !before || refreshUnanswered()) return
    if (triedAt !== null && performance.now() - triedAt < AGAIN_AFTER_MS) return
    triedAt = performance.now()
    void refreshSession().then((ok) => {
      if (ok) triedAt = null   // the next change is a new one
    })
  }, LOOK_EVERY_MS)
  return () => window.clearInterval(timer)
}
