import { personOf, samePerson } from '../lib/askedFor'
import { useCallback, useRef, useSyncExternalStore } from 'react'
import { notifyManager, useInfiniteQuery, useMutation, useQuery, useQueryClient, type MutationState, type QueryClient } from '@tanstack/react-query'
import { api } from './client'
import { useSession } from '../store/session'
import { cancelIsLate, countedLate } from '../features/bookings/lateCancel'
import { ApiError, isApiError } from './errors'
import { cursorQuery, nextAfterLast, type AfterCursor } from './pages'
import type { Booking, CancelResult, RateVisit, SalonPreferences } from './types'

export const bookingKeys = {
  mine: (when: 'upcoming' | 'past') => ['bookings', when] as const,
  one: (id: string) => ['bookings', 'one', id] as const,
}

/** Upcoming bookings: all of them in one answer (a customer holds at most 2 waiting; the backend has no pages here). */
export function useUpcomingBookings({ staleTime }: { staleTime?: number } = {}) {
  return useQuery({
    queryKey: bookingKeys.mine('upcoming'),
    queryFn: () => api<Booking[]>('GET', '/api/v1/me/bookings?when=upcoming'),
    staleTime,
  })
}

/** At most this many bookings not started yet at once (BookingService.MAX_ACTIVE_BOOKINGS): a third is refused. */
export const MAX_UPCOMING = 2

/** The limit counts bookings not started yet (AppointmentStore.activeBookings): one in the chair doesn't. */
export function atBookingLimit(upcoming: Booking[]): boolean {
  return upcoming.filter((b) => b.status === 'CONFIRMED').length >= MAX_UPCOMING
}

/** Whether they already have as many upcoming bookings as allowed; false while not known. */
export function useAtBookingLimit(): boolean {
  const upcoming = useUpcomingBookings({ staleTime: 30_000 })
  return upcoming.data !== undefined && atBookingLimit(upcoming.data)
}

/** The latest completed visit on a page of past bookings (latest first). */
function lastDone(page: Booking[]): Booking | null {
  return page.find((b) => b.status === 'COMPLETED') ?? null
}

/**
 * The latest visit that really happened (not one cancelled or missed), for Home's "Book again": the first page only, under its own key so it never
 * picks up My bookings' loaded pages (a refresh of those asks every page again). Under ['bookings'], so any booking
 * change refreshes it too.
 */
export function useLastVisit({ enabled }: { enabled: boolean }) {
  return useQuery({
    queryKey: ['bookings', 'past-latest'] as const,
    queryFn: () => api<Booking[]>('GET', '/api/v1/me/bookings?when=past'),
    select: (page: Booking[]) => lastDone(page),
    enabled,
    staleTime: 60_000,
  })
}

/**
 * Up to three other salons from the same first page of past bookings (the latest visit to each), for Home's "Book
 * again" chips: no call of its own, the same query as useLastVisit.
 */
export function useOtherRecentSalons({ enabled }: { enabled: boolean }) {
  return useQuery({
    queryKey: ['bookings', 'past-latest'] as const,
    queryFn: () => api<Booking[]>('GET', '/api/v1/me/bookings?when=past'),
    select: (page: Booking[]) => {
      const last = lastDone(page)
      const seen = new Set(last ? [last.salonId] : [])
      const out: Booking[] = []
      for (const b of page) {
        if (out.length === 3) break
        // Salons they really went to (not one they only cancelled at or missed)
        if (b.status === 'COMPLETED' && !seen.has(b.salonId)) {
          seen.add(b.salonId)
          out.push(b)
        }
      }
      return out
    },
    enabled,
    staleTime: 60_000,
  })
}

/**
 * What they had at this salon last time (the latest completed visit on the first page of past bookings): for a salon's
 * free-times link, which opens straight on the times. Same query as useLastVisit.
 */
export function useServicesLastHere(salonId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['bookings', 'past-latest'] as const,
    queryFn: () => api<Booking[]>('GET', '/api/v1/me/bookings?when=past'),
    select: (page: Booking[]) => page.find((b) => b.salonId === salonId && b.status === 'COMPLETED')?.services.map((s) => s.serviceId) ?? [],
    enabled,
    staleTime: 60_000,
    // Only which services to pick beforehand: a failure never holds the link's screen back
    retry: false,
  })
}

/** Past bookings per page (BookingService.PAST_PAGE); a shorter page is the last one. */
export const PAST_PAGE = 30
/**
 * At most this many pages are loaded (300 bookings). A refresh (after a booking changes, on return to the app) asks
 * every loaded page again, one after the other, so the pages stay joined; the cap keeps that to 10 small calls, each
 * a 304 when unchanged. TanStack's `maxPages` would drop the latest page and the backend has no "page before".
 */
export const PAST_MAX_PAGES = 10

/**
 * Past bookings, latest first, 30 a page: the next page starts after the last booking's startsAt and id, sent back
 * exactly as received (keyset paging), so years of bookings are never loaded at once.
 */
export function usePastBookings() {
  return useInfiniteQuery({
    queryKey: bookingKeys.mine('past'),
    initialPageParam: null as AfterCursor | null,
    queryFn: ({ pageParam }) => api<Booking[]>('GET', `/api/v1/me/bookings?when=past${cursorQuery(pageParam)}`),
    getNextPageParam: (last: Booking[], all: Booking[][]) => nextAfterLast(last, all, PAST_PAGE, PAST_MAX_PAGES),
  })
}

/**
 * Whether any past booking comes after the capped list: the page after the last loaded one, asked once (again when
 * bookings are refreshed), only to say yes or no. Without it the note at the cap would show when exactly 300 exist.
 */
export function useMorePastAfterCap(after: AfterCursor | null) {
  return useQuery({
    queryKey: [...bookingKeys.mine('past'), 'after-cap', after?.afterStart ?? null, after?.afterId ?? null],
    queryFn: () => api<Booking[]>('GET', `/api/v1/me/bookings?when=past${cursorQuery(after)}`),
    enabled: after !== null,
    select: (page: Booking[]) => page.length > 0,
  })
}

export function useBooking(id: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: bookingKeys.one(id),
    queryFn: () => api<Booking>('GET', `/api/v1/bookings/${id}`),
    // Status changes at the salon (started, done, missed); keep it fresh while it can still change.
    refetchInterval: (q) => {
      const b = q.state.data
      // The salon was told they can't find it: its answer is looked for more often
      if (b?.status === 'CONFIRMED' && b.cantFind && b.cantFind.state !== 'NONE' && b.cantFind.state !== 'ENDED') return 10_000
      return b?.status === 'CONFIRMED' || b?.status === 'IN_SERVICE' ? 30_000 : false
    },
  })
}

/**
 * A change's answer in place of the booking on screen. How to find and call the salon comes only when the one booking is read, so
 * it stays as it was: with no internet after a move, the number and the landmark are still there.
 */
function keepInPlace(qc: QueryClient, b: Booking) {
  qc.setQueryData<Booking>(bookingKeys.one(b.id), (before) => ({ ...b, publicPhone: b.publicPhone ?? before?.publicPhone ?? null, landmark: b.landmark ?? before?.landmark ?? null }))
}

/**
 * A change to a booking whose answer was lost may have gone through: the booking itself is read once to find out. Done: its answer
 * stands as if it had come. Not done, or not readable: NO_ANSWER, "we don't know", never "it failed". Offline nothing was sent:
 * that is known, and said.
 */
async function orFindOut<T>(id: string, change: () => Promise<T>, done: (now: Booking) => T | null): Promise<T> {
  try {
    return await change()
  } catch (e) {
    if (!isApiError(e, 'NETWORK') || e.nothingSent) throw e
    const now = await api<Booking>('GET', `/api/v1/bookings/${id}`).catch(() => null)
    const answer = now && done(now)
    if (answer) return answer
    throw ApiError.noAnswer()
  }
}

/** The booking may have changed although this failed: it is read again, so the screen shows what is true. */
const mayHaveChanged = (e: unknown): boolean => e instanceof ApiError && !e.nothingSent

/** The booking is at this time now, with this barber when one was asked for. */
export const movedThere = (b: Booking, startAt: string, staffId?: string | null, person?: number): boolean =>
  Date.parse(b.startsAt) === Date.parse(startAt) && (!staffId || samePerson(b.barber, { id: staffId, person }))

/** After any change: bookings and the salon's free times are stale. */
function useRefreshAfterChange() {
  const qc = useQueryClient()
  return (booking: Booking) => {
    keepInPlace(qc, booking)
    void qc.invalidateQueries({ queryKey: ['bookings'] })
    void qc.invalidateQueries({ queryKey: ['salons', booking.salonId, 'slots'] })
  }
}

/** A time someone else just took: the salon's free times shown on screen are out of date. */
function useRefreshSlotsOnTaken() {
  const qc = useQueryClient()
  return (error: unknown, salonId: string) => {
    if (error instanceof ApiError && error.code === 'SLOT_TAKEN') {
      void qc.invalidateQueries({ queryKey: ['salons', salonId, 'slots'] })
    }
    // He left, or no longer does these services: who can be chosen is read again too
    if (error instanceof ApiError && (error.code === 'BARBER_NOT_AVAILABLE' || error.code === 'PERSON_CHANGED')) {
      void qc.invalidateQueries({ queryKey: ['salons', salonId, 'slots'] })
      void qc.invalidateQueries({ queryKey: ['salons', salonId, 'barbers'] })
    }
    // The price changed (an offer started or ended, a service's price, the reward): its prices are read again, so
    // Confirm shows the price the next Book is checked against
    if (error instanceof ApiError && error.code === 'PRICE_CHANGED') {
      void qc.invalidateQueries({ queryKey: ['salons', salonId, 'slots'] })
      void qc.invalidateQueries({ queryKey: ['salons', salonId, 'services'] })
    }
  }
}

export function useBook() {
  const qc = useQueryClient()
  const refresh = useRefreshAfterChange()
  const slotsGone = useRefreshSlotsOnTaken()
  return useMutation({
    mutationFn: (v: {
      salonId: string
      serviceIds: string[]
      startAt: string
      idempotencyKey: string
      earlierAlert: boolean
      /** The total Confirm showed: a different price now is 409 PRICE_CHANGED and nothing is booked (backend N3) */
      expectedPricePaise: number
      /** Whether Confirm showed it as "from": another answer now is 409 PRICE_CHANGED too. A server from before this refuses the field */
      expectedPriceIsFrom: boolean
      /** Only this barber (409 SLOT_TAKEN, BARBER_NOT_AVAILABLE); none: anyone */
      staffId?: string | null
      /** The number that stood beside that name: another person there now is 409 PERSON_CHANGED, nothing booked */
      person?: number
    }) =>
      api<Booking>('POST', '/api/v1/bookings', {
        // Only when on: a backend from before V33 refuses an unknown field, so "off" is sent as nothing at all
        body: {
          salonId: v.salonId,
          serviceIds: v.serviceIds,
          startAt: v.startAt,
          ...(v.earlierAlert ? { earlierAlert: true } : {}),
          expectedPricePaise: v.expectedPricePaise,
          expectedPriceIsFrom: v.expectedPriceIsFrom,
          ...(v.staffId ? { staffId: v.staffId, ...personOf({ id: v.staffId, person: v.person }) } : {}),
        },
        headers: { 'Idempotency-Key': v.idempotencyKey },
      }),
    onSuccess: refresh,
    onError: (e, v) => {
      slotsGone(e, v.salonId)
      // Its answer was lost: it may be among my bookings
      if (isApiError(e, 'NETWORK') && !e.nothingSent) void qc.invalidateQueries({ queryKey: ['bookings'] })
    },
  })
}

/**
 * "Keep it", after the salon gave my booking to another barber: `barberId` is the one I was shown. 409 BARBER_CHANGED
 * when it is with yet another one by now: the booking is read again, so the card shows who.
 */
export function useKeepBarber() {
  const refresh = useRefreshAfterChange()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: string; barberId: string; person?: number }) =>
      orFindOut(
        v.id,
        () => api<Booking>('POST', `/api/v1/bookings/${v.id}/keep-barber`, { body: { barberId: v.barberId, ...personOf({ id: v.barberId, person: v.person }) } }),
        (now) => (!now.barberChanged && samePerson(now.barber, { id: v.barberId, person: v.person }) ? now : null),
      ),
    onSuccess: refresh,
    onError: (e, v) => {
      if (mayHaveChanged(e)) void qc.invalidateQueries({ queryKey: bookingKeys.one(v.id) })
    },
  })
}

/**
 * "I can't find the salon" (again: the once it may be sent twice). A second tap changes nothing at the server. `sentAt`: the sending
 * on screen when they tapped, so an old failure isn't shown over a newer state.
 */
export function useSendCantFind() {
  const refresh = useRefreshAfterChange()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: string; sentAt: string | null }) =>
      orFindOut(
        v.id,
        () => api<Booking>('POST', `/api/v1/bookings/${v.id}/cant-find`),
        (now) => (now.cantFind?.sentAt && now.cantFind.sentAt !== v.sentAt ? now : null),
      ),
    onSuccess: refresh,
    // It may have arrived although its answer didn't, or the booking changed meanwhile
    onError: (_e, v) => qc.invalidateQueries({ queryKey: bookingKeys.one(v.id) }),
  })
}

/** `late`: what the question said of it when it was sent. */
interface CancelAsked {
  id: string
  late: boolean
}

/**
 * A booking's cancel, one at a time. It belongs to the booking and not to the page that sent it: whoever leaves that page and comes back
 * finds it still on its way, or what became of it, until `forget`. Only the person who sent it finds it: it is kept under their id, and
 * the sign-out empties it (`qc.clear()`), also of an answer that comes later.
 */
export function useCancelBooking(id: string) {
  const refresh = useRefreshAfterChange()
  const qc = useQueryClient()
  const person = useSession((s) => s.user?.id ?? '')
  const sent = useCallback(() => qc.getMutationCache().findAll({ mutationKey: ['cancel-booking', person, id], exact: true }), [qc, person, id])
  const { mutate, reset } = useMutation({
    mutationKey: ['cancel-booking', person, id],
    // Kept until it has been said, however long she stays away
    gcTime: Infinity,
    mutationFn: ({ id }: CancelAsked) => {
      const before = qc.getQueryData<Booking>(bookingKeys.one(id))
      const wasLate = before !== undefined && cancelIsLate(before)
      return orFindOut(
        id,
        () => api<CancelResult>('POST', `/api/v1/bookings/${id}/cancel`),
        (now): CancelResult | null => (now.status === 'CANCELLED_BY_CUSTOMER' ? { booking: now, countedAsLate: countedLate(now, wasLate) } : null),
      )
    },
    onSuccess: (r) => {
      // Signed out meanwhile: nothing of theirs is put back for whoever is here now
      if ((useSession.getState().user?.id ?? '') === person) refresh(r.booking)
    },
    onError: (e, { id }) => {
      if (mayHaveChanged(e)) void qc.invalidateQueries({ queryKey: bookingKeys.one(id) })
    },
  })
  const last = useSyncExternalStore(
    useCallback((changed) => qc.getMutationCache().subscribe(notifyManager.batchCalls(changed)), [qc]),
    () => sent().at(-1)?.state as MutationState<CancelResult, Error, CancelAsked> | undefined,
  )
  return {
    mutate,
    isPending: last?.status === 'pending',
    isError: last?.status === 'error',
    error: last?.error ?? null,
    /** The server's yes */
    answer: last?.data,
    late: last?.variables?.late ?? false,
    /** Right now, also before the page is drawn as busy */
    onItsWay: useCallback(() => sent().some((m) => m.state.status === 'pending'), [sent]),
    /** What came of it has been said. One still on its way stays */
    forget: useCallback(() => {
      if (sent().some((m) => m.state.status === 'pending')) return
      reset()
      for (const m of sent()) qc.getMutationCache().remove(m)
    }, [sent, reset, qc]),
  }
}

/** "Tell me if an earlier slot opens" on or off for one of my bookings. */
export function useEarlierAlert() {
  const refresh = useRefreshAfterChange()
  return useMutation({
    mutationFn: (v: { id: string; on: boolean }) =>
      api<Booking>('PUT', `/api/v1/bookings/${v.id}/earlier-alert`, { body: { on: v.on } }),
    onSuccess: refresh,
  })
}

export function useRateVisit() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: string; rating: RateVisit }) =>
      api<Booking>('POST', `/api/v1/bookings/${v.id}/rating`, { body: v.rating }),
    onSuccess: (b) => {
      keepInPlace(qc, b)
      void qc.invalidateQueries({ queryKey: ['bookings', 'past'] })
      // The salon's average and count on its page and card
      void qc.invalidateQueries({ queryKey: ['salons'] })
    },
    onError: (e, v) => {
      // Closed meanwhile (14 days passed while the form was open): read the booking again, the form goes read-only
      if (isApiError(e, 'RATING_CLOSED')) void qc.invalidateQueries({ queryKey: bookingKeys.one(v.id) })
    },
  })
}

export const prefsKey = ['me', 'salon-preferences'] as const

export function useSalonPreferences() {
  return useQuery({ queryKey: prefsKey, queryFn: () => api<SalonPreferences>('GET', '/api/v1/me/salon-preferences') })
}

export function useSetSalonPreferences() {
  const qc = useQueryClient()
  return useMutation({
    // One switch at a time: the other is left out and kept (the backend answers with both)
    mutationFn: (p: Partial<SalonPreferences>) => api<SalonPreferences>('PUT', '/api/v1/me/salon-preferences', { body: p }),
    // The switch moves at once; a failure puts it back
    // Only the fields this save is about are touched (the other switch may be saving too), and the whole is read
    // again afterwards, so two saves answering out of order can't leave either switch wrong
    onMutate: (p) => {
      const before = qc.getQueryData<SalonPreferences>(prefsKey)
      if (before) qc.setQueryData(prefsKey, { ...before, ...p })
      const undo = before ? Object.fromEntries(Object.keys(p).map((k) => [k, before[k as keyof SalonPreferences]])) : null
      return { undo }
    },
    onError: (_e, _p, ctx) => {
      const now = qc.getQueryData<SalonPreferences>(prefsKey)
      if (now && ctx?.undo) qc.setQueryData(prefsKey, { ...now, ...ctx.undo })
    },
    onSuccess: (saved, p) => {
      const now = qc.getQueryData<SalonPreferences>(prefsKey)
      const mine = Object.fromEntries(Object.keys(p).map((k) => [k, saved[k as keyof SalonPreferences]]))
      qc.setQueryData(prefsKey, now ? { ...now, ...mine } : saved)
    },
    onSettled: () => qc.invalidateQueries({ queryKey: prefsKey }),
  })
}

export function useMoveBooking() {
  const refresh = useRefreshAfterChange()
  const slotsGone = useRefreshSlotsOnTaken()
  const qc = useQueryClient()
  // Moves from this screen of which nothing is known: the answer was lost, and the booking couldn't be read after it
  const unknown = useRef<{ startAt: string; staffId?: string | null; person?: number; at: number }[]>([])
  return useMutation({
    /**
     * staffId: only with this barber, from now on the one asked for; null: the one it is with when free, else another. For somebody who
     * chose a woman null means her or another woman; `anyone`: she tapped "Anyone" herself, so a man too. `byName`: she tapped this
     * person's name herself, for this move; never when the app filled the person in. Without it a new time is no yes to a person the salon
     * put there, and the same time with somebody it once gave the booking to counts as an old request sent again: nothing changes, and
     * the answer says so (`unchanged`)
     */
    mutationFn: (v: { id: string; salonId: string; startAt: string; staffId?: string | null; person?: number; anyone?: boolean; byName?: boolean; expectedPricePaise?: number }) => {
      const after = { read: false }
      return orFindOut(
        v.id,
        () =>
          api<Booking>('POST', `/api/v1/bookings/${v.id}/reschedule`, {
            // expectedPricePaise: the total shown for the new time; a different one now is 409 PRICE_CHANGED, nothing moved
            body: { startAt: v.startAt, ...(v.staffId ? { staffId: v.staffId, ...personOf({ id: v.staffId, person: v.person }) } : {}), ...(v.staffId && v.byName ? { byName: true } : {}), ...(v.anyone ? { anyone: true } : {}), ...(v.expectedPricePaise !== undefined ? { expectedPricePaise: v.expectedPricePaise } : {}) },
          }),
        (now) => {
          after.read = true
          return movedThere(now, v.startAt, v.staffId, v.person) ? now : null
        },
      ).then(
        (b) => {
          // Nothing changed now, because the try before it had already moved it: that is "Moved". Unless the booking was read since that
          // try and hadn't moved: then somebody else did it
          const known = qc.getQueryState<Booking>(bookingKeys.one(v.id))
          const before = unknown.current.some((x) => movedThere(b, x.startAt, x.staffId, x.person) && !(known?.data && known.dataUpdatedAt > x.at && !movedThere(known.data, x.startAt, x.staffId, x.person)))
          unknown.current = []
          return b.unchanged && before ? { ...b, unchanged: false } : b
        },
        (e: unknown) => {
          if (after.read) unknown.current = []
          else if (isApiError(e, 'NO_ANSWER')) unknown.current.push({ startAt: v.startAt, staffId: v.staffId, person: v.person, at: Date.now() })
          throw e
        },
      )
    },
    onSuccess: refresh,
    onError: (e, v) => {
      slotsGone(e, v.salonId)
      // Refused for a reason about the booking itself (its last hour, the salon paused): show what it can do now
      if (mayHaveChanged(e)) void qc.invalidateQueries({ queryKey: bookingKeys.one(v.id) })
    },
  })
}
