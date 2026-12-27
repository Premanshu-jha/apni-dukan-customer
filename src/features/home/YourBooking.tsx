import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { atBookingLimit, useBooking, useLastVisit, useOtherRecentSalons, useUpcomingBookings } from '../../api/bookings'
import { isApiError } from '../../api/errors'
import { useSalon } from '../../api/salons'
import type { Booking } from '../../api/types'
import { addDays, compareTimes, dateOfIst, dayLabel, todayIst } from '../../lib/ist'
import { CopyBoth } from '../../components/look'
import { useNow } from '../../lib/useNow'
import { DirectionsButton } from '../bookings/Directions'
import { LostCard } from '../bookings/LostCard'
import { lostLeads, useLost } from '../bookings/lost'
import { SmallTicket } from '../bookings/Ticket'
import { RemindersLine } from '../profile/Notifications'
import { bookAgainLink, bookAgainState } from './bookAgain'
import { useT } from '../../i18n'
import { serviceName } from '../../lib/serviceName'
import { SavedRow, useSavedChips } from '../saved/SavedRow'
import { serverNow } from '../../lib/serverClock'

/** Its page was read, and it hasn't gone since. A refresh that failed (no internet) takes nothing away. */
const canOpen = (salon: ReturnType<typeof useSalon>) => salon.data !== undefined && !isApiError(salon.error, 'SALON_NOT_FOUND')

/** One other salon to book the same services at again: shown only while that salon can be opened. */
function BookAgainChip({ booking }: { booking: Booking }) {
  const salon = useSalon(booking.salonId)
  if (!canOpen(salon)) return null
  return (
    <Link
      to={bookAgainLink(booking)}
      state={bookAgainState(booking)}
      className="inline-flex min-h-12 max-w-full items-center rounded-full border border-line bg-surface px-4 py-1 text-sm font-medium break-words"
    >
      {booking.salonName}
    </Link>
  )
}

/** Bookings still to come or under way: the ones "Your booking" is about. */
function isAhead(b: Booking): boolean {
  return b.status === 'CONFIRMED' || b.status === 'IN_SERVICE'
}

/** Home asks for the bookings at most this often (on opening Home and on coming back to the app). */
const HOME_STALE_MS = 30_000

/**
 * On Home, for someone who has booked before: their next booking (or the one under way) as its ticket, with the way there.
 * "Want to book again?" with Book now, which opens the same salon with the same services ticked, then stands under the
 * search (BookAgainWhileBooked). With nothing coming up, Book now repeats the latest visit that happened (never one cancelled or missed), if that salon still takes bookings.
 * Nothing shows for a first-time customer, while loading, or if the bookings can't be read (Home stays as it was;
 * My bookings says what went wrong). At the limit of upcoming bookings there is no Book now: a third is refused.
 */
export function YourBooking() {
  const t = useT()
  // When Home opened (the reminders line's "an hour still to go" needs no ticking clock)
  const [openedAt] = useState(() => serverNow())
  const upcoming = useUpcomingBookings({ staleTime: HOME_STALE_MS })
  const ahead = upcoming.data ? upcoming.data.filter(isAhead).sort((x, y) => compareTimes(x.startsAt, y.startsAt)) : []
  const listed = ahead[0] ?? null
  // In its last half hour the booking itself is followed: "I can't find the salon" and what the salon answers
  const now = useNow()
  const atTheDoor = listed?.status === 'CONFIRMED' && !!listed.cantFind && now >= Date.parse(listed.cantFind.sendFrom)
  const live = useBooking(listed?.id ?? '', atTheDoor)
  const fresh = atTheDoor && live.data?.id === listed.id ? live.data : null
  const ended = fresh !== null && !isAhead(fresh)
  const { refetch } = upcoming
  useEffect(() => {
    if (ended) void refetch()
  }, [ended, refetch])
  const next = fresh && !ended ? fresh : listed
  const lost = useLost(next, now)
  // The last visit only once the upcoming list says there is nothing ahead (never from a cache while it loads)
  const pastWanted = upcoming.data !== undefined && next === null
  const lastVisit = useLastVisit({ enabled: pastWanted })
  const others = useOtherRecentSalons({ enabled: pastWanted })
  const last = pastWanted ? (lastVisit.data ?? null) : null
  // Its salon may have closed or been taken off the app since: offered only while it can be opened
  const salon = useSalon(last?.salonId ?? '')
  const lastOk = last !== null && canOpen(salon)
  const again = next ?? (lastOk ? last : null)
  // With saved salons to name, their row takes the place of "Book the same again at:"
  const hasSaved = useSavedChips(again?.salonId).length > 0
  // The salon's number, to copy on the day
  const nextSalon = useSalon(next && dateOfIst(next.startsAt) === todayIst() ? next.salonId : '')
  if (!again) return <SavedRow />
  const phone = next?.publicPhone ?? nextSalon.data?.publicPhone
  const lostShown = lost.view
  const full = atBookingLimit(ahead)
  const isToday = next !== null && dateOfIst(next.startsAt) === todayIst()
  // Who they chose; while the salon's change waits for an answer, that is said instead
  const who = next?.requestedBarber && next.barber && !next.barberChanged ? next.barber : null

  return (
    <>
    <section aria-labelledby="your-booking" className="flex flex-col gap-2.5">
      {next && (
        <>
          <h2 id="your-booking" className="font-display text-lg leading-snug font-semibold">
            {t('home.yourBooking')}
          </h2>
          <SmallTicket booking={next} who={who} day={dayLabel(dateOfIst(next.startsAt))} to={`/bookings/${next.id}`} />
          {/* The salon gave it to someone else than the one they chose: seen here too, with notifications off */}
          {next.barberChanged && next.barber && (
            <Link to={`/bookings/${next.id}`} className="inline-flex min-h-12 items-center text-sm font-semibold break-words text-accent">
              {t('barber.changedTitle', { now: next.barber.name })}
            </Link>
          )}
          {/* The way there: the main thing on the day, quiet before it */}
          {next.status === 'CONFIRMED' && (
            <>
              {lostShown && <LostCard booking={next} lost={lost} now={now} landmark={next.landmark ?? nextSalon.data?.landmark} phone={phone} />}
              <DirectionsButton to={`/bookings/${next.id}/way`} quiet={!isToday || lostLeads(lostShown)} />
              {isToday && lostShown !== 'noAnswer' && <CopyBoth address={`${next.salonName}, ${next.salonAddress}`} phone={phone} />}
            </>
          )}
          {/* From the day before the visit (earlier it only pushes the search down), where a reminder is still to come (sent 1 hour before, for a booking made more than 75 minutes ahead) */}
          {next.status === 'CONFIRMED' && dateOfIst(next.startsAt) <= addDays(todayIst(), 1) && Date.parse(next.startsAt) - openedAt > 75 * 60_000 && <RemindersLine />}
          {ahead.length > 1 && (
            <Link to="/bookings" className="text-sm text-link underline">
              {t('home.seeAllBookings', { count: ahead.length })}
            </Link>
          )}
        </>
      )}
      {!full && !next && <BookAgain booking={again} />}
      {/* Other salons they went to: one tap books the same services there again */}
      {!full && !next && !hasSaved && (others.data?.length ?? 0) > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted">{t('home.alsoBookAgain')}</span>
          {others.data!.map((b) => (
            <BookAgainChip key={b.salonId} booking={b} />
          ))}
        </div>
      )}
    </section>
    {/* The salon named above isn't named again in the row */}
    <SavedRow skip={again.salonId} />
    </>
  )
}

/** "Your booking" has a button of its own to lead with: a booking ahead, or Book now for the last visit (read once, for both). */
export function useHomeLeads(): boolean {
  const upcoming = useUpcomingBookings({ staleTime: HOME_STALE_MS })
  const ahead = upcoming.data?.some(isAhead) ?? false
  const last = useLastVisit({ enabled: upcoming.data !== undefined && !ahead })
  const salon = useSalon(ahead ? '' : (last.data?.salonId ?? ''))
  return ahead || (last.data != null && canOpen(salon))
}

/** "Want to book again?" with Book now: that salon with the same services ticked. Outlined while a booking is ahead. */
function BookAgain({ booking, ahead = false }: { booking: Booking; ahead?: boolean }) {
  const t = useT()
  return (
    // The words take the row and the button drops under them when both don't fit (Telugu on a 360px phone)
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4">
      <div className="min-w-0 flex-1 basis-40">
        <h2 id={ahead ? undefined : 'your-booking'} className="font-semibold">
          {t('home.bookAgainTitle')}
        </h2>
        <p className="text-sm text-muted">
          {booking.salonName} · {booking.services.map((s) => serviceName(s.name)).join(', ')}
          {ahead && ` · ${t('home.anotherTime')}`}
        </p>
      </div>
      <Link
        to={bookAgainLink(booking)}
        state={bookAgainState(booking)}
        className={`ml-auto flex min-h-12 shrink-0 items-center justify-center rounded-xl px-4 font-semibold whitespace-nowrap ${ahead ? 'border border-brand text-link active:bg-raised' : 'bg-action text-action-ink active:bg-action-deep'}`}
      >
        {t('home.bookNow')}
      </Link>
    </div>
  )
}

/** While a booking is ahead, booking there again comes after the search: getting to the salon is first. Not at the limit. */
export function BookAgainWhileBooked() {
  const upcoming = useUpcomingBookings({ staleTime: HOME_STALE_MS })
  const ahead = upcoming.data ? upcoming.data.filter(isAhead).sort((x, y) => compareTimes(x.startsAt, y.startsAt)) : []
  if (!ahead[0] || atBookingLimit(ahead)) return null
  return <BookAgain booking={ahead[0]} ahead />
}
