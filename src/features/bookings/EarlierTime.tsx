import type { Ref } from 'react'
import { useNavigate } from 'react-router'
import { useMoveBooking } from '../../api/bookings'
import { isApiError, messageOf } from '../../api/errors'
import { useSalonBarbers, useSlots } from '../../api/salons'
import type { Booking } from '../../api/types'
import { LOADER } from '../../components/movements'
import { Banner, Button, Card, Loading } from '../../components/ui'
import { useT } from '../../i18n'
import { personOf, samePerson } from '../../lib/askedFor'
import { dateOfIst, dateTimeIst, minutesUntil, timeIst } from '../../lib/ist'

/**
 * "An earlier time opened", from the message's link: one tap moves the booking there. `withId` is the person whose time it is (a message
 * from before doesn't say it). Moving is a yes to a time, never to a person: while the salon's change of person waits for an answer
 * (`changed`), it is offered only with a person named on the button; without one, she first chooses below who serves her.
 */
export function EarlierTime({ booking: b, earlier, withId, person, changed, ref, onMoved, onFailed }: {
  booking: Booking
  earlier: string
  withId: string | null
  /** Which person that profile was when the message was sent */
  person: number | undefined
  changed: boolean
  ref: Ref<HTMLDivElement>
  /** The server's answer: also one that changed nothing (`unchanged`) */
  onMoved: (moved: Booking) => void
  /** The button is replaced by the answer: the focus stays on the card, not the page top */
  onFailed: () => void
}) {
  const t = useT()
  const navigate = useNavigate()
  const move = useMoveBooking()
  const current = timeIst(b.startsAt)
  const time = timeIst(earlier)
  const open = b.canMove && minutesUntil(earlier) > 0
  const ids = withId !== null && open ? b.services.map((s) => s.serviceId) : []
  const barbers = useSalonBarbers(b.salonId, ids)
  const slots = useSlots(b.salonId, ids, dateOfIst(earlier), b.id, withId)
  // The very person of the message, as the salon has them now. A link that doesn't say which person it was (from before) can't be told
  // from somebody else on that profile, while she hasn't answered
  const listed = barbers.data?.barbers.find((x) => withId !== null && samePerson(x, { id: withId, person }) && !(changed && person === undefined && x.person !== undefined))
  // Whom it is with now is the question itself: never offered in one tap while it waits for her answer
  const itself = changed && listed !== undefined && samePerson(listed, b.barber)
  const name = listed?.name
  const reading = ids.length > 0 && (barbers.isPending || slots.isPending)
  // Still free, with somebody we can name
  const free = slots.data?.starts.some((s) => Date.parse(s.startAt) === Date.parse(earlier)) === true
  const known = name !== undefined && free && !itself
  const elsewhere = isApiError(move.error, 'PERSON_CHANGED')
  const taken = isApiError(move.error, 'SLOT_TAKEN') || isApiError(move.error, 'BARBER_NOT_AVAILABLE')
  const seeOthers = (text: string) => (
    <>
      <Banner tone="warn">{text}</Banner>
      <Button variant="secondary" onClick={() => navigate(`/bookings/${b.id}/move`)}>
        {t('bookings.seeOtherTimes')}
      </Button>
    </>
  )
  const chooseFirst = open && changed && !reading && !taken && (elsewhere || !known)
  return (
    <div ref={ref} tabIndex={-1} className="outline-none">
      <Card className="flex flex-col gap-3">
        <p className="font-semibold">
          {chooseFirst ? t('barber.earlierChooseFirst') : known ? t('barber.earlierWith', { name, when: dateTimeIst(earlier) }) : t('bookings.earlierOpened', { when: dateTimeIst(earlier) })}
        </p>
        {!b.canMove ? (
          <p className="text-sm text-muted">{t('bookings.earlierCantMove', { time: current })}</p>
        ) : !open ? (
          <p className="text-sm text-muted">{t('bookings.earlierPassed', { time: current })}</p>
        ) : taken ? (
          seeOthers(t('bookings.earlierTaken', { time, current }))
        ) : isApiError(move.error, 'OUTSIDE_WINDOW') ? (
          seeOthers(t('bookings.earlierTooSoon', { time, current }))
        ) : reading ? (
          <Loading />
        ) : chooseFirst ? null : elsewhere || (withId !== null && listed === undefined && barbers.data) ? (
          // Not there any more: nothing is said of the time, which may well be free with others
          seeOthers(t('bookings.timeNotFree'))
        ) : withId !== null && !known && !barbers.isError && !slots.isError ? (
          // Read, and it is gone since the message
          seeOthers(t('bookings.earlierTaken', { time, current }))
        ) : (
          <>
            <p className="text-sm text-muted">{t('bookings.earlierFirstWins', { time: current })}</p>
            {move.isError && <Banner tone="bad">{messageOf(move.error)}</Banner>}
            <Button
              progress={LOADER} busy={move.isPending}
              onClick={() =>
                move.mutate(
                  known
                    ? { id: b.id, salonId: b.salonId, startAt: earlier, staffId: withId, ...personOf(listed), byName: true }
                    : // A booking that asked for someone is told of his freed times only: it stays with him
                      { id: b.id, salonId: b.salonId, startAt: earlier, staffId: b.requestedBarber ? (b.barber?.id ?? null) : null, ...(b.requestedBarber ? personOf(b.barber) : {}) },
                  { onSuccess: onMoved, onError: onFailed },
                )
              }
            >
              {known ? t('barber.moveToWith', { time, name }) : t('bookings.moveTo', { time })}
            </Button>
          </>
        )}
      </Card>
    </div>
  )
}
