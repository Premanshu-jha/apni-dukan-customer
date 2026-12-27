import { useCallback, useEffect, useState } from 'react'
import type { Point } from './googleMap'

export interface MyPlace extends Point {
  /** Metres, as the phone says. */
  accuracy: number
}
export type PlaceProblem = 'denied' | 'unavailable' | 'timeout' | 'unsupported'

/**
 * Where the phone is, followed while `on`: in this screen's memory only, never kept. A problem after a first answer (a tunnel) keeps
 * the last one.
 */
export function useMyPlace(on: boolean): { at: MyPlace | null; problem: PlaceProblem | null; again: () => void } {
  const [at, setAt] = useState<MyPlace | null>(null)
  const [problem, setProblem] = useState<PlaceProblem | null>(null)
  const [tries, setTries] = useState(0)
  useEffect(() => {
    if (!on || !('geolocation' in navigator)) return
    const id = navigator.geolocation.watchPosition(
      ({ coords }) => {
        setAt({ lat: coords.latitude, lng: coords.longitude, accuracy: Math.round(coords.accuracy) })
        setProblem(null)
      },
      (e) => setProblem(e.code === e.PERMISSION_DENIED ? 'denied' : e.code === e.TIMEOUT ? 'timeout' : 'unavailable'),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 10_000 },
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [on, tries])
  const again = useCallback(() => {
    setProblem(null)
    setTries((n) => n + 1)
  }, [])
  return { at: on ? at : null, problem: at ? null : 'geolocation' in navigator ? problem : 'unsupported', again }
}
