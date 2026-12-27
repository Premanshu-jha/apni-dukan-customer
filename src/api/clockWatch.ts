import { clockMoved } from '../lib/serverClock'
import { useSession } from '../store/session'
import { refreshSession } from './client'
import { saysOffline } from './errors'

const LOOK_EVERY_MS = 15_000
/** After a try that brought no new time (no answer, a busy server): not again before this. */
const AGAIN_AFTER_MS = 60_000

/**
 * The phone's clock was changed while the app is open (lib/serverClock.ts): a new token is asked for, which says what time it really is.
 * Looked at on coming back to the app and every quarter of a minute on the screen; one call for each change, then at most one a minute
 * while it fails. Nothing waits for it, and no answer leaves the session as it is (refreshSession). Called once, when the app starts;
 * returns how to stop.
 */
export function watchClock(): () => void {
  let triedAt: number | null = null
  const look = () => {
    if (document.visibilityState !== 'visible' || !clockMoved() || saysOffline() || useSession.getState().status !== 'signedIn') return
    if (triedAt !== null && performance.now() - triedAt < AGAIN_AFTER_MS) return
    triedAt = performance.now()
    void refreshSession().then((ok) => {
      if (ok) triedAt = null   // the next change is a new one
    })
  }
  const timer = window.setInterval(look, LOOK_EVERY_MS)
  document.addEventListener('visibilitychange', look)
  window.addEventListener('focus', look)
  window.addEventListener('online', look)
  return () => {
    window.clearInterval(timer)
    document.removeEventListener('visibilitychange', look)
    window.removeEventListener('focus', look)
    window.removeEventListener('online', look)
  }
}
