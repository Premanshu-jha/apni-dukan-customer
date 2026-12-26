import { useEffect, useState } from 'react'

/**
 * The time now, looked at again every quarter of a minute and at once on coming back to the app (a hidden one's timers sleep): what a
 * screen shows follows the clock while it is open.
 */
export function useNow(every = 15_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const look = () => {
      if (document.visibilityState === 'visible') setNow(Date.now())
    }
    const timer = setInterval(() => setNow(Date.now()), every)
    document.addEventListener('visibilitychange', look)
    window.addEventListener('focus', look)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', look)
      window.removeEventListener('focus', look)
    }
  }, [every])
  return now
}
