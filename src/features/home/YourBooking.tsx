import { useState } from 'react'
import { Link } from 'react-router'
import { MAX_UPCOMING, useLastVisit, useOtherRecentSalons, useUpcomingBookings } from '../../api/bookings'
import { useSalon } from '../../api/salons'
import type { Booking } from '../../api/types'
import { compareTimes, dateOfIst, dayLabel, timeIst, todayIst } from '../../lib/ist'
import { rupees } from '../../lib/money'
import { BookingServiceIcons } from '../bookings/BookingServiceIcons'
import { Directions } from '../bookings/Directions'
import { StatusPill } from '../bookings/StatusPill'
import { RemindersLine } from '../profile/Notifications'
import { bookAgainLink, bookAgainState } from './bookAgain'
import { useT } from '../../i18n'
import { serviceName } from '../../lib/serviceName'
import { useSavedSalons } from '../../api/saved'
import { SavedRow } from '../saved/SavedRow'

/** One other salon to book the same services at again: shown only while that salon can be opened. */
function BookAgainChip({ booking }: { booking: Booking }) {
  const salon = useSalon(booking.salonId)
  if (!salon.isSuccess) return null
  return (
    <Link
      to={bookAgainLink(booking)}
      state={bookAgainState(booking)}
      className="inline-flex min-h-11 max-w-full items-center rounded-full border border-line bg-surface px-4 py-1 text-sm font-medium break-words"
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
 * On Home, for someone who has booked before: their next booking (or the one under way) with its details, then
 * "Want to book again?" with Book now, which opens the same salon with the same services ticked. With nothing coming
 * up, Book now repeats the latest past booking (completed, cancelled or missed), if that salon still takes bookings.
 * Nothing shows for a first-time customer, while loading, or if the bookings can't be read (Home stays as it was;
 * My bookings says what went wrong). At the limit of upcoming bookings there is no Book now: a third is refused.
 */
export function YourBooking() {
  const t = useT()
  // When Home opened (the reminders line's "an hour still to go" needs no ticking clock)
  const [openedAt] = useState(() => Date.now())
  const upcoming = useUpcomingBookings({ staleTime: HOME_STALE_MS })
  const ahead = upcoming.isSuccess ? upcoming.data.filter(isAhead).sort((x, y) => compareTimes(x.startsAt, y.startsAt)) : []
  const next = ahead[0] ?? null
  // The last visit only once the upcoming list says there is nothing ahead (never from a cache while it loads)
  const pastWanted = upcoming.isSuccess && next === null
  const lastVisit = useLastVisit({ enabled: pastWanted })
  const others = useOtherRecentSalons({ enabled: pastWanted })
  const last = pastWanted ? (lastVisit.data ?? null) : null
  // Its salon may have closed or been taken off the app since: offered only while it can be opened
  const salon = useSalon(last?.salonId ?? '')
  const lastOk = last !== null && salon.isSuccess
  const again = next ?? (lastOk ? last : null)
  // With saved salons, their row takes the place of "Book the same again at:"
  const hasSaved = (useSavedSalons().data?.pages[0]?.total ?? 0) > 0
  if (!again) return <SavedRow />
  // The limit counts bookings not started yet (AppointmentStore.activeBookings): one in the chair doesn't
  const full = ahead.filter((b) => b.status === 'CONFIRMED').length >= MAX_UPCOMING
  // The code is bold inside the sentence: one text, split where the code goes
  const [codeBefore, codeAfter = ''] = t('home.startCode').split('{code}')

  return (
    <>
    <section aria-labelledby="your-booking" className="flex flex-col gap-3">
      {next && (
        <>
          <h2 id="your-booking" className="font-display text-lg font-semibold">
            {t('home.yourBooking')}
          </h2>
          <Link
            to={`/bookings/${next.id}`}
            className="flex flex-col gap-1.5 rounded-2xl border border-brand/40 bg-brand/10 p-4 transition hover:bg-raised"
          >
            <div className="flex items-start justify-between gap-3">
              <p className="min-w-0 font-semibold break-words">{next.salonName}</p>
              <StatusPill status={next.status} />
            </div>
            <p className="font-semibold text-link">
              {t('home.bookingWhen', { day: dayLabel(dateOfIst(next.startsAt)), start: timeIst(next.startsAt), end: timeIst(next.endsAt) })}
            </p>
            <BookingServiceIcons services={next.services} />
            <p className="line-clamp-2 text-sm break-words text-muted">
              {next.services.map((s) => serviceName(s.name)).join(', ')} · {rupees(next.totalPricePaise, next.priceIsFrom)}
            </p>
            {/* The salon gave it to someone else than the one they chose: seen here too, with notifications off */}
            {next.barberChanged && next.barber && (
              <p className="text-sm font-semibold break-words text-accent">{t('barber.changedTitle', { now: next.barber.name })}</p>
            )}
            {next.status === 'CONFIRMED' && next.startCode && (
              <p className="text-sm">
                {codeBefore}
                <span className="text-2xl font-bold tracking-widest">{next.startCode}</span>
                {codeAfter}
              </p>
            )}
          </Link>
          {/* The way there, outside the card's link: its own buttons */}
          {next.status === 'CONFIRMED' && (
            // The whole block on the day; on another day only the one button (Home stays short)
            <Directions name={next.salonName} address={next.salonAddress} mapLink={next.mapLink} compact={dateOfIst(next.startsAt) !== todayIst()} />
          )}
          {/* Only where a reminder is still to come (sent 1 hour before, for a booking made more than 75 minutes ahead) */}
          {next.status === 'CONFIRMED' && Date.parse(next.startsAt) - openedAt > 75 * 60_000 && <RemindersLine />}
          {ahead.length > 1 && (
            <Link to="/bookings" className="text-sm text-link underline">
              {t('home.seeAllBookings', { count: ahead.length })}
            </Link>
          )}
        </>
      )}
      {!full && (
        // The words take the row and the button drops under them when both don't fit (Telugu on a 360px phone)
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4">
          <div className="min-w-0 flex-1 basis-40">
            <h2 id={next ? undefined : 'your-booking'} className="font-semibold">
              {t('home.bookAgainTitle')}
            </h2>
            <p className="text-sm text-muted">
              {again.salonName} · {again.services.map((s) => serviceName(s.name)).join(', ')}
              {next && ` · ${t('home.anotherTime')}`}
            </p>
          </div>
          <Link
            to={bookAgainLink(again)}
            state={bookAgainState(again)}
            className="ml-auto flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-xl bg-action px-4 font-semibold text-action-ink active:bg-action-deep"
          >
            {t('home.bookNow')}
          </Link>
        </div>
      )}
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
