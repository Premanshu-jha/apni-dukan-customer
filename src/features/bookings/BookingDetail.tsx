import { useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { useBooking, useCancelBooking, useEarlierAlert } from '../../api/bookings'
import { ApiError, isApiError, messageOf } from '../../api/errors'
import { useSalon } from '../../api/salons'
import type { Booking } from '../../api/types'
import { Note, TEXT_LINK } from '../../components/look'
import { DrawnTick } from '../../components/motion/ButtonFace'
import { HoldButton } from '../../components/motion/HoldButton'
import { useStill } from '../../components/motion/move'
import { atFullSize } from '../../components/motion/stepBack'
import { HOLD, LOADER, STEP_BACK } from '../../components/movements'
import { BookingShapes } from '../../components/Shapes'
import { Banner, Button, buttonLook, Card, ErrorState, Page, SaysLoading, Sheet, Switch } from '../../components/ui'
import { useT } from '../../i18n'
import { wholeDate } from '../../lib/salonCard'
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
import { EarlierTime } from './EarlierTime'
import { onServerClock, serverNow } from '../../lib/serverClock'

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

/** Let go sooner than this, it was a tap and not a hold that she thought better of. */
const SHORT_TAP_MS = 300

/** Failed cancels that a booking's page has shown: not said again when she comes back to it. */
const told = new WeakSet<Error>()

/** Handed over by Move: the time the booking has now, and whether the move changed nothing. */
interface Moved {
  movedTo?: string
  unchanged?: boolean
}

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
  // Whose time it is (a message from before doesn't say)
  const earlierWith = params.get('with')
  const earlierPerson = Number(params.get('person')) || undefined
  // Opened from "How was your visit?"
  const toRate = params.get('rate') === '1'
  const booking = useBooking(id)
  // The salon no longer keeps it: past the time it is held until, not started
  const heldOver = booking.data?.status === 'CONFIRMED' && now > Date.parse(booking.data.heldUntil)
  // Its number and what is near its door, when the answer of a booking just made doesn't have them yet
  const ahead = booking.data?.status === 'CONFIRMED' || booking.data?.status === 'IN_SERVICE'
  const salon = useSalon(ahead ? booking.data!.salonId : '')
  const cancel = useCancelBooking(id)
  const earlierSwitch = useEarlierAlert()
  const lost = useLost(booking.data, now)
  const [asking, setAsking] = useState(false)
  // Back from Move booking: say it worked, at the top, in focus
  const here = useLocation()
  // Behind a booking just made are the steps that made it, and they stay behind it: kept with this history entry, so that the arrow
  // still says so after Directions and back
  const [afterBooking] = useState(() => justBooked || (here.state as { afterBooking?: boolean } | null)?.afterBooking === true)
  const [came] = useState(() => takeHanded<Moved>(`/bookings/${id}`) ?? (here.state as Moved | null))
  const movedTo = came?.movedTo
  // The server's answer to a move that changed nothing is never "Moved"
  const afterMove = (startsAt: string, unchanged?: boolean) => t(unchanged ? 'bookings.unchanged' : 'bookings.movedTo', { when: dateTimeIst(startsAt) })
  const [note, setNote] = useState<string | null>(() => (movedTo ? afterMove(movedTo, came?.unchanged) : null))
  // Said once: the history entry forgets it (Back to here, or a reload, doesn't say it again)
  useEffect(() => {
    if (!movedTo && !justBooked) return
    const rest = new URLSearchParams(here.search)
    rest.delete('new')
    void navigate({ pathname: here.pathname, search: rest.toString() }, { replace: true, state: afterBooking ? { afterBooking } : null })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the screen opens
  }, [])
  // After a move from the offer card, focus goes to the result (the card it was in is gone)
  const offerRef = useRef<HTMLDivElement>(null)
  const noteRef = useRef<HTMLDivElement>(null)
  const focusNote = useRef(movedTo !== undefined)
  // The answer of a cancel was lost, and the booking says now that it is cancelled: the question goes, and it is said
  const cancelledAfterAll = isApiError(cancel.error, 'NO_ANSWER') && booking.data?.status === 'CANCELLED_BY_CUSTOMER'
  const afterAllLate = cancelledAfterAll && countedLate(booking.data!, cancel.late)
  const { forget: forgetCancel, answer: cancelled } = cancel
  useEffect(() => {
    if (!cancelledAfterAll) return
    forgetCancel()
    setAsking(false)
    focusNote.current = true
    setNote(t(afterAllLate ? 'bookings.cancelledLate' : 'bookings.cancelled'))
  }, [cancelledAfterAll, afterAllLate, forgetCancel, t])
  // Sent from here: its panel says it. Else she had left this page meanwhile, and it is said now
  const sentHere = useRef(false)
  useEffect(() => {
    if (!cancelled) return
    forgetCancel()
    if (!sentHere.current) {
      focusNote.current = true
      setNote(t(cancelled.countedAsLate ? 'bookings.cancelledLate' : 'bookings.cancelled'))
    }
    sentHere.current = false
  }, [cancelled, forgetCancel, t])
  useEffect(() => {
    if (note && focusNote.current && noteRef.current) {
      focusNote.current = false
      const said = noteRef.current
      // After a cancel its panel is just closing
      atFullSize(() => {
        said.focus()
        said.scrollIntoView?.({ block: 'center' })
      })
    }
  })

  // Asked afresh: what a try before said is over. One still on its way isn't: a second question could send it twice
  const askCancel = () => {
    if (cancel.onItsWay()) return
    forgetCancel()
    setAsking(true)
  }
  // A failure read in the panel is over with it. One that comes after the panel was left is said by the page
  const closeCancel = () => {
    forgetCancel()
    setAsking(false)
  }
  const [toldBefore] = useState(() => (cancel.error && told.has(cancel.error) ? cancel.error : null))
  const hasBooking = booking.data !== undefined
  useEffect(() => {
    if (cancel.error && hasBooking) told.add(cancel.error)
  }, [cancel.error, hasBooking])
  const failedRef = useRef<HTMLDivElement>(null)
  // Over once the booking is (the page says how it ended)
  const cancelFailed = cancel.error && cancel.error !== toldBefore && !asking && ahead && (
    <div ref={failedRef} tabIndex={-1} role="alert" className="outline-none">
      <Banner tone="bad" live={false}>{messageOf(cancel.error)}</Banner>
    </div>
  )
  // Wherever she has scrolled to meanwhile, as for "Cancelled.": unseen, she would take the booking for cancelled. Again when it has to
  // stand in another place
  const broughtTo = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const said = failedRef.current
    if (said === broughtTo.current) return
    broughtTo.current = said
    if (!said) return
    atFullSize(() => {
      said.focus()
      said.scrollIntoView?.({ block: 'center' })
    })
  })

  if (booking.isPending) {
    return (
      <Page back="/bookings" title={t('bookings.bookingTitle')} tight shapes={<BookingShapes />}>
        {null}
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
  // Her own ways to change it stand low on the page, and not always
  const ways = !walkIn && !changed && (b.canMove || b.canChange)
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
    <>
    {cancelFailed}
    <BarberChanged
      booking={b}
      now={b.barber!}
      asked={b.requestedBarber!}
      withinHour={withinHour}
      cancelling={cancel.isPending && !asking}
      onCancel={askCancel}
      onKept={(name) => {
        focusNote.current = true
        setNote(t('barber.kept', { name }))
      }}
    />
    </>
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
          {t('list.offline', { time: timeIst(new Date(onServerClock(booking.dataUpdatedAt)).toISOString()) })}
        </Note>
      ) : booking.isError && <Banner tone="warn">{t('bookings.refreshOneFailed')}</Banner>}
      {/* At the door, and once the time is over, other things matter */}
      {justBooked && b.status === 'CONFIRMED' && !heldOver && (!atTheDoor || now - Date.parse(b.createdAt) < BOOKED_FOR_MS) && <Booked when={dateTimeIst(b.startsAt)} />}
      {note && (
        <div ref={noteRef} tabIndex={-1} role="status" className="outline-none">
          <Banner tone="info" live={false}>{note}</Banner>
        </div>
      )}
      {!changed && !ways && cancelFailed}

      {offer && (
        <EarlierTime
          key={`${earlier} ${earlierWith} ${earlierPerson}`}
          ref={offerRef}
          booking={b}
          earlier={earlier}
          withId={earlierWith}
          person={earlierPerson}
          changed={changed}
          onMoved={(moved) => {
            setNote(afterMove(moved.startsAt, moved.unchanged))
            setParams({}, { replace: true, state: here.state })
            focusNote.current = true
          }}
          onFailed={() => offerRef.current?.focus()}
        />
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

      {justBooked && ahead && <NotificationsPrompt />}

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
      {ways && (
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
          {cancelFailed}
          {b.canChange && (
            // Its panel can be left while the cancel is on its way: this says so until the answer. Not while the panel says it
            <Button variant="danger" stays progress={LOADER} busy={cancel.isPending && !asking} onClick={askCancel}>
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

      <Sheet stepBack={STEP_BACK} open={asking} title={t('bookings.cancelTitle')} onClose={closeCancel}>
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
              give it back, said before they cancel (Deepak). Not known (an older backend): nothing */}
          {rewardLine && b.rewardEnds && Date.parse(b.rewardEnds) <= serverNow() && (
            <Banner tone="warn">{t('bookings.cancelRewardEnded', { percent: rewardLine.loyaltyPercent ?? '' })}</Banner>
          )}
          {/* Loyalty has ended at the salon and the reward hasn't: it comes back, until its last day */}
          {rewardLine && b.rewardLastDay && b.rewardEnds && Date.parse(b.rewardEnds) > serverNow() && (
            <p className="text-muted">{t('bookings.cancelRewardUntil', { percent: rewardLine.loyaltyPercent ?? '', day: wholeDate(b.rewardLastDay) })}</p>
          )}
          {cancel.isError && <Banner tone="bad">{messageOf(cancel.error)}</Banner>}
          <CancelButtons
            // What was read: when it changes during a hold, the hold stops
            words={[b.status, late, movedLate(b), lateCancelFromOf(b), b.cantFind?.wontCount, b.salonSaysYes, changed, b.rewardEnds, b.rewardLastDay, b.startsAt].join()}
            busy={cancel.isPending}
            onKeep={closeCancel}
            onCancel={(done, over) => {
              sentHere.current = true
              cancel.mutate({ id, late }, {
                onSuccess: (r) => {
                  done()
                  setAsking(false)
                  // The cancel button was far down the page: the answer is brought into sight
                  focusNote.current = true
                  setNote(r.countedAsLate ? t('bookings.cancelledLate') : t('bookings.cancelled'))
                },
                onSettled: over,
              })
            }}
          />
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

/**
 * The ways out of the question. "Yes, cancel it" comes first, one tap, as it always was; holding is an extra way for those who like it.
 * That one and its line aren't there with "Remove animations", nor when the text is so large that the panel would have to scroll for
 * them. A short tap on it lights the other one up, and nothing moves. Let go later, she has most likely changed her mind: nothing points
 * her at cancelling.
 * @param onCancel sends it; calls `done` once the server said yes, before the panel goes, and `over` when it can be tried again
 */
function CancelButtons({ words, busy, onCancel, onKeep }: { words: string; busy: boolean; onCancel: (done: () => void, over: () => void) => void; onKeep: () => void }) {
  const t = useT()
  const still = useStill()
  const [by, setBy] = useState<'hold' | 'tap'>('tap')
  const [done, setDone] = useState(false)
  const [lit, setLit] = useState(false)
  const downAt = useRef(0)
  const how = useId()
  const box = useRef<HTMLDivElement>(null)
  // From the tap itself, not from when it is drawn as busy: a second tap can come before that
  const sending = useRef(false)
  const fits = useFits(box, sending)
  const send = (way: 'hold' | 'tap') => {
    if (sending.current || busy || done) return
    sending.current = true
    setBy(way)
    // The tick is on the button before the panel leaves with it; nothing waits for it
    onCancel(
      () => flushSync(() => setDone(true)),
      () => {
        sending.current = false
      },
    )
  }
  useEffect(() => {
    if (!lit) return
    const timer = setTimeout(() => setLit(false), 700)
    return () => clearTimeout(timer)
  }, [lit])
  // Only the one that isn't used gets pale: the loader and the tick are to be seen on the other
  const pale = (way: 'hold' | 'tap') => (by === way ? 'disabled:opacity-100!' : 'disabled:opacity-50!')
  return (
    <div ref={box} className="flex flex-col gap-4">
      <Button
        variant="danger"
        progress={{ ...LOADER, done: done && by === 'tap' }}
        busy={busy && by === 'tap'}
        disabled={busy && by === 'hold'}
        onClick={() => send('tap')}
        // The outline has its colour before it is seen, or it would come in the words' red
        className={`outline-brand! ${pale('tap')} ${lit ? 'outline-3 outline-offset-2' : ''}`}
      >
        {t('bookings.yesCancel')}
      </Button>
      {!still && fits && (
        <div className="flex flex-col gap-2">
          <HoldButton
            {...HOLD}
            // Not in the panel's first half second, as every tap in it (ui.tsx FirstHalfSecond)
            ready={(el) => {
              // Asked as the finger comes down
              downAt.current = performance.now()
              return el.closest('[data-opening]') === null
            }}
            words={words}
            busy={busy && by === 'hold'}
            done={done && by === 'hold'}
            off={busy && by === 'tap'}
            saying={<SaysLoading />}
            about={how}
            onHeld={() => send('hold')}
            onKey={() => send('hold')}
            onShort={() => performance.now() - downAt.current < SHORT_TAP_MS && setLit(true)}
            className={buttonLook('danger', `w-full border-bad/60! bg-transparent! ${pale('hold')}`)}
          >
            {t('bookings.holdCancel')}
          </HoldButton>
          <p id={how} className="text-center text-sm [overflow-wrap:anywhere] text-balance text-muted">
            {/* The button's name stays on one line where it fits */}
            {t('bookings.holdHint', { yes: t('bookings.yesCancel').replaceAll(' ', '\u00a0') })}
          </p>
        </div>
      )}
      {/* It is on its way: closing now wouldn't keep the booking */}
      <Button variant="secondary" disabled={busy || done} onClick={onKeep}>
        {t('bookings.keepIt')}
      </Button>
    </div>
  )
}

/**
 * Whether the panel shows all of it without scrolling. Asked when it opens and when the window changes (a turned phone, another text
 * size), never because of an error that has come in it: nothing may go from under a finger that tries again.
 */
function useFits(box: RefObject<HTMLElement | null>, sending: RefObject<boolean>): boolean {
  const [look, setLook] = useState({ turn: 0, fits: true })
  useLayoutEffect(() => {
    const panel = box.current?.closest('[role="dialog"]')
    // Before it is drawn
    if (panel && panel.scrollHeight > panel.clientHeight) setLook((l) => ({ ...l, fits: false }))
  }, [look.turn, box])
  useEffect(() => {
    const again = () => {
      if (!sending.current) setLook((l) => ({ turn: l.turn + 1, fits: true }))
    }
    window.addEventListener('resize', again)
    return () => window.removeEventListener('resize', again)
  }, [sending])
  return look.fits
}

/** "You're booked!" once, with the day and the time, and read out. */
function Booked({ when }: { when: string }) {
  const t = useT()
  return (
    <div role="status" className="flex flex-col items-center gap-1 pt-2 pb-1 text-center">
      <span aria-hidden className="m-pop mb-1 flex h-12 w-12 items-center justify-center rounded-full bg-good text-brand-ink">
        <DrawnTick size={30} ms={240} wait={110} />
      </span>
      <p className="font-display text-[1.375rem] leading-snug font-bold">{t('booking.bookedTitle')}</p>
      <p className="text-muted">{t('booking.seeYou', { when })}</p>
    </div>
  )
}
