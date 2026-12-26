import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { useBooking, useCancelBooking, useEarlierAlert, useMoveBooking } from '../../api/bookings'
import { ApiError, isApiError, messageOf } from '../../api/errors'
import { useSalon } from '../../api/salons'
import type { Booking } from '../../api/types'
import { Note, TEXT_LINK } from '../../components/look'
import { Banner, Button, Card, ErrorState, Loading, Page, Sheet, Switch } from '../../components/ui'
import { useT } from '../../i18n'
import { dateOfIst, dateTimeIst, minutesUntil, timeIst, todayIst } from '../../lib/ist'
import { useNow } from '../../lib/useNow'
import { useOnline } from '../../lib/useOnline'
import { duration, rupees } from '../../lib/money'
import { takeHanded } from '../../lib/nav'
import { NotificationsPrompt } from '../profile/Notifications'
import { WayThere } from './Directions'
import { LostCard } from './LostCard'
import { lostLeads, useLost } from './lost'
import { SmallTicket, Ticket } from './Ticket'
import { BarberChanged } from './BarberChanged'
import { RateVisit } from '../ratings/RateVisit'
import { cancelIsLate, countedLate, lateCancelFromOf, movedLate } from './lateCancel'
import { cameLate, earlierOffer, isEarlier } from './status'
import { serviceName } from '../../lib/serviceName'
import { ServiceCircle, ServicePrice, ServiceText } from '../../components/ServiceRow'
import { VisitTip } from '../guide/HomeGuide'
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
/** From this long before the start the ticket is one row high: at the door only the time and the code matter. */
const AT_THE_DOOR_MIN = 30
/** A visit booked for so soon that its last half hour has begun: "You're booked!" is said all the same, for this long. */
const BOOKED_FOR_MS = 2 * 60_000

export function BookingDetail() {
  const t = useT()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  // "You're booked!" is said once: a reload, or Back to here, doesn't say it again
  const [justBooked] = useState(() => params.get('new') === '1')
  const online = useOnline()
  // What is shown follows the clock while the page is open (the last half hour, the kept time over)
  const now = useNow()
  const earlier = earlierOffer(params.get('earlier'))
  // Opened from "How was your visit?"
  const toRate = params.get('rate') === '1'
  const booking = useBooking(id)
  // The salon no longer keeps it: past the time it is held until, not started
  const heldOver = booking.data?.status === 'CONFIRMED' && now > Date.parse(booking.data.heldUntil)
  // Its number and what is near its door, when the answer of a booking just made doesn't have them yet
  const ahead = booking.data?.status === 'CONFIRMED' || booking.data?.status === 'IN_SERVICE'
  const salon = useSalon(ahead ? booking.data!.salonId : '')
  const cancel = useCancelBooking()
  const earlierSwitch = useEarlierAlert()
  const move = useMoveBooking()
  const lost = useLost(booking.data, now)
  const [asking, setAsking] = useState(false)
  // Back from Move booking: say it worked, at the top, in focus
  const here = useLocation()
  // Behind a booking just made are the steps that made it, and they stay behind it: kept with this history entry, so that the arrow
  // still says so after Directions and back
  const [afterBooking] = useState(() => justBooked || (here.state as { afterBooking?: boolean } | null)?.afterBooking === true)
  const [movedTo] = useState(() => (takeHanded<{ movedTo?: string }>(`/bookings/${id}`) ?? (here.state as { movedTo?: string } | null))?.movedTo)
  const [note, setNote] = useState<string | null>(() => (movedTo ? t('bookings.movedTo', { when: dateTimeIst(movedTo) }) : null))
  // Said once: the history entry forgets it (Back to here, or a reload, doesn't say it again)
  useEffect(() => {
    if (!movedTo && !justBooked) return
    const rest = new URLSearchParams(here.search)
    rest.delete('new')
    void navigate({ pathname: here.pathname, search: rest.toString() }, { replace: true, state: afterBooking ? { afterBooking } : null })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the screen opens
  }, [])
  // Another offer opened on this same screen (from the bell): the last offer's answer no longer applies
  const resetMove = move.reset
  useEffect(() => resetMove(), [earlier, resetMove])
  // After a move from the offer card, focus goes to the result (the card it was in is gone)
  const offerRef = useRef<HTMLDivElement>(null)
  const noteRef = useRef<HTMLDivElement>(null)
  const focusNote = useRef(movedTo !== undefined)
  // The answer of a cancel was lost, and the booking says now that it is cancelled: the question goes, and it is said
  const cancelledAfterAll = isApiError(cancel.error, 'NO_ANSWER') && booking.data?.status === 'CANCELLED_BY_CUSTOMER'
  const [wasLate, setWasLate] = useState(false)
  const afterAllLate = cancelledAfterAll && countedLate(booking.data!, wasLate)
  const resetCancel = cancel.reset
  useEffect(() => {
    if (!cancelledAfterAll) return
    resetCancel()
    setAsking(false)
    focusNote.current = true
    setNote(t(afterAllLate ? 'bookings.cancelledLate' : 'bookings.cancelled'))
  }, [cancelledAfterAll, afterAllLate, resetCancel, t])
  useEffect(() => {
    if (note && focusNote.current && noteRef.current) {
      focusNote.current = false
      noteRef.current.focus()
      noteRef.current.scrollIntoView?.({ block: 'center' })
    }
  })

  // Asked afresh: what a try before said is over
  const askCancel = () => {
    cancel.reset()
    setAsking(true)
  }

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
          action={gone ? <Link to="/bookings" className="inline-flex min-h-12 items-center font-semibold text-link underline">{t('bookings.backToMyBookings')}</Link> : undefined}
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
  // Who they chose (or kept), to know him at the salon; a booking with Anyone doesn't name who the salon picks
  const who = ahead && !changed && b.requestedBarber && b.barber ? b.barber : null
  const atTheDoor = b.status === 'CONFIRMED' && !heldOver && minutesUntil(b.startsAt, new Date(now)) <= AT_THE_DOOR_MIN
  const offer = earlier !== null && b.status === 'CONFIRMED' && isEarlier(earlier, b.startsAt)
  // The way there is the one orange button, unless something else is the next thing to do
  const lostHere = gone ? null : lost.view
  const lostOver = lostHere === 'overWontCount' || lostHere === 'overCounts'
  const landmark = b.landmark ?? salon.data?.landmark
  const phone = b.publicPhone ?? salon.data?.publicPhone
  const quietWay = lostLeads(lostHere) || b.status === 'IN_SERVICE' || heldOver || changed || offer
  const bookAnother = (
    <Link to={`/salons/${b.salonId}`} className="inline-flex min-h-12 items-center justify-center rounded-xl bg-action px-5 font-semibold text-action-ink active:bg-action-deep">
      {t('bookings.bookAnotherTime')}
    </Link>
  )

  // The salon's change waits for an answer: first on the page, and at the door right under the block for somebody who is lost
  const whoNow = changed && (
    <BarberChanged
      booking={b}
      now={b.barber!}
      asked={b.requestedBarber!}
      withinHour={withinHour}
      onCancel={askCancel}
      onKept={(name) => {
        focusNote.current = true
        setNote(t('barber.kept', { name }))
      }}
    />
  )

  return (
    <Page
      back="/bookings"
      backFixed={afterBooking}
      tight
      title={walkIn ? t('bookings.visitTitle') : t('bookings.bookingNo', { no })}
      shortTitle={walkIn ? undefined : no}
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
      ) : !online ? (
        <Note icon="wifi" tone="warn">
          {t('list.offline', { time: timeIst(new Date(booking.dataUpdatedAt).toISOString()) })}
        </Note>
      ) : booking.isError && <Banner tone="warn">{t('bookings.refreshOneFailed')}</Banner>}
      {/* At the door, and once the time is over, other things matter */}
      {justBooked && b.status === 'CONFIRMED' && !heldOver && (!atTheDoor || now - Date.parse(b.createdAt) < BOOKED_FOR_MS) && <Booked when={dateTimeIst(b.startsAt)} />}
      {note && (
        <div ref={noteRef} tabIndex={-1} role="status" className="outline-none">
          <Banner tone="info">{note}</Banner>
        </div>
      )}

      {offer && (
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
                          setParams({}, { replace: true, state: here.state })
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

      {changed && !atTheDoor && whoNow}

      {atTheDoor ? (
        <SmallTicket booking={b} who={who} />
      ) : (
        <Ticket
          booking={heldOver ? { ...b, startCode: null } : b}
          who={who}
          // "Missed" isn't said of a visit that doesn't count as one
          pill={lostHere !== 'overWontCount'}
          foot={
            heldOver || lostOver
              ? t('bookings.heldOver', { time: timeIst(b.heldUntil) })
              : b.status === 'IN_SERVICE'
                ? t('bookings.statusInService')
                : b.startCode
                  ? t('bookings.arriveBy', { time: timeIst(b.heldUntil).replace(' ', '\u00a0') })
                  : undefined
          }
        />
      )}
      {/* Always here, in every state: an answer comes where the button was */}
      {lostHere && <LostCard booking={b} lost={lost} now={now} landmark={landmark} phone={phone} />}
      {atTheDoor && whoNow}
      {b.status === 'CONFIRMED' && b.startCode && !heldOver && dateOfIst(b.startsAt) === todayIst(new Date(now)) && (
        b.canMove && !withinHour ? (
          <Link to={`/bookings/${b.id}/move`} className={`${TEXT_LINK} -my-1.5 self-center text-center text-sm`}>
            {t('bookings.runningLate')}
          </Link>
        ) : atTheDoor && !lostHere ? (
          // The small ticket has no room for it: what being late means here (the block above says it too)
          <p className="text-center text-sm text-muted">{t('bookings.runningLateSoon', { time: timeIst(b.heldUntil) })}</p>
        ) : null
      )}
      {heldOver && !gone && !lostOver && bookAnother}
      {ahead && <WayThere name={b.salonName} address={b.salonAddress} to={`/bookings/${b.id}/way`} landmark={landmark} phone={phone} quiet={quietWay} />}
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

      {!lostOver && (b.status === 'NO_SHOW' || (!walkIn && (b.status === 'CANCELLED_BY_CUSTOMER' || (b.status === 'CANCELLED_BY_SALON' && !missedTakenBack(b))))) && bookAnother}
      {/* Marked missed, or cancelled by the salon: "this is wrong" right here, with what happened already written */}
      {b.status === 'NO_SHOW' && !lostOver && (
        <p className="text-center text-sm text-muted">
          {t('bookings.missedByMistake')}{' '}
          <Link to={chatLink({ topic: 'BOOKING', booking: b.id, text: t('bookings.missedText', { no, when: dateTimeIst(b.startsAt), salon: b.salonName }) })} className={TEXT_LINK}>
            {t('page.tellUsChat')}
          </Link>
        </p>
      )}
      {/* (Not the salon taking back a missed mark: that is good news, nothing to do) */}
      {b.status === 'CANCELLED_BY_SALON' && !missedTakenBack(b) && (
        <Link to={chatLink({ topic: 'SALON_PROBLEM', booking: b.id, text: t('bookings.salonCancelledText', { no, salon: b.salonName }) })} className={`${TEXT_LINK} self-center text-center text-sm`}>
          {t('bookings.tellUsWhatHappened')}
        </Link>
      )}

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
            b.canChange && !b.cantFind?.canMoveLater && (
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
            <Button variant="danger" onClick={askCancel}>
              {t('bookings.cancelBooking')}
            </Button>
          )}
        </div>
      )}

      {(ahead || b.status === 'COMPLETED' || missedTakenBack(b)) && (
        <p className="text-center text-sm text-muted">
          <Link to={`/salons/${b.salonId}`} className="inline-flex min-h-12 items-center underline">
            {t('bookings.bookAgain', { salon: b.salonName })}
          </Link>
        </p>
      )}

      <Sheet open={asking} title={t('bookings.cancelTitle')} onClose={() => setAsking(false)}>
        <div className="flex flex-col gap-4">
          {late ? (
            <Banner tone="warn">
              {movedLate(b) ? t('lost.cancelAfterMove') : t('bookings.lateCancelWarning', { time: timeIst(lateCancelFromOf(b)) })}
            </Banner>
          ) : b.cantFind?.wontCount && !b.salonSaysYes && !changed && Date.parse(lateCancelFromOf(b)) === Date.parse(b.startsAt) ? (
            <Banner tone="good">{t('lost.cancelFree')}</Banner>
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
            onClick={() => {
              setWasLate(late)
              cancel.mutate(b.id, {
                onSuccess: (r) => {
                  setAsking(false)
                  // The cancel button was far down the page: the answer is brought into sight
                  focusNote.current = true
                  setNote(r.countedAsLate ? t('bookings.cancelledLate') : t('bookings.cancelled'))
                },
              })
            }}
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
      ) : b.status !== 'NO_SHOW' && (
        <Link to={chatLink({ topic: 'BOOKING', booking: b.id })} className={`${TEXT_LINK} -mt-3 gap-2 self-center`}>
          <LineIcon name="chat" size={20} />
          {t('page.tellUsChat')}
        </Link>
      )}
    </Page>
  )
}

/** "You're booked!" once, with the day and the time, and read out. */
function Booked({ when }: { when: string }) {
  const t = useT()
  return (
    <div role="status" className="flex flex-col items-center gap-1 pt-2 pb-1 text-center">
      <span aria-hidden className="mb-1 flex h-12 w-12 items-center justify-center rounded-full bg-good text-brand-ink">
        <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
      </span>
      <p className="font-display text-[1.375rem] leading-snug font-bold">{t('booking.bookedTitle')}</p>
      <p className="text-muted">{t('booking.seeYou', { when })}</p>
    </div>
  )
}
