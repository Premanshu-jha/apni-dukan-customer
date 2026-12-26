import { useEffect, useState } from 'react'

/** The time now, looked at again every quarter of a minute: what a screen shows follows the clock while it is open. */
export function useNow(every = 15_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), every)
    return () => clearInterval(timer)
  }, [every])
  return now
}
