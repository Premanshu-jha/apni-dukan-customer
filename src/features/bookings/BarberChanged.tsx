import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useKeepBarber } from '../../api/bookings'
import { isApiError, messageOf } from '../../api/errors'
import { useSalonBarbers } from '../../api/salons'
import type { BarberShown, Booking } from '../../api/types'
import { LineIcon } from '../../components/LineIcon'
import { TEXT_LINK } from '../../components/look'
import { LOADER } from '../../components/movements'
import { Banner, Button } from '../../components/ui'
import { useT } from '../../i18n'
import { canStillAsk, personOf, samePerson } from '../../lib/askedFor'
import { minutesUntil } from '../../lib/ist'
import { useSession } from '../../store/session'
import { chatLink } from '../help/helpLink'
import { BarberPhoto } from '../salon/BarberPicker'
import { changedAgain, seenAs } from './barberSeen'

/**
 * The salon gave the booking to someone else than the one they chose: who it was and who it is now, and their three ways
 * on. Nothing is chosen for them, and no answer keeps the time. Always about the latest change.
 */
export function BarberChanged({ booking, asked, now, withinHour, cancelling, onCancel, onKept }: {
  booking: Booking
  asked: BarberShown
  now: BarberShown
  /** Less than an hour to go: it can't be moved any more (today's rule); cancelling stays free here */
  withinHour: boolean
  /** A cancel is on its way */
  cancelling: boolean
  /** Opens the same "Cancel this booking?" as the button lower down */
  onCancel: () => void
  onKept: (name: string) => void
}) {
  const t = useT()
  const navigate = useNavigate()
  const keep = useKeepBarber()
  // Whom they tapped: the booking may name another one by the time the answer is here
  const [tried, setTried] = useState('')
  // The salon says this customer agreed to it: asked back, with the chat beside the ways on
  const saysYes = booking.salonSaysYes === true
  const userId = useSession((s) => s.user?.id ?? '')
  // The booking names the one they chose without his photo: from the salon's list, if he can still be chosen there
  const list = useSalonBarbers(booking.salonId, booking.services.map((s) => s.serviceId))
  // A new person on the same profile: its photo and its times are theirs now, not those of the one they chose
  const stillThere = canStillAsk(booking) && list.data !== undefined && canStillAsk(booking, list.data.barbers)
  const askedPhoto = asked.photoUrl ?? list.data?.barbers.find((b) => stillThere && samePerson(b, asked))?.photoUrl ?? null
  return (
    <section aria-labelledby="barber-changed" className="rounded-3xl border border-l-4 border-accent/45 border-l-accent bg-surface p-5">
      <div className="mb-4 flex items-center gap-3">
        <BarberPhoto name={asked.name} url={askedPhoto} className="h-20 w-20 shrink-0 rounded-2xl opacity-60 grayscale" />
        <span className="text-muted">
          <LineIcon name="arrow" size={26} />
        </span>
        <BarberPhoto name={now.name} url={now.photoUrl} className="h-20 w-20 shrink-0 rounded-2xl ring-2 ring-brand" />
      </div>
      <ChangedTitle key={seenAs(now)} userId={userId} booking={booking} now={now} saysYes={saysYes} />
      <p className="mt-1 text-muted">
        {t('barber.youChose', { name: asked.name })}
        {withinHour && ` ${t('barber.tooClose', { count: Math.max(1, minutesUntil(booking.startsAt)) })}`}
      </p>
      {booking.womanNotTold && <p className="mt-1">{t('barber.notToldWoman', { name: now.name })}</p>}
      {keep.isError && (
        <div className="mt-3">
          <Banner tone="bad">
            {isApiError(keep.error, 'PERSON_CHANGED') && keep.variables
              ? t('barber.personChanged', { name: tried, now: String(keep.error.details.name ?? '') })
              : messageOf(keep.error)}
          </Banner>
        </div>
      )}
      <div className="mt-4 flex flex-col gap-2">
        <Button
          variant="secondary"
          className="w-full border-brand"
          progress={LOADER} busy={keep.isPending}
          onClick={() => {
            setTried(now.name)
            keep.mutate({ id: booking.id, barberId: now.id, ...personOf(now) }, { onSuccess: () => onKept(now.name) })
          }}
        >
          {t('barber.keep', { name: now.name })}
        </Button>
        {booking.canMove && (
          <Button variant="secondary" className="w-full" onClick={() => navigate(`/bookings/${booking.id}/move${stillThere ? `?barber=${encodeURIComponent(asked.id)}` : ''}`)}>
            {stillThere ? t('barber.another', { name: asked.name }) : t('bookings.moveToAnother')}
          </Button>
        )}
        {booking.canChange && (
          <Button variant="secondary" className="w-full" stays progress={LOADER} busy={cancelling} onClick={onCancel}>
            {t('barber.cancelFree')}
          </Button>
        )}
      </div>
      {saysYes ? (
        <Link to={chatLink({ topic: 'SALON_PROBLEM', booking: booking.id, text: t('barber.saysYesText', { salon: booking.salonName, name: now.name }) })} className={`${TEXT_LINK} mt-1.5 gap-2`}>
          <LineIcon name="chat" size={20} />
          {t('page.tellUsChat')}
        </Link>
      ) : (
        <p className="mt-3 text-sm text-muted">{t('barber.noAnswer', { name: now.name })}</p>
      )}
    </section>
  )
}

/** Its own component, keyed on who it is now: whether this is the first change or another is looked up once. */
function ChangedTitle({ userId, booking, now, saysYes }: { userId: string; booking: Booking; now: BarberShown; saysYes: boolean }) {
  const t = useT()
  const [again] = useState(() => changedAgain(userId, booking.id, seenAs(now)))
  return (
    <h2 id="barber-changed" className="font-display text-lg leading-snug font-semibold break-words">
      {saysYes ? t('barber.salonSaysYes', { salon: booking.salonName, name: now.name }) : t(again ? 'barber.changedAgain' : 'barber.changedTitle', { now: now.name })}
    </h2>
  )
}
