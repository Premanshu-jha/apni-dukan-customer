import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { isApiError } from './errors'
import type { BarberChoice, PhotoReport, SalonDetails, SalonService, Slots } from './types'

/** How often free times on screen are checked again. */
export const SLOTS_REFRESH_MS = 30_000

/** Every free-times list of every salon (to refresh them all when something changed). */
export const isSlotsKey = (key: readonly unknown[]) => key[0] === 'salons' && key[2] === 'slots'

export const salonKeys = {
  one: (id: string) => ['salons', id] as const,
  services: (id: string) => ['salons', id, 'services'] as const,
  slots: (id: string, services: string[], date: string, moving?: string, staffId?: string | null, anyone = false) =>
    ['salons', id, 'slots', [...services].sort(), date, moving ?? null, staffId ?? null, anyone] as const,
  barbers: (id: string, services: string[], date: string | null = null) => ['salons', id, 'barbers', [...services].sort(), date] as const,
}

export function useSalon(id: string) {
  return useQuery({
    queryKey: salonKeys.one(id),
    queryFn: () => api<SalonDetails>('GET', `/api/v1/salons/${id}`),
    staleTime: 60_000,
    enabled: id !== '',
  })
}

/**
 * Stops or allows again this salon's offer messages for me. The switch moves at once; a failure puts it back. Its
 * offers still show on its card and page either way.
 */
export function useSetOfferMessages(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (on: boolean) => api<{ on: boolean }>('PUT', `/api/v1/salons/${id}/offer-messages`, { body: { on } }),
    onMutate: (on) => {
      const before = qc.getQueryData<SalonDetails>(salonKeys.one(id))
      if (before) qc.setQueryData(salonKeys.one(id), { ...before, offerMessages: on })
      return { before }
    },
    onError: (_e, _on, ctx) => {
      const now = qc.getQueryData<SalonDetails>(salonKeys.one(id))
      if (now && ctx?.before) qc.setQueryData(salonKeys.one(id), { ...now, offerMessages: ctx.before.offerMessages })
    },
    // A refresh of the page while saving could have put the old value back: read it again
    onSettled: () => qc.invalidateQueries({ queryKey: salonKeys.one(id) }),
  })
}

/**
 * The salon with this link code or shop code (a walk-in's link, clozest.in/?from=<code>): its id, to open its page
 * (backend api.md §9). 404 SALON_NOT_FOUND (none, not a salon, not approved, hidden for not paying); 400
 * VALIDATION_FAILED (neither a link code nor 1 to 12 digits from 1001; a link code on a backend from before it); counts as a salon read (429 past 60 a minute).
 */
export function salonByCode(code: string): Promise<{ id: string }> {
  return api<{ id: string }>('GET', `/api/v1/salons/by-code/${encodeURIComponent(code)}`)
}

export function useSalonServices(id: string) {
  return useQuery({
    queryKey: salonKeys.services(id),
    queryFn: () => api<SalonService[]>('GET', `/api/v1/salons/${id}/services`),
    staleTime: 60_000,
  })
}

/**
 * "Something wrong with this photo?" (POST /salons/{id}/work-photos/{photoId}/reports). `hidden`: nobody sees it until our team has
 * looked; `already`: I told us of this photo before. One that is hidden, or gone meanwhile (404), leaves the page at once.
 */
export function useReportPhoto(salonId: string) {
  const qc = useQueryClient()
  const takeOff = (photoId: string) =>
    qc.setQueryData<SalonDetails>(salonKeys.one(salonId), (s) => s && { ...s, workPhotos: s.workPhotos?.filter((p) => p.id !== photoId) })
  return useMutation({
    mutationFn: ({ photoId, reason }: { photoId: string; reason: PhotoReport }) =>
      api<{ hidden: boolean; already: boolean }>('POST', `/api/v1/salons/${salonId}/work-photos/${photoId}/reports`, { body: { reason } }),
    onSuccess: (answer, { photoId }) => {
      if (answer.hidden) takeOff(photoId)
    },
    onError: (e, { photoId }) => {
      if (isApiError(e, 'PHOTO_NOT_FOUND')) takeOff(photoId)
    },
  })
}

/** How long a salon's barbers are kept before they are read again: names and photos hardly change (200 lists a day). */
export const BARBERS_STALE_MS = 5 * 60_000

/**
 * The barbers who do all of these services, to choose from. Read without a day, so one answer serves every day (who is
 * free is in the free times). Counts as a salon read, and 200 lists a day per person: kept 5 minutes. One who left in
 * between is found by the free times (409 BARBER_NOT_AVAILABLE).
 * @param date only for somebody who asked for women staff: also who is free that day (freeThatDay), a list for each day opened;
 *             the faces stay while the next day's comes
 */
export function useSalonBarbers(id: string, services: string[], date?: string | null) {
  const params = new URLSearchParams()
  services.forEach((s) => params.append('services', s))
  if (date) params.set('date', date)
  return useQuery({
    queryKey: salonKeys.barbers(id, services, date ?? null),
    queryFn: () => api<BarberChoice>('GET', `/api/v1/salons/${id}/barbers?${params.toString()}`),
    enabled: id !== '' && services.length > 0,
    staleTime: BARBERS_STALE_MS,
    placeholderData: date ? keepPreviousData : undefined,
  })
}

/**
 * @param moving a booking of mine being moved: the backend counts its own time as free
 * @param staffId only this barber's free times, the days coloured for him (409 BARBER_NOT_AVAILABLE when he left or
 *                doesn't do them all); none: anyone's
 * @param anyone she chose a woman for the booking being moved, and tapped "Anyone" herself: men's times too
 */
export function useSlots(id: string, services: string[], date: string, moving?: string, staffId?: string | null, anyone = false) {
  const params = new URLSearchParams()
  services.forEach((s) => params.append('services', s))
  params.set('date', date)
  if (moving) params.set('moving', moving)
  if (staffId) params.set('staffId', staffId)
  if (anyone) params.set('anyone', 'true')
  return useQuery({
    queryKey: salonKeys.slots(id, services, date, moving, staffId, anyone),
    queryFn: () => api<Slots>('GET', `/api/v1/salons/${id}/availability?${params.toString()}`),
    enabled: services.length > 0,
    staleTime: 15_000,
    // Others book and cancel all the time: while the times are on screen, check again every 30 s (and at once when
    // a message arrives, see main.tsx), so a time just taken goes and one just freed appears without a reload
    refetchInterval: SLOTS_REFRESH_MS,
    retry: false,
  })
}

/** The backend's default booking window (a salon whose owner never set one): today plus 7 days. */
export const DEFAULT_MAX_DAYS_AHEAD = 7

/**
 * How many day chips a salon gets: today plus its `maxDaysAhead` (the owner's setting, 1 to 30; the backend answers
 * OUTSIDE_WINDOW past it). Missing (not read yet, or an older backend) or out of range: today plus the backend's
 * default 7, so 8 chips.
 */
export function daysShown(maxDaysAhead: number | undefined): number {
  if (typeof maxDaysAhead !== 'number' || !Number.isInteger(maxDaysAhead) || maxDaysAhead < 1) return DEFAULT_MAX_DAYS_AHEAD + 1
  return Math.min(maxDaysAhead, 30) + 1
}
