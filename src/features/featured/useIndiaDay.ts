import { useEffect, useState } from 'react'
import { todayIst } from '../../lib/ist'

/** Today in India, looked at again whenever the app comes back to the front. */
export function useIndiaDay(): string {
  const [day, setDay] = useState(() => todayIst())
  useEffect(() => {
    const again = () => {
      if (document.visibilityState === 'visible') setDay(todayIst())
    }
    document.addEventListener('visibilitychange', again)
    return () => document.removeEventListener('visibilitychange', again)
  }, [])
  return day
}
