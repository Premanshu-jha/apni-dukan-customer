import { useEffect, useState } from 'react'
import { onClockRead, serverNow } from './serverClock'

/**
 * The time now (the server's: ./serverClock), looked at again every quarter of a minute and at once on coming back to the app (a hidden one's timers sleep): what a
 * screen shows follows the clock while it is open.
 */
export function useNow(every = 15_000): number {
  const [now, setNow] = useState(() => serverNow())
  useEffect(() => {
    const look = () => {
      if (document.visibilityState === 'visible') setNow(serverNow())
    }
    const timer = setInterval(() => setNow(serverNow()), every)
    document.addEventListener('visibilitychange', look)
    window.addEventListener('focus', look)
    const stop = onClockRead(look)
    return () => {
      clearInterval(timer)
      stop()
      document.removeEventListener('visibilitychange', look)
      window.removeEventListener('focus', look)
    }
  }, [every])
  return now
}
