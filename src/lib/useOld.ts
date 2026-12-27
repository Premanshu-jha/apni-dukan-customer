import { useEffect, useState } from 'react'
import { serverNow } from './serverClock'

/** Coming back to a list of salons after longer than this, "This list is from …" offers Refresh. Nothing moves by itself. */
const OLD_AFTER_MS = 5 * 60_000

/** Read over 5 minutes ago when they came back to it (to the app, or to Home); while they stay on it, nothing is said. */
export function useOld(readAt: number | null): boolean {
  const [old, setOld] = useState(false)
  useEffect(() => {
    if (readAt === null) return
    const look = () => {
      if (document.visibilityState === 'visible') setOld(serverNow() - readAt > OLD_AFTER_MS)
    }
    look()
    document.addEventListener('visibilitychange', look)
    window.addEventListener('focus', look)
    return () => {
      document.removeEventListener('visibilitychange', look)
      window.removeEventListener('focus', look)
    }
  }, [readAt])
  return old
}
