import { useInfiniteQuery, useQuery, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query'
import { api } from './client'
import { ApiError, retryDelay, retryRead } from './errors'
import { round3 } from '../lib/addressPin'
import { filterParams, type Filters } from '../lib/salonFilters'
import type { ListedSalon, PriceGroup, SalonListPage, SearchKind } from './types'
import { serverNow } from '../lib/serverClock'

/**
 * Every salon of the customer's city, nearest first (GET /salons/list; the backend decides the city, the tabs, what a search
 * is about and where it opens). The app shows what it answers and never works any of it out.
 */

/** What is asked for; the same for every page of one list. */
export interface CityAsk {
  lat: number
  lng: number
  /** The search as sent (searchQuery); '' for none. */
  q: string
  /** What the words are, when the app knows (a chip, a word of the service list); null: the backend decides. */
  kind: SearchKind | null
  group: PriceGroup | null
  /** The tab was tapped on this search's results: only what is in it, never moved elsewhere. */
  stay?: boolean
  filters: Filters
}

/** A page with the moment it was read: "Next free", "Open till" and "These salons are from …" are told from it. */
export interface ReadPage extends SalonListPage {
  readAt: number
}
type Pages = InfiniteData<ReadPage, unknown>

/** Its own root: what refreshes "salons" after a booking or a rating never reads a long list again. */
const ROOT = 'city-salons'
const params = (a: CityAsk) =>
  `lat=${round3(a.lat)}&lng=${round3(a.lng)}${a.q ? `&q=${encodeURIComponent(a.q)}` : ''}${a.q && a.kind ? `&qKind=${a.kind}` : ''}${a.group ? `&group=${a.group}` : ''}${a.q && a.stay ? '&stayInGroup=true' : ''}${filterParams(a.filters)}`

export const cityKeys = {
  list: (a: CityAsk) => [ROOT, 'list', params(a)] as const,
  count: (a: CityAsk) => [ROOT, 'count', params(a)] as const,
}

/** Kept this long after leaving Home, so that Back finds the same cards. */
const KEPT_MS = 60 * 60_000
/** A limit is waited out by itself when it is this short (the one a minute); a day's is said at once. */
const WAIT_MAX_S = 60

/** Past the person's pages or searches: 429 TOO_MANY_REQUESTS with Retry-After (seconds). */
export function isLimited(e: unknown): e is ApiError {
  return e instanceof ApiError && e.status === 429 && e.code === 'TOO_MANY_REQUESTS'
}
/** Limited, and tried once more by itself when Retry-After says. */
export const waitsForLimit = (e: unknown): boolean => isLimited(e) && (e.retryAfterSeconds ?? 5) <= WAIT_MAX_S

/**
 * The list, 30 salons at a time. Never read again by itself: not on coming back to the app, not after a minute (a long scroll
 * is many pages); the person taps Refresh.
 */
export function useCityList(ask: CityAsk, enabled = true) {
  return useInfiniteQuery({
    queryKey: cityKeys.list(ask),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      api<SalonListPage>('GET', `/api/v1/salons/list?${params(ask)}${pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ''}`, { signal })
        .then((page): ReadPage => ({ ...page, readAt: serverNow() })),
    getNextPageParam: (last: ReadPage) => last.next ?? undefined,
    enabled,
    staleTime: Infinity,
    gcTime: KEPT_MS,
    refetchOnWindowFocus: false,
    // Nothing read yet (opened offline): with the internet back it is
    refetchOnReconnect: (q) => q.state.data === undefined,
    refetchOnMount: false,
    retry: (count, e) => (isLimited(e) ? count < 1 && waitsForLimit(e) : retryRead(count, e)),
    retryDelay: (attempt, e) => (isLimited(e) ? (e.retryAfterSeconds ?? 5) * 1000 : retryDelay(attempt, e)),
  })
}

/** The cards of this tab that All (the same words and filters) has already brought: shown at once while the tab's own list comes. */
export function useLoadedCards(ask: CityAsk): ListedCard[] {
  const all = useQueryClient().getQueryData<Pages>(cityKeys.list({ ...ask, group: null, stay: false }))
  return ask.group && all ? cardsOf(all).filter((c) => c.salon.priceGroup === ask.group) : []
}

/** A card and when it was read. */
export interface ListedCard {
  salon: ListedSalon
  readAt: number
}

/** Every page's cards in order, each salon once (one that moved between two pages stays where it was first). */
export function cardsOf(data: Pages | undefined): ListedCard[] {
  const seen = new Set<string>()
  const out: ListedCard[] = []
  for (const page of data?.pages ?? []) {
    for (const salon of page.salons) {
      if (seen.has(salon.id)) continue
      seen.add(salon.id)
      out.push({ salon, readAt: page.readAt })
    }
  }
  return out
}

/** "Refresh": this list again from its first page (one request, however far she had scrolled); the others are read when opened. */
export function dropLaterPages(qc: QueryClient, ask: CityAsk): void {
  const key = cityKeys.list(ask)
  qc.setQueryData<Pages>(key, (data) => data && { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) })
  qc.removeQueries({ predicate: (q) => q.queryKey[0] === ROOT && q.queryKey[2] !== key[2] && q.getObserversCount() === 0 })
}

/** The card the city's list showed for this salon, if it is still kept: what its page can't say yet (price group, next free). */
export function listedSalon(qc: QueryClient, id: string): ListedCard | null {
  let newest: ListedCard | null = null
  for (const [, data] of qc.getQueriesData<Pages>({ queryKey: [ROOT, 'list'] })) {
    const found = cardsOf(data).find((c) => c.salon.id === id)
    if (found && (!newest || found.readAt > newest.readAt)) newest = found
  }
  return newest
}

/** How many salons the list would give ("Show 12 salons"): counted to 100, `more` past it. Asked only while the filter is open. */
export function useCityCount(ask: CityAsk, enabled: boolean) {
  return useQuery({
    queryKey: cityKeys.count(ask),
    queryFn: ({ signal }) => api<{ count: number; more: boolean }>('GET', `/api/v1/salons/list/count?${params(ask)}`, { signal }),
    enabled,
    staleTime: 60_000,
    retry: false,
    placeholderData: (before) => before,
  })
}
