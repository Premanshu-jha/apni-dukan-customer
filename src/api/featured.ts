import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { isApiError } from './errors'
import type { CardLink } from './cards'
import { filterParams, type Filters } from '../lib/salonFilters'
import type { SalonSummary } from './types'

const round6 = (n: number) => Math.round(n * 1e6) / 1e6

/** One of the salon's own services with its price today (design 21 "Our prices"). */
export interface AdPrice {
  id: string
  name: string
  icon: string
  durationMinutes: number
  pricePaise: number
  priceIsFrom: boolean
}

/** A salon's ad "To new people nearby" (backend: GET /featured). */
export interface AdView {
  id: string
  salon: SalonSummary
  salonKind: 'MEN' | 'PARLOUR' | 'PREMIUM' | 'UNISEX' | 'SPA'
  design: number
  line: string | null
  words: string | null
  /** Design 21 only */
  prices: AdPrice[] | null
  photoUrl: string | null
  madeWithAi: boolean
  /** Design 21: the day of the prices (yyyy-MM-dd, India), for the shared picture; an older server sends none */
  pricesOn?: string | null
  seen: boolean
}

export interface HomeAd {
  ad: AdView | null
  more: boolean
}

export interface AdsPage {
  ads: AdView[]
  asOf: string
  more: boolean
}

/** GET /featured/{id}: available false when it was changed, stopped, hidden or taken off (ad, link, phone then null). */
export interface OpenAd {
  id: string
  available: boolean
  salon: { id: string; name: string; area: string | null; city: string | null }
  ad: AdView | null
  link: CardLink | null
  phone: string | null
  reported: boolean
}

export type AdReportReason = 'NOT_RIGHT' | 'NOT_AS_SHOWN' | 'SOMETHING_ELSE'

const point = (lat: number, lng: number) => `lat=${round6(lat)}&lng=${round6(lng)}`

export const featuredApi = {
  home: async (lat: number, lng: number, filters: Filters) =>
    (await api<HomeAd | null | undefined>('GET', `/api/v1/featured?${point(lat, lng)}${filterParams(filters)}`)) ?? { ad: null, more: false },
  all: (lat: number, lng: number, filters: Filters, after: { salonId: string; asOf: string } | null) =>
    api<AdsPage>(
      'GET',
      `/api/v1/featured/all?${point(lat, lng)}${filterParams(filters)}${after ? `&after=${encodeURIComponent(after.salonId)}&asOf=${encodeURIComponent(after.asOf)}` : ''}`,
    ),
  open: (id: string, lat: number, lng: number) => api<OpenAd>('GET', `/api/v1/featured/${encodeURIComponent(id)}?${point(lat, lng)}`),
  seen: (cards: { id: string; what: string }[]) => api<void>('POST', '/api/v1/featured/seen', { body: { cards } }),
  hide: (salonId: string) => api<{ hidden: boolean }>('PUT', `/api/v1/featured/hidden/${encodeURIComponent(salonId)}`),
  unhide: (salonId: string) => api<{ hidden: boolean }>('DELETE', `/api/v1/featured/hidden/${encodeURIComponent(salonId)}`),
  report: (id: string, reason: AdReportReason) =>
    api<{ reported: boolean }>('POST', `/api/v1/featured/${encodeURIComponent(id)}/report`, { body: { reason } }),
}

export const featuredKeys = {
  all: ['featured'] as const,
  // With the day in India: on a new day the ads are read again
  home: (lat: number, lng: number, filters: Filters, day: string) => ['featured', 'home', round6(lat), round6(lng), filterParams(filters), day] as const,
  list: (lat: number, lng: number, filters: Filters, day: string) => ['featured', 'list', round6(lat), round6(lng), filterParams(filters), day] as const,
  one: (id: string) => ['featured', 'one', id] as const,
}

/**
 * The one ad for Home. Read with the salons; a failure (also an older server, without ads) just means no ad. Not read
 * again by itself while Home stays open, so it never changes under her thumb; only when the app comes back on another
 * day (`day`, in India).
 */
export function useHomeAd(lat: number, lng: number, filters: Filters, day: string) {
  return useQuery({
    queryKey: featuredKeys.home(lat, lng, filters, day),
    queryFn: () => featuredApi.home(lat, lng, filters),
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
    placeholderData: keepPreviousData,
  })
}

/** "See all": 20 a page, the unseen first. A day later the server refuses the next page: it starts again. */
export function useAllAds(lat: number, lng: number, filters: Filters, day: string) {
  const qc = useQueryClient()
  return useInfiniteQuery({
    queryKey: featuredKeys.list(lat, lng, filters, day),
    initialPageParam: null as { salonId: string; asOf: string } | null,
    queryFn: async ({ pageParam }) => {
      try {
        return await featuredApi.all(lat, lng, filters, pageParam)
      } catch (e) {
        if (pageParam && isApiError(e, 'VALIDATION_FAILED')) void qc.resetQueries({ queryKey: featuredKeys.list(lat, lng, filters, day) })
        throw e
      }
    },
    getNextPageParam: (last: AdsPage) => {
      const end = last.ads.at(-1)
      return last.more && end ? { salonId: end.salon.id, asOf: last.asOf } : undefined
    },
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: false,
    // Without internet it says so, with "Try again", instead of waiting on the wheel
    networkMode: 'always',
  })
}

/** Read again each time it is opened: it may have been changed or stopped since the list was read. */
export function useOpenAd(id: string, lat: number, lng: number) {
  return useQuery({
    queryKey: featuredKeys.one(id),
    queryFn: () => featuredApi.open(id, lat, lng),
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    networkMode: 'always',
  })
}
