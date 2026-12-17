import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'

/** A birthday, day and month only (backend SalonWhatsApp.Birthday; api.md §1.7). */
export interface Birthday {
  month: number
  day: number
}

const KEY = ['me', 'birthday'] as const

/** My own birthday, or null when none (GET answers JSON null, or nothing). */
export function useBirthday() {
  return useQuery({
    queryKey: KEY,
    queryFn: async () => (await api<Birthday | null | undefined>('GET', '/api/v1/me/birthday')) ?? null,
    staleTime: 60_000,
  })
}

/** Saves it (400 VALIDATION_FAILED for a day the month doesn't have; 29 Feb is fine). */
export function useSetBirthday() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (b: Birthday) => api<Birthday>('PUT', '/api/v1/me/birthday', { body: { month: b.month, day: b.day } }),
    onSuccess: (saved) => qc.setQueryData(KEY, saved),
  })
}

/** Removes it at once (the withdrawal: salons no longer see it). 204. */
export function useRemoveBirthday() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api<void>('DELETE', '/api/v1/me/birthday'),
    onSuccess: () => qc.setQueryData(KEY, null),
  })
}
