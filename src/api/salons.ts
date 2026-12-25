import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { ApiError, retryDelay, retryRead } from './errors'
import { NO_FILTERS, filterParams, type Filters } from '../lib/salonFilters'
import type { BarberChoice, SalonDetails, SalonService, SalonSummary, Slots } from './types'

const round6 = (n: number) => Math.round(n * 1e6) / 1e6

/** How often free times on screen are checked again. */
export const SLOTS_REFRESH_MS = 30_000

/** Every free-times list of every salon (to refresh them all when something changed). */
export const isSlotsKey = (key: readonly unknown[]) => key[0] === 'salons' && key[2] === 'slots'

export const salonKeys = {
  /** q: the search sent (searchQuery), '' for none: each search has its own pages, cached on their own. */
  near: (lat: number, lng: number, q = '', filters: Filters = NO_FILTERS) => ['salons', 'near', round6(lat), round6(lng), q, filterParams(filters)] as const,
  /** How many salons a search and its filters give (the Filter button's number). */
  count: (lat: number, lng: number, q = '', filters: Filters = NO_FILTERS) => ['salons', 'count', round6(lat), round6(lng), q, filterParams(filters)] as const,
  /** The city a name is searched in from here: a point to about a kilometre, for as long as the app is open. */
  city: (lat: number, lng: number) => ['salons', 'city', lat.toFixed(2), lng.toFixed(2)] as const,
  one: (id: string) => ['salons', id] as const,
  services: (id: string) => ['salons', id, 'services'] as const,
  slots: (id: string, services: string[], date: string, moving?: string, staffId?: string | null) =>
    ['salons', id, 'slots', [...services].sort(), date, moving ?? null, staffId ?? null] as const,
  barbers: (id: string, services: string[]) => ['salons', id, 'barbers', [...services].sort()] as const,
}

/** Salons per page from the backend (BookingService.SALONS_PAGE); a shorter page is the last one. */
export const SALONS_PAGE = 30
/** How far around the customer salons are listed (BookingService.RADIUS_METRES). */
export const SALONS_RADIUS_KM = 2

/**
 * Salons near the customer, nearest first, a page at a time. The next page starts after the last salon's exact
 * distance and id (keyset paging), so a dense area with hundreds of salons is never loaded at once. With `q` (from
 * searchQuery: 2 to 60 characters, or '' for all), only the salons whose name or one of whose services matches it
 * (within 2 km; by its name alone also the rest of the customer's city, after the near ones, with `farInCity`
 * set), in the same order and pages; every page carries the same q and the same filters (kinds and levels).
 */
export function useNearbySalons(lat: number | null, lng: number | null, q = '', filters: Filters = NO_FILTERS) {
  return useInfiniteQuery({
    queryKey: salonKeys.near(lat ?? 0, lng ?? 0, q, filters),
    initialPageParam: null as SalonSummary | null,
    queryFn: ({ pageParam }) => {
      const after = pageParam
        ? `&afterDistance=${encodeURIComponent(String(pageParam.distanceMetres))}&afterId=${encodeURIComponent(pageParam.id)}`
        : ''
      // Each card's openNow is as of when its page was read: keep that moment with it ("Opens at …" is told from it)
      const search = q ? `&q=${encodeURIComponent(q)}` : ''
      return api<SalonSummary[]>('GET', `/api/v1/salons?lat=${round6(lat!)}&lng=${round6(lng!)}${search}${filterParams(filters)}${after}`).then((list) => {
        const readAt = Date.now()
        return list.map((s) => ({ ...s, readAt }))
      })
    },
    getNextPageParam: (last: SalonSummary[]) => (last.length < SALONS_PAGE ? undefined : last[last.length - 1]),
    enabled: lat !== null && lng !== null,
    staleTime: 60_000,
    // A search past the per-person limit is tried once more by itself, when Retry-After says (the words stay typed);
    // anything else as every read. A search changed meanwhile drops the wait (no screen watches it any more)
    retry: (count, e) => (q && isSearchLimited(e) ? count < 1 : retryRead(count, e)),
    retryDelay: (attempt, e) =>
      q && isSearchLimited(e) ? Math.min(e.retryAfterSeconds ?? SEARCH_WAIT_S, SEARCH_WAIT_MAX_S) * 1000 : retryDelay(attempt, e),
  })
}

/**
 * How many salons the list would give for this point, words and filters ("Show 12 salons"): up to 500, `more` past
 * it. Counted with the salon reads (60 a minute), so it is asked only while the filter sheet is open, once for each
 * set of choices, and never again for one just counted.
 */
export function useSalonCount(lat: number | null, lng: number | null, q: string, filters: Filters, enabled: boolean) {
  return useQuery({
    queryKey: salonKeys.count(lat ?? 0, lng ?? 0, q, filters),
    queryFn: ({ signal }) =>
      api<{ count: number; more: boolean }>('GET', `/api/v1/salons/count?lat=${round6(lat!)}&lng=${round6(lng!)}${q ? `&q=${encodeURIComponent(q)}` : ''}${filterParams(filters)}`, { signal }),
    enabled: enabled && lat !== null && lng !== null,
    staleTime: 60_000,
    retry: false,
    placeholderData: (before) => before,
  })
}

/**
 * The city a salon's name is searched in from this point (GET /salons/city: `{name}`, null when none is known): to put
 * its name in the words of the results. Asked only while a search is on; a city doesn't move, so it is kept for the
 * session, and a failure just leaves the city's name out.
 */
export function useSearchCity(lat: number | null, lng: number | null, enabled: boolean) {
  return useQuery({
    queryKey: salonKeys.city(lat ?? 0, lng ?? 0),
    queryFn: async ({ signal }) => (await api<{ name: string | null } | null>('GET', `/api/v1/salons/city?lat=${round6(lat!)}&lng=${round6(lng!)}`, { signal }))?.name ?? null,
    enabled: enabled && lat !== null && lng !== null,
    staleTime: Infinity,
    gcTime: 60 * 60_000,
    retry: false,
  })
}

/** Without a Retry-After, a limited search waits this long before its one more try; never longer than the max. */
const SEARCH_WAIT_S = 5
const SEARCH_WAIT_MAX_S = 60

/**
 * The backend limits searches (GET /salons with q) per person: past it, 429 TOO_MANY_REQUESTS with Retry-After
 * (seconds), as the salon pages' limit. The list without q has no limit.
 */
export function isSearchLimited(e: unknown): e is ApiError {
  return e instanceof ApiError && e.status === 429 && e.code === 'TOO_MANY_REQUESTS'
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

/** How long a salon's barbers are kept before they are read again: names and photos hardly change (200 lists a day). */
export const BARBERS_STALE_MS = 5 * 60_000

/**
 * The barbers who do all of these services, to choose from. Read without a day, so one answer serves every day (who is
 * free is in the free times). Counts as a salon read, and 200 lists a day per person: kept 5 minutes. One who left in
 * between is found by the free times (409 BARBER_NOT_AVAILABLE).
 */
export function useSalonBarbers(id: string, services: string[], enabled = true) {
  const params = new URLSearchParams()
  services.forEach((s) => params.append('services', s))
  return useQuery({
    queryKey: salonKeys.barbers(id, services),
    queryFn: () => api<BarberChoice>('GET', `/api/v1/salons/${id}/barbers?${params.toString()}`),
    enabled: enabled && id !== '' && services.length > 0,
    staleTime: BARBERS_STALE_MS,
  })
}

/**
 * @param moving a booking of mine being moved: the backend counts its own time as free
 * @param staffId only this barber's free times, the days coloured for him (409 BARBER_NOT_AVAILABLE when he left or
 *                doesn't do them all); none: anyone's
 */
export function useSlots(id: string, services: string[], date: string, moving?: string, staffId?: string | null) {
  const params = new URLSearchParams()
  services.forEach((s) => params.append('services', s))
  params.set('date', date)
  if (moving) params.set('moving', moving)
  if (staffId) params.set('staffId', staffId)
  return useQuery({
    queryKey: salonKeys.slots(id, services, date, moving, staffId),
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
