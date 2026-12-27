import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'

/** Whether this person said yes to sending their place and the salon's to Google; kept with the account. */
export interface DirectionsYes {
  allowed: boolean
  since: string | null
}

const yesKey = ['me', 'directions'] as const

export function useDirectionsYes(enabled = true) {
  return useQuery({ queryKey: yesKey, queryFn: () => api<DirectionsYes>('GET', '/api/v1/me/directions'), enabled, staleTime: 60_000 })
}

export function useSetDirectionsYes() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (allowed: boolean) => api<DirectionsYes>('PUT', '/api/v1/me/directions', { body: { allowed } }),
    onSuccess: (now) => qc.setQueryData<DirectionsYes>(yesKey, now),
  })
}

/** The server said that there is no yes any more: kept so, and a read still on its way (older than that answer) isn't waited for. */
export function useDirectionsTakenBack() {
  const qc = useQueryClient()
  return () => {
    void qc.cancelQueries({ queryKey: yesKey })
    qc.setQueryData<DirectionsYes>(yesKey, { allowed: false, since: null })
  }
}

/** The way from here to a salon, as Google gave it to our server. In the memory of the screen that asked, and nowhere else. */
export interface TheWay {
  mode: 'WALK' | 'TWO_WHEELER'
  metres: number
  seconds: number
  /** Google's encoded line, precision 5 */
  line: string
  /** Google's own warnings, to be shown with the way */
  warnings: string[]
}

/**
 * Asked once each time the screen opens and again only on a tap (each is a call to Google). 409 DIRECTIONS_YES_NEEDED, NO_ROUTE; 429
 * DIRECTIONS_LIMIT; 503 DIRECTIONS_OFF, DIRECTIONS_UNAVAILABLE; 404 SALON_NOT_FOUND; 400 VALIDATION_FAILED (not in India).
 */
export function askTheWay(v: { fromLat: number; fromLng: number; salonId: string }): Promise<TheWay> {
  return api<TheWay>('POST', '/api/v1/directions', { body: v })
}
