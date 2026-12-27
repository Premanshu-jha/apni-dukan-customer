import { round3 } from '../lib/addressPin'
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query'
import { api } from './client'
import { isApiError } from './errors'
import { salonKeys } from './salons'
import type { ListedSalon, SalonDetails } from './types'
import { serverNow } from '../lib/serverClock'

/** Saving a salon, and stopping one salon's messages (backend part B). Older backends have none of these calls. */

export type SavedState = 'BOOKABLE' | 'PAUSED' | 'NOT_TAKING_BOOKINGS' | 'NOT_ON_CLOZEST'

export interface SavedSalon {
  id: string
  name: string
  savedAt: string
  state: SavedState
  pausedUntil: string | null
  /** Use this one, not card.distanceKm (0 when no point was sent). */
  distanceKm: number | null
  /** The very card of the city's list; null once it left Clozest. */
  card: ListedSalon | null
  /** Taken off on this phone: the row keeps its place, hidden, so that Undo puts it back where it was. */
  off?: boolean
}

export interface SavedPage {
  total: number
  more: boolean
  salons: SavedSalon[]
  /** When this page was read: the card's "Next free" and "Open till" are told from it. */
  readAt: number
}

export interface StoppedSalon {
  id: string
  name: string
  photoUrl: string | null
  stoppedAt: string
  /** false: it has no page to open. */
  live: boolean
  /** Started again on this phone. */
  off?: boolean
}

export interface StoppedPage {
  total: number
  more: boolean
  salons: StoppedSalon[]
}

export interface Point {
  lat: number
  lng: number
}

const SAVED = 'saved-salons'
const STOPPED = 'stopped-salons'

/** Changes to one salon go one after another, so an Undo never overtakes what it undoes. */
const turns = new Map<string, Promise<unknown>>()
function inTurn<T>(key: string, call: () => Promise<T>): Promise<T> {
  const next = (turns.get(key) ?? Promise.resolve()).catch(() => {}).then(call)
  turns.set(key, next)
  return next
}

function readSaved(point: Point | null, after: SavedSalon | null): Promise<SavedPage> {
  const query = [
    point ? `lat=${round3(point.lat)}&lng=${round3(point.lng)}` : '',
    after ? `afterAt=${encodeURIComponent(after.savedAt)}&afterId=${encodeURIComponent(after.id)}` : '',
  ].filter(Boolean).join('&')
  return api<Omit<SavedPage, 'readAt'>>('GET', `/api/v1/me/saved-salons${query ? `?${query}` : ''}`)
    .then((page) => ({ ...page, readAt: serverNow() }))
    // A point outside India (usually a wrong GPS fix) is refused: the list still shows, without distances
    .catch((e) => {
      if (point && isApiError(e, 'VALIDATION_FAILED')) return readSaved(null, after)
      throw e
    })
}

/**
 * What I saved, the last saved first, 30 at a time. `screen`: the Saved list, read afresh each time it opens and not
 * again while it is on screen (a row stays where it was after Undo); without it, Home's row (the first page).
 */
export function useSavedSalons({ point = null, screen = false }: { point?: Point | null; screen?: boolean } = {}) {
  return useInfiniteQuery({
    queryKey: [SAVED, screen ? 'list' : 'home', point ? `${round3(point.lat)},${round3(point.lng)}` : ''],
    initialPageParam: null as SavedSalon | null,
    queryFn: ({ pageParam }) => readSaved(point, pageParam),
    getNextPageParam: (last: SavedPage) => (last.more ? last.salons[last.salons.length - 1] : undefined),
    staleTime: 60_000,
    refetchOnMount: screen ? 'always' : true,
    refetchOnWindowFocus: !screen,
    refetchOnReconnect: (q) => !screen || q.state.data === undefined,
  })
}

export function useStoppedSalons({ screen = false }: { screen?: boolean } = {}) {
  return useInfiniteQuery({
    queryKey: [STOPPED],
    initialPageParam: null as StoppedSalon | null,
    queryFn: ({ pageParam }) =>
      api<StoppedPage>(
        'GET',
        `/api/v1/me/stopped-salons${pageParam ? `?afterAt=${encodeURIComponent(pageParam.stoppedAt)}&afterId=${encodeURIComponent(pageParam.id)}` : ''}`,
      ),
    getNextPageParam: (last: StoppedPage) => (last.more ? last.salons[last.salons.length - 1] : undefined),
    staleTime: 60_000,
    refetchOnMount: screen ? 'always' : true,
    refetchOnWindowFocus: !screen,
  })
}

/** Change one row (and the total) in every page read so far, without reading again. */
function patchPages<S extends { id: string }, P extends { total: number; salons: S[] }>(
  qc: QueryClient,
  root: string,
  id: string,
  change: Partial<S>,
  total?: number,
) {
  qc.setQueriesData<InfiniteData<P>>({ queryKey: [root] }, (data) =>
    data && {
      ...data,
      pages: data.pages.map((p) => ({ ...p, total: total ?? p.total, salons: p.salons.map((x) => (x.id === id ? { ...x, ...change } : x)) })),
    },
  )
}

function patchSalon(qc: QueryClient, id: string, change: Partial<SalonDetails>) {
  const now = qc.getQueryData<SalonDetails>(salonKeys.one(id))
  if (now) qc.setQueryData(salonKeys.one(id), { ...now, ...change })
}

/** The last change asked for, by salon: the answer of one before it (taken off, then Undo at once) changes nothing on the screen. */
const lastAsked = new Map<string, number>()

/** Save a salon or take it off (PUT/DELETE, safe to repeat). Shows at once; a failure puts it back. */
export function useSaveSalon() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, saved }: { id: string; saved: boolean }) =>
      inTurn(`save:${id}`, () => api<{ saved: boolean; total: number }>(saved ? 'PUT' : 'DELETE', `/api/v1/me/saved-salons/${id}`)),
    onMutate: async ({ id, saved }) => {
      const turn = (lastAsked.get(id) ?? 0) + 1
      lastAsked.set(id, turn)
      await qc.cancelQueries({ queryKey: salonKeys.one(id), exact: true })
      patchSalon(qc, id, { saved })
      patchPages<SavedSalon, SavedPage>(qc, SAVED, id, { off: !saved })
      return turn
    },
    onError: (_e, { id, saved }, turn) => {
      if (lastAsked.get(id) !== turn) return
      patchSalon(qc, id, { saved: !saved })
      patchPages<SavedSalon, SavedPage>(qc, SAVED, id, { off: saved })
    },
    onSuccess: (answer, { id }, turn) => {
      patchPages<SavedSalon, SavedPage>(qc, SAVED, id, lastAsked.get(id) === turn ? { off: !answer.saved } : {}, answer.total)
    },
    // Read again when next looked at, not now (the Saved list keeps its rows where they are)
    onSettled: (_a, _e, { id }) => {
      void qc.invalidateQueries({ queryKey: [SAVED], refetchType: 'none' })
      void qc.invalidateQueries({ queryKey: salonKeys.one(id), exact: true })
    },
  })
}

/** "Stop messages from this salon" (on: false) and "Start again" (on: true). */
export function useSalonMessages() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, on }: { id: string; on: boolean }) =>
      inTurn(`messages:${id}`, () => api<{ on: boolean; offerMessages: boolean | null }>('PUT', `/api/v1/salons/${id}/messages`, { body: { on } })),
    onSuccess: (answer, { id }) => {
      // Stopped shows at once; after "Start again" only the salon knows whether it is ON or NONE, so it is read again
      const stoppedNow = !answer.on && qc.getQueryData<SalonDetails>(salonKeys.one(id))?.salonMessages !== undefined
      patchSalon(qc, id, {
        messagesStopped: !answer.on,
        offerMessages: answer.offerMessages,
        ...(stoppedNow ? { salonMessages: 'STOPPED' as const } : {}),
      })
      patchPages<StoppedSalon, StoppedPage>(qc, STOPPED, id, { off: answer.on })
      void qc.invalidateQueries({ queryKey: [STOPPED], refetchType: 'none' })
      const read = qc.invalidateQueries({ queryKey: salonKeys.one(id), exact: true })
      // Starting again, the read is waited for: the button stays busy until the page knows what to show. Not when
      // stopping: "Start again" is there at once, and takes the focus
      return answer.on ? read : undefined
    },
  })
}
