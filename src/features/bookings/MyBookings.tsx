import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { PAST_MAX_PAGES, PAST_PAGE, useMorePastAfterCap, usePastBookings, useUpcomingBookings } from '../../api/bookings'
import { isApiError, messageOf } from '../../api/errors'
import { uniqueById } from '../../api/pages'
import type { Booking } from '../../api/types'
import { Banner, Button, Chip, ErrorState, Page } from '../../components/ui'
import { ShapesSwap } from '../../components/motion/ShapesSwap'
import { CardShapes } from '../../components/Shapes'
import { EmptyScreen } from '../../components/EmptyScreen'
import { LineIcon } from '../../components/LineIcon'
import { useT } from '../../i18n'
import { dateTimeIst, timeIst } from '../../lib/ist'
import { rupees } from '../../lib/money'
import { canRate } from '../../lib/ratings'
import { useOnline } from '../../lib/useOnline'
import { Note } from '../../components/look'
import { BookingServiceIcons } from './BookingServiceIcons'
import { StatusPill } from './StatusPill'
import { serviceName } from '../../lib/serviceName'
import { NeedOlder } from '../help/NeedOlder'
import { onServerClock, serverNow } from '../../lib/serverClock'

export function MyBookings() {
  const t = useT()
  const [when, setWhen] = useState<'upcoming' | 'past'>('upcoming')
  const show = (next: 'upcoming' | 'past') => {
    // The other list from its top: its grey shapes may be as tall as this one
    if (next !== when) window.scrollTo(0, 0)
    setWhen(next)
  }

  return (
    <Page title={t('bookings.myBookingsTitle')}>
      <div role="group" aria-label={t('bookings.whichBookings')} className="flex gap-2">
        <Chip selected={when === 'upcoming'} onClick={() => show('upcoming')}>
          {t('bookings.upcoming')}
        </Chip>
        <Chip selected={when === 'past'} onClick={() => show('past')}>
          {t('bookings.past')}
        </Chip>
      </div>
      {when === 'upcoming' ? <Upcoming /> : <Past />}
    </Page>
  )
}

/** Offline, the list kept on screen says from when it is, as Home and the booking do. */
function Offline({ readAt }: { readAt: number }) {
  const t = useT()
  return (
    <Note icon="wifi" tone="warn">
      {t('list.offline', { time: timeIst(new Date(onServerClock(readAt)).toISOString()) })}
    </Note>
  )
}

function Upcoming() {
  const t = useT()
  const list = useUpcomingBookings()
  const online = useOnline()
  const bookings = () => {
  if (list.isPending) return null
  // Only when nothing is on screen yet: a failed refresh keeps the bookings (and their start codes) and says so
  if (list.isError && !list.data) return <ErrorState message={messageOf(list.error)} onRetry={() => list.refetch()} />
  const stale = !online ? <Offline readAt={list.dataUpdatedAt} /> : list.isError && <Banner tone="warn">{t('bookings.refreshFailed')}</Banner>
  if (list.data.length === 0) {
    return (
      <>
      {stale}
      <EmptyScreen picture={<LineIcon name="bookings" size={46} />} title={t('bookings.noUpcoming')} body={t('bookings.noUpcomingBody')} to="/" action={t('bookings.findSalon')} />
      </>
    )
  }
  return (
    <>
      {stale}
      <ul className="flex flex-col gap-3">
        {list.data.map((b, i) => (
          <li key={b.id}>
            <BookingCard b={b} index={i} />
          </li>
        ))}
      </ul>
    </>
  )
  }
  return (
    <ShapesSwap grow loading={list.isPending} shapes={<CardShapes count={3} height="7.375rem" />} className="flex flex-1 flex-col gap-3">
      {bookings()}
    </ShapesSwap>
  )
}

/** Past bookings, latest first, 30 at a time with "Show more bookings" (as the salon list). */
function Past() {
  const t = useT()
  const list = usePastBookings()
  const online = useOnline()
  const listRef = useRef<HTMLUListElement | null>(null)
  const countRef = useRef<HTMLParagraphElement | null>(null)
  // Index of the first booking the next page brings (set when "Show more bookings" is tapped)
  const focusIndex = useRef<number | null>(null)
  const items = uniqueById(list.data?.pages ?? [])
  const loaded = items.length
  // "You're offline" from a tap: only while the list is as it was then (gone once a page loads)
  const [offlineAt, setOfflineAt] = useState<number | null>(null)
  const offlineTap = offlineAt !== null && offlineAt === loaded
  // At the cap with a full last page: ask whether anything really comes after (exactly 300: nothing)
  const pages = list.data?.pages ?? []
  const last = pages[pages.length - 1]
  const full = pages.length >= PAST_MAX_PAGES && last !== undefined && last.length >= PAST_PAGE
  const afterCap = useMorePastAfterCap(full ? { afterStart: last[last.length - 1].startsAt, afterId: last[last.length - 1].id } : null)

  // After "Show more bookings", focus the first booking that appeared; when the page brought nothing (exactly 30
  // were left) the button is gone, so focus goes to the count; after a failed page it stays on the button.
  const fetchingMore = list.isFetchingNextPage
  useEffect(() => {
    if (focusIndex.current === null || fetchingMore) return
    if (loaded > focusIndex.current) {
      listRef.current?.querySelector<HTMLAnchorElement>(`a[data-index="${focusIndex.current}"]`)?.focus()
    } else if (!document.activeElement || document.activeElement === document.body) {
      countRef.current?.focus()
    }
    focusIndex.current = null
  }, [loaded, fetchingMore])

  const bookings = () => {
  if (list.isPending) return null
  // Only when nothing is on screen yet: a failed "Show more" (or refresh) keeps the list and says so
  if (list.isError && !list.data) return <ErrorState message={messageOf(list.error)} onRetry={() => list.refetch()} />
  if (loaded === 0) {
    return (
      <>
        {!online && <Offline readAt={list.dataUpdatedAt} />}
        <EmptyScreen picture={<LineIcon name="bookings" size={46} />} title={t('bookings.noPast')} to="/" action={t('bookings.findSalon')} />
      </>
    )
  }
  const capped = full && afterCap.data === true
  const moreFailed = list.isFetchNextPageError
  const refreshFailed = online && list.isRefetchError

  return (
    <section aria-label={t('bookings.pastBookings')} className="flex flex-col gap-3">
      {!online && <Offline readAt={list.dataUpdatedAt} />}
      <p ref={countRef} tabIndex={-1} className="text-sm text-muted focus:outline-none">
        {list.hasNextPage || capped
          ? t('bookings.latestCount', { count: loaded })
          : t('bookings.pastCount', { count: loaded })}
      </p>
      <p aria-live="polite" className="sr-only">
        {t('bookings.shownCount', { count: loaded })}
      </p>
      <ul ref={listRef} aria-busy={list.isFetchingNextPage} className="flex flex-col gap-3">
        {items.map((b, i) => (
          // Drawn only near the screen (the browser skips cards far off it but keeps them in the page)
          <li key={b.id} className="[content-visibility:auto] [contain-intrinsic-size:auto_112px]">
            <BookingCard b={b} index={i} />
          </li>
        ))}
      </ul>
      {capped && <NeedOlder note={t('bookings.showingLatest', { count: loaded })} about={t('bookings.pastBookings')} />}
      {(moreFailed || offlineTap || refreshFailed) && (
        <p role="alert" className="text-sm text-bad">
          {offlineTap
            ? t('bookings.offlineTap')
            : moreFailed
              ? isApiError(list.error, 'NETWORK')
                ? t('bookings.moreOffline')
                : t('bookings.moreFailed')
              : t('bookings.refreshFailed')}
        </p>
      )}
      {list.hasNextPage && (
        // aria-busy, not disabled: a disabled button would drop the keyboard focus while it loads
        <Button
          variant="secondary"
          aria-busy={list.isFetchingNextPage}
          onClick={() => {
            if (list.isFetchingNextPage) return
            if (!navigator.onLine) {
              setOfflineAt(loaded)
              return
            }
            setOfflineAt(null)
            focusIndex.current = loaded
            void list.fetchNextPage()
          }}
        >
          {list.isFetchingNextPage ? t('bookings.loadingMore') : t('bookings.showMore')}
        </Button>
      )}
    </section>
  )
  }
  return (
    <ShapesSwap grow loading={list.isPending} shapes={<CardShapes count={3} height="7.375rem" />} className="flex flex-1 flex-col gap-3">
      {bookings()}
    </ShapesSwap>
  )
}

function BookingCard({ b, index }: { b: Booking; index: number }) {
  const t = useT()
  const [now] = useState(serverNow)
  return (
    <Link
      to={`/bookings/${b.id}`}
      data-index={index}
      className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4 transition hover:bg-raised"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 font-semibold break-words">{b.salonName}</p>
        <StatusPill booking={b} />
      </div>
      <p className="text-link">{dateTimeIst(b.startsAt)}</p>
      {/* The pictures inline before the services (not alone on their own line); two lines at most, so the price at
          the end still shows with several services in a long language */}
      <div className="flex items-start gap-2">
        <BookingServiceIcons services={b.services} />
        <p className="line-clamp-2 min-w-0 text-sm break-words text-muted">
          {b.services.map((s) => serviceName(s.name)).join(', ')} · {rupees(b.totalPricePaise, b.priceIsFrom)}
        </p>
      </div>
      {b.barberChanged && b.barber && <p className="text-sm font-semibold break-words text-accent">{t('barber.changedTitle', { now: b.barber.name })}</p>}
      {!b.rating && canRate(b.rateUntil, now) && <p className="text-sm font-semibold text-link">{t('bookings.rateYourVisit')}</p>}
    </Link>
  )
}
