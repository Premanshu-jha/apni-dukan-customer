import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { useBooking, useCancelBooking, useEarlierAlert, useMoveBooking } from '../../api/bookings'
import { ApiError, isApiError, messageOf } from '../../api/errors'
import { useSalon } from '../../api/salons'
import type { Booking } from '../../api/types'
import { Banner, Button, Card, ErrorState, Loading, Page, Sheet, Switch } from '../../components/ui'
import { useT } from '../../i18n'
import { dateTimeIst, minutesUntil, timeIst } from '../../lib/ist'
import { duration, rupees } from '../../lib/money'
import { NotificationsPrompt } from '../profile/Notifications'
import { Directions } from './Directions'
import { BarberChanged } from './BarberChanged'
import { BarberPhoto } from '../salon/BarberPicker'
import { RateVisit } from '../ratings/RateVisit'
import { StatusPill } from './StatusPill'
import { cancelIsLate, lateCancelFromOf } from './lateCancel'
import { cameLate, earlierOffer, isEarlier } from './status'
import { serviceName } from '../../lib/serviceName'
import { ServiceCircle, ServicePrice, ServiceText } from '../../components/ServiceRow'
import { Hint } from '../guide/Hint'
import { VisitTip } from '../guide/HomeGuide'
import { CallUs } from '../help/CallUs'
import { chatLink } from '../help/helpLink'
import { LineIcon } from '../../components/LineIcon'
import { isWalkInVisit } from './walkIn'
import { WasNow } from '../salon/price'

/** A missed mark that is gone (taken back, or she came late as a walk-in): its code, or from an older backend its reason. */
function missedTakenBack(b: Pick<Booking, 'cancelReason' | 'cancelReasonCode'>): boolean {
  return cameLate(b) || b.cancelReasonCode === 'NO_SHOW_UNDONE' || b.cancelReason === 'No-show undone'
}

/** Bookings can't be moved within this many minutes of the start (the backend's TOO_LATE_TO_MOVE). */
const NO_MOVE_MIN = 60

export function BookingDetail() {
  const t = useT()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const justBooked = params.get('new') === '1'
  // When the page opened: whether a reminder is still to come (a booking made more than 75 minutes ahead gets one)
  const [openedAt] = useState(() => Date.now())
  // "Go as soon as you can" ends by the clock while the page is open
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(timer)
  }, [])
  const earlier = earlierOffer(params.get('earlier'))
  // Opened from "How was your visit?"
  const toRate = params.get('rate') === '1'
  const booking = useBooking(id)
  // The salon no longer keeps it: past the time it is held until, not started
  const heldOver = booking.data?.status === 'CONFIRMED' && now > Date.parse(booking.data.heldUntil)
  // Its number, when the salon shows one, to call it then
  const salon = useSalon(heldOver ? booking.data!.salonId : '')
  const cancel = useCancelBooking()
  const earlierSwitch = useEarlierAlert()
  const move = useMoveBooking()
  const [asking, setAsking] = useState(false)
  // Back from Move booking: say it worked, at the top, in focus
  const here = useLocation()
  const [movedTo] = useState(() => (here.state as { movedTo?: string } | null)?.movedTo)
  const [note, setNote] = useState<string | null>(() => (movedTo ? t('bookings.movedTo', { when: dateTimeIst(movedTo) }) : null))
  // Said once: the history entry forgets it (Back to here, or a reload, doesn't say it again)
  useEffect(() => {
    if (movedTo) void navigate(here.pathname + here.search, { replace: true, state: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the screen opens
  }, [])
  // Another offer opened on this same screen (from the bell): the last offer's answer no longer applies
  const resetMove = move.reset
  useEffect(() => resetMove(), [earlier, resetMove])
  // After a move from the offer card, focus goes to the result (the card it was in is gone)
  const offerRef = useRef<HTMLDivElement>(null)
  const noteRef = useRef<HTMLDivElement>(null)
  const focusNote = useRef(movedTo !== undefined)
  useEffect(() => {
    if (note && focusNote.current && noteRef.current) {
      focusNote.current = false
      noteRef.current.focus()
      noteRef.current.scrollIntoView?.({ block: 'center' })
    }
  })

  if (booking.isPending) {
    return (
      <Page back="/bookings" title={t('bookings.bookingTitle')}>
        <Loading />
      </Page>
    )
  }
  // A failed refresh keeps the booking (its start code, directions, Move, Cancel) on screen with a note: a weak
  // signal inside the salon is exactly when it happens. Only no booking at all is an error page; a booking that
  // isn't there (404) can't come back by trying again, so it leads back to My bookings instead
  if (booking.isError && !booking.data) {
    const gone = booking.error instanceof ApiError && booking.error.status === 404
    return (
      <Page back="/bookings" title={t('bookings.bookingTitle')}>
        <ErrorState
          // Not there, or not this account's (a walk-in visit asked of another number): one plain answer for both, with
          // what to try, rather than the backend's "No such booking."
          message={gone ? t('bookings.notFoundHere') : messageOf(booking.error)}
          onRetry={gone ? undefined : () => booking.refetch()}
          action={gone ? <Link to="/bookings" className="font-semibold text-link underline">{t('bookings.backToMyBookings')}</Link> : undefined}
        />
      </Page>
    )
  }

  // Gone meanwhile (404 on a refresh): what was read stays for reference, but its start code and its Move and Cancel
  // aren't offered as if they still worked
  const gone = booking.isError && booking.error instanceof ApiError && booking.error.status === 404
  const b = gone ? { ...booking.data, startCode: null, canMove: false, canChange: false } : booking.data
  // A walk-in visit the salon added for this number: seen and rated, never changed (no number, no code, no Move or Cancel)
  const walkIn = isWalkInVisit(b)
  const no = b.bookingNo ?? ''
  const minutes = b.services.reduce((sum, s) => sum + s.durationMinutes, 0)
  // A line priced with the customer's loyalty reward (its percent on it), if the booking used one
  const rewardLine = b.services.find((s) => s.pricedAs === 'LOYALTY' && typeof s.loyaltyPercent === 'number')
  // Her booking shows what she pays: an offer's price stands alone. Only the loyalty reward crosses out the price
  // before it, and the total only when no offer is part of it
  const offerBooked = b.services.filter((s) => s.pricedAs === 'OFFER' || s.offerPrice)
  const struckTotal = rewardLine && offerBooked.length === 0 ? (b.totalListPricePaise ?? null) : null
  // Some really cheaper and some not: the cheaper ones are named, up to two (all, none or more: the prices say it)
  const cheaper = offerBooked.filter((s) => s.offerPrice?.lower)
  const namedCheaper = cheaper.length < offerBooked.length && cheaper.length <= 2 ? cheaper : []
  const withinHour = minutesUntil(b.startsAt) < NO_MOVE_MIN
  // The salon gave it to someone else than the one they chose, and they haven't answered
  const changed = !gone && b.status === 'CONFIRMED' && b.barberChanged === true && !!b.barber && !!b.requestedBarber
  // From the booking's own lateCancelFrom: a booking made for soon is free to cancel for its first 10 minutes
  const late = cancelIsLate(b)

  return (
    <Page
      back="/bookings"
      title={walkIn ? t('bookings.visitTitle') : t('bookings.bookingNo', { no })}
      help={walkIn
        ? { about: t('bookings.helpAboutVisit', { salon: b.salonName }), screen: 'bookings/visit' }
        : { about: t('bookings.helpAbout', { no }), screen: `bookings/${no.toLowerCase()}` }}
    >
      {/* Added by the salon, not booked here: what this page is for, in one line */}
      {walkIn && <Banner tone="info">{t('bookings.walkInNote')}</Banner>}
      {/* Gone meanwhile (404 on a refresh): say so, and lead back, rather than keep an old start code as if valid */}
      {gone ? (
        <Banner tone="bad">
          {t('bookings.goneNow')}{' '}
          <Link to="/bookings" className="font-semibold text-link underline">{t('bookings.backToMyBookings')}</Link>
        </Banner>
      ) : booking.isError && <Banner tone="warn">{t('bookings.refreshOneFailed')}</Banner>}
      {justBooked && b.status === 'CONFIRMED' && <Banner tone="good">{t('bookings.justBooked', { time: timeIst(b.startsAt) })}</Banner>}
      {note && (
        <div ref={noteRef} tabIndex={-1} role="status" className="outline-none">
          <Banner tone="info">{note}</Banner>
        </div>
      )}

      {earlier && b.status === 'CONFIRMED' && isEarlier(earlier, b.startsAt) && (
        <div ref={offerRef} tabIndex={-1} className="outline-none">
          <Card className="flex flex-col gap-3">
            <p className="font-semibold">{t('bookings.earlierOpened', { when: dateTimeIst(earlier) })}</p>
            {!b.canMove ? (
              <p className="text-sm text-muted">
                {t('bookings.earlierCantMove', { time: timeIst(b.startsAt) })}
              </p>
            ) : minutesUntil(earlier) <= 0 ? (
              <p className="text-sm text-muted">{t('bookings.earlierPassed', { time: timeIst(b.startsAt) })}</p>
            ) : isApiError(move.error, 'SLOT_TAKEN') || isApiError(move.error, 'OUTSIDE_WINDOW') ? (
              <>
                <Banner tone="warn">
                  {isApiError(move.error, 'SLOT_TAKEN')
                    ? t('bookings.earlierTaken', { time: timeIst(earlier), current: timeIst(b.startsAt) })
                    : t('bookings.earlierTooSoon', { time: timeIst(earlier), current: timeIst(b.startsAt) })}
                </Banner>
                <Button variant="secondary" onClick={() => navigate(`/bookings/${b.id}/move`)}>
                  {t('bookings.seeOtherTimes')}
                </Button>
              </>
            ) : (
              <>
                <p className="text-sm text-muted">
                  {t('bookings.earlierFirstWins', { time: timeIst(b.startsAt) })}
                </p>
                {move.isError && <Banner tone="bad">{messageOf(move.error)}</Banner>}
                <Button
                  busy={move.isPending}
                  onClick={() =>
                    move.mutate(
                      // A booking that asked for someone is told of his freed times only: it stays with him
                      { id: b.id, salonId: b.salonId, startAt: earlier, staffId: b.requestedBarber ? (b.barber?.id ?? null) : null },
                      {
                        onSuccess: (moved) => {
                          setNote(t('bookings.movedTo', { when: dateTimeIst(moved.startsAt) }))
                          setParams({}, { replace: true })
                          focusNote.current = true
                        },
                        // The button is replaced by the answer: keep focus on the card, not the page top
                        onError: () => offerRef.current?.focus(),
                      },
                    )
                  }
                >
                  {t('bookings.moveTo', { time: timeIst(earlier) })}
                </Button>
              </>
            )}
          </Card>
        </div>
      )}

      {changed && (
        <BarberChanged
          booking={b}
          now={b.barber!}
          asked={b.requestedBarber!}
          withinHour={withinHour}
          onCancel={() => setAsking(true)}
          onKept={(name) => {
            focusNote.current = true
            setNote(t('barber.kept', { name }))
          }}
        />
      )}

      <Card className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-lg font-semibold break-words">{b.salonName}</p>
          </div>
          <StatusPill booking={b} />
        </div>
        <p className="text-xl font-bold text-link">{dateTimeIst(b.startsAt)}</p>
        {/* Who they chose (or kept), to know him at the salon; a booking with Anyone doesn't name who the salon picks */}
        {!changed && b.requestedBarber && b.barber && (b.status === 'CONFIRMED' || b.status === 'IN_SERVICE') && (
          <div className="flex items-center gap-4 border-t border-line pt-3">
            <BarberPhoto name={b.barber.name} url={b.barber.photoUrl} className="h-[72px] w-[72px] shrink-0 rounded-2xl" />
            <p className="min-w-0 text-lg leading-snug font-semibold break-words">{t('barber.with', { name: b.barber.name })}</p>
          </div>
        )}
        {/* Done, cancelled or missed: the address only (no way there to show) */}
        {b.status !== 'CONFIRMED' && b.status !== 'IN_SERVICE' && <p className="text-sm text-muted">{b.salonAddress}</p>}
      </Card>

      {/* Just booked: what happens next, in three short lines */}
      {justBooked && b.status === 'CONFIRMED' && (
        <Card className="flex flex-col gap-2">
          <p className="font-semibold">{t('bookings.nextTitle')}</p>
          <ol className="flex list-decimal flex-col gap-1 pl-5 text-sm">
            {/* The reminder is sent only for a booking made more than 75 minutes ahead (SalonNotices) */}
            {Date.parse(b.startsAt) - openedAt > 75 * 60_000 && <li>{t('bookings.nextReminder')}</li>}
            <li>{t('bookings.nextArrive')}</li>
            {/* Within the hour it can't be moved: its rule is under Cancel, below */}
            {b.canMove && !withinHour && <li>{t('bookings.nextChange')}</li>}
          </ol>
        </Card>
      )}

      {/* A first booking's page: what it is for (once per account) */}
      {b.status === 'CONFIRMED' && b.startCode && <Hint name="hint.booking">{t('guide.hintBooking')}</Hint>}
      {b.status === 'CONFIRMED' && b.startCode && (
        <Card className="flex flex-col items-center gap-2 text-center">
          <p className="text-sm text-muted">{t('bookings.showCode')}</p>
          <p aria-label={t('bookings.startCode', { code: b.startCode.split('').join(' ') })} className="font-mono text-5xl font-bold tracking-[0.3em]">
            {b.startCode}
          </p>
          {!heldOver && <p className="text-sm text-muted">{t('bookings.arriveBy', { time: timeIst(b.heldUntil) })}</p>}
          {heldOver ? (
            // The time is over: what to do now, no longer "go as soon as you can"
            <>
              <p className="text-sm font-semibold">{t('bookings.heldOver', { time: timeIst(b.heldUntil) })}</p>
              {salon.data?.phone && (
                <a href={`tel:${salon.data.phone}`} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-brand px-5 font-semibold text-link">
                  <LineIcon name="phone" size={18} />
                  {t('cards.call')}
                </a>
              )}
              <Link to={`/salons/${b.salonId}`} className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-action px-5 font-semibold text-action-ink active:bg-action-deep">
                {t('bookings.bookAnotherTime')}
              </Link>
            </>
          ) : b.canMove && !withinHour ? (
            <Link to={`/bookings/${b.id}/move`} className="inline-flex min-h-11 items-center text-sm font-semibold text-link underline">
              {t('bookings.runningLate')}
            </Link>
          ) : (
            // Too late to move: what being late means here, and a person to tell
            <p className="text-sm">{t('bookings.runningLateSoon', { time: timeIst(b.heldUntil) })}</p>
          )}
        </Card>
      )}
      {/* The way there, under the code (what they show when they arrive) */}
      {(b.status === 'CONFIRMED' || b.status === 'IN_SERVICE') && (
        <Card>
          {/* In the chair already, or too late: the way there is no longer the main thing */}
          <Directions name={b.salonName} address={b.salonAddress} mapLink={b.mapLink} quiet={b.status === 'IN_SERVICE' || heldOver} />
        </Card>
      )}
      {/* Marked missed, or cancelled by the salon: "this is wrong" right here, with what happened already written */}
      {b.status === 'NO_SHOW' && (
        <Banner tone="warn">
          {t('bookings.missedByMistake')}{' '}
          <Link
            to={chatLink({ topic: 'BOOKING', booking: b.id, text: t('bookings.missedText', { no, when: dateTimeIst(b.startsAt), salon: b.salonName }) })}
            className="font-semibold underline"
          >
            {t('bookings.tellUs')}
          </Link>
        </Banner>
      )}
      {/* Cancelled by the salon (not the salon taking back a missed mark: that is good news, nothing to do) */}
      {b.status === 'CANCELLED_BY_SALON' && !missedTakenBack(b) && (
        <div className="flex flex-col gap-2">
          <Link to={`/salons/${b.salonId}`} className="inline-flex min-h-12 items-center justify-center rounded-xl bg-action active:bg-action-deep px-5 font-semibold text-action-ink">
            {t('bookings.bookAnotherTime')}
          </Link>
          <Link
            to={chatLink({ topic: 'SALON_PROBLEM', booking: b.id, text: t('bookings.salonCancelledText', { no, salon: b.salonName }) })}
            className="py-1 text-center text-sm text-link underline"
          >
            {t('bookings.tellUsWhatHappened')}
          </Link>
        </div>
      )}

      {b.status === 'CANCELLED_BY_SALON' && missedTakenBack(b) && <Banner tone="info">{t(cameLate(b) ? 'bookings.cameLate' : 'bookings.missedTakenBack')}</Banner>}
      {b.cancelReason && !missedTakenBack(b) && (b.status === 'CANCELLED_BY_SALON' || b.status === 'CANCELLED_BY_CUSTOMER') && (
        <Banner tone={b.status === 'CANCELLED_BY_SALON' ? 'bad' : 'info'}>{t('bookings.reason', { reason: b.cancelReason })}</Banner>
      )}

      <Card className="flex flex-col gap-2">
        <ul className="flex flex-col gap-2">
          {b.services.map((s) => (
            <li key={s.serviceId} className="flex flex-wrap items-center justify-between gap-x-3">
              {/* As wide as its picture and the name's longest word: a price that doesn't fit beside them goes under them */}
              <span className="flex max-w-full flex-1 items-center gap-3">
                {/* The picture its name fits, so the service is known without reading */}
                <ServiceCircle service={s} />
                <ServiceText name={serviceName(s.name)}>{duration(s.durationMinutes)}</ServiceText>
              </span>
              <span className="ml-auto text-right">
                {s.pricedAs === 'LOYALTY' && s.listPricePaise != null ? (
                  <WasNow was={rupees(s.listPricePaise, s.priceIsFrom)} now={rupees(s.pricePaise, s.priceIsFrom)} />
                ) : (
                  <ServicePrice>{rupees(s.pricePaise, s.priceIsFrom)}</ServicePrice>
                )}
              </span>
            </li>
          ))}
        </ul>
        <div className="flex justify-between gap-3 border-t border-line pt-2 font-bold">
          <span>{t('bookings.totalAbout', { duration: duration(minutes) })}</span>
          <span className="text-right">
            {struckTotal !== null ? (
              <WasNow was={rupees(struckTotal, b.priceIsFrom)} now={rupees(b.totalPricePaise, b.priceIsFrom)} wasClass="font-normal text-muted" />
            ) : (
              rupees(b.totalPricePaise, b.priceIsFrom)
            )}
          </span>
        </div>
        {rewardLine && <p className="text-sm text-accent">{t('bookings.rewardPrice', { percent: rewardLine.loyaltyPercent ?? '' })}</p>}
        {namedCheaper.map((s) => (
          <p key={s.serviceId} className="text-sm text-accent">
            {t('salon.servicePriceAtTime', { service: serviceName(s.name), price: rupees(s.pricePaise, s.priceIsFrom) })}
          </p>
        ))}
        {!walkIn && (b.status === 'CONFIRMED' || b.status === 'IN_SERVICE') && <p className="text-sm text-muted">{t('bookings.payAtSalon')}</p>}
      </Card>

      {b.status === 'COMPLETED' && <RateVisit booking={b} focus={toRate} />}
      {/* After a finished visit, once: come-back reminders and offer messages, switched right here */}
      {b.status === 'COMPLETED' && <VisitTip />}

      {justBooked && <NotificationsPrompt />}

      {b.status === 'CONFIRMED' && b.canMove && (
        <Card className="flex flex-col gap-2">
          <Switch
            label={t('bookings.earlierAlert')}
            hint={t('bookings.earlierAlertHint')}
            on={Boolean(b.earlierAlert)}
            busy={earlierSwitch.isPending}
            onChange={(on) => earlierSwitch.mutate({ id: b.id, on })}
          />
          {earlierSwitch.isError && <Banner tone="bad">{messageOf(earlierSwitch.error)}</Banner>}
        </Card>
      )}

      {/* While the salon's change waits for an answer, its card above has keep, move and cancel: not twice */}
      {!walkIn && !changed && (b.canMove || b.canChange) && (
        <div className="flex flex-col gap-2">
          {b.canMove ? (
            <Button variant="secondary" onClick={() => navigate(`/bookings/${b.id}/move`)}>
              {t('bookings.moveToAnother')}
            </Button>
          ) : (
            b.canChange && (
              <p className="text-center text-sm text-muted">
                {withinHour
                  ? t('bookings.noMoveWithinHour')
                  : t('bookings.salonNotTakingChanges')}
              </p>
            )
          )}
          {b.canChange && (
            <p className="text-center text-sm text-muted">
              {late
                ? t('bookings.cancelNowLate')
                : t('bookings.freeToCancel', { when: dateTimeIst(lateCancelFromOf(b)) })}
            </p>
          )}
          {b.canChange && (
            <Button variant="danger" onClick={() => setAsking(true)}>
              {t('bookings.cancelBooking')}
            </Button>
          )}
        </div>
      )}

      <p className="text-center text-sm text-muted">
        <Link to={`/salons/${b.salonId}`} className="underline">
          {t('bookings.bookAgain', { salon: b.salonName })}
        </Link>
      </p>

      <Sheet open={asking} title={t('bookings.cancelTitle')} onClose={() => setAsking(false)}>
        <div className="flex flex-col gap-4">
          {late ? (
            <Banner tone="warn">
              {t('bookings.lateCancelWarning', { time: timeIst(lateCancelFromOf(b)) })}
            </Banner>
          ) : (
            <p className="text-muted">{t('bookings.cancelInfo')}</p>
          )}
          {/* A reward this booking holds that has already ended (backend's rewardEnds in the past): cancelling doesn't
              give it back, said before they cancel (Deepak). Still valid, or not known (an older backend): nothing */}
          {rewardLine && b.rewardEnds && Date.parse(b.rewardEnds) <= Date.now() && (
            <Banner tone="warn">{t('bookings.cancelRewardEnded', { percent: rewardLine.loyaltyPercent ?? '' })}</Banner>
          )}
          {cancel.isError && <Banner tone="bad">{messageOf(cancel.error)}</Banner>}
          <Button
            variant="danger"
            busy={cancel.isPending}
            onClick={() =>
              cancel.mutate(b.id, {
                onSuccess: (r) => {
                  setAsking(false)
                  // The cancel button was far down the page: the answer is brought into sight
                  focusNote.current = true
                  setNote(r.countedAsLate ? t('bookings.cancelledLate') : t('bookings.cancelled'))
                },
              })
            }
          >
            {t('bookings.yesCancel')}
          </Button>
          <Button variant="secondary" onClick={() => setAsking(false)}>
            {t('bookings.keepIt')}
          </Button>
        </div>
      </Sheet>
      {/* The chat with this visit already picked (the salon never sees it) */}
      {b.status === 'COMPLETED' ? (
        // A walk-in visit this account was asked to rate is linked like a booking: the backend takes its id in the chat for
        // that account (api.md, chat messages), so support gets the visit card and the salon's phone
        <Link
          to={chatLink({ topic: 'SALON_PROBLEM', booking: b.id })}
          className="flex min-h-16 items-center gap-4 rounded-2xl border border-line bg-surface px-4 py-3 hover:bg-raised">
          <span className="text-link">
            <LineIcon name="chat" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col break-words">
            <span className="font-semibold">{t('chat.somethingWrong')}</span>
            <span className="text-sm text-muted">{t('chat.tellUsChat')}</span>
          </span>
          <span aria-hidden className="text-xl text-muted">
            ›
          </span>
        </Link>
      ) : (
        <Link to={chatLink({ topic: 'BOOKING', booking: b.id })} className="py-2 text-center text-sm text-link underline">
          {t('bookings.needHelp')}
        </Link>
      )}
      <CallUs about={walkIn ? t('bookings.helpAboutVisit', { salon: b.salonName }) : t('bookings.helpAbout', { no })} />
    </Page>
  )
}
