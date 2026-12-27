import { useSyncExternalStore } from 'react'

function follow(changed: () => void) {
  window.addEventListener('online', changed)
  window.addEventListener('offline', changed)
  return () => {
    window.removeEventListener('online', changed)
    window.removeEventListener('offline', changed)
  }
}

/** Whether the phone says it has internet: screens then say that what they show may be out of date. */
export function useOnline(): boolean {
  return useSyncExternalStore(follow, () => navigator.onLine)
}
