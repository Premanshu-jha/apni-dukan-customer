import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { useBook } from '../../api/bookings'
import { isApiError, messageOf, salonReadMessage } from '../../api/errors'
import { useSalon, useSalonBarbers, useSalonServices, useSlots } from '../../api/salons'
import { LOADER } from '../../components/movements'
import { Banner, Button, Card, ErrorState, Page, Switch } from '../../components/ui'
import { dateTimeIst, isAtLeastMinutesAway, timeIst, todayIst } from '../../lib/ist'
import { duration, rupees } from '../../lib/money'
import { backWith, useOpensAtTop } from '../../lib/nav'
import { slotPriceOf, useDraft } from '../../store/bookingDraft'
import { isCut, LowestLine, WasNow } from './price'
import { useSession } from '../../store/session'
import { authApi } from '../../api/auth'
import { rememberAfterEmail, rememberReturn } from '../auth/flow'
import { ServiceCircle, ServicePrice, ServiceText } from '../../components/ServiceRow'
import { BarberPhoto, BestAtLine, WomanLine } from './BarberPicker'
import { lateCancelSoon, termsFor } from '../bookings/lateCancel'
import { ConfirmButtonShape, ConfirmShapes } from '../../components/Shapes'
import { useT } from '../../i18n'
import { serviceName } from '../../lib/serviceName'
import { BOOKING_RULES } from '../guide/rules'
import { chatLink } from '../help/helpLink'
import { LineIcon } from '../../components/LineIcon'
import { phoneText, TEXT_LINK } from '../../components/look'
import { goodOn } from '../../lib/loyaltyDay'
import { kmBetween, kmText, wholeDate } from '../../lib/salonCard'
import { useLocation as useLocationStore } from '../../store/location'
import { personOf, samePerson } from '../../lib/askedFor'
import { useSalonSearch } from '../../store/salonSearch'
import { forgetCard } from './place'
import { useNow } from '../../lib/useNow'

/** From this far the distance stands out before they book. */
const FAR_KM = 5

/** A booking can't be moved within this many minutes of its start (the backend's LATE_CANCEL). */
const LATE_CANCEL_MIN = 60

/** Answers from the backend that end this attempt: the next Book is a new booking, so it needs a new key. */
const FINAL = new Set([
  'SLOT_TAKEN',
  'BARBER_NOT_AVAILABLE',
  'OUTSIDE_WINDOW',
  'TOO_MANY_BOOKINGS',
  'BOOKING_BLOCKED',
  'SALON_NOT_BOOKABLE',
  'NO_BARBER_FOR_SERVICES',
  'VALIDATION_FAILED',
  'TOO_MANY_CHANGES',
  'OVERLAPS_YOUR_BOOKING',
])

/** Booking errors with their own next step on screen (any other gets "Write to us" with what happened filled in). */
const HANDLED = new Set([
  'BOOKING_BLOCKED',
  'TOO_MANY_BOOKINGS',
  'IDEMPOTENCY_KEY_REUSED',
  'OVERLAPS_YOUR_BOOKING',
  'NO_BARBER_FOR_SERVICES',
  'SALON_NOT_BOOKABLE',
  'OUTSIDE_WINDOW',
  'VALIDATION_FAILED',
  'SALON_NOT_FOUND',
  'NETWORK',
  'SERVICE_BUSY',
  'INTERNAL_ERROR',
  'TOO_MANY_CHANGES',
  'PRICE_CHANGED',
])

/** Worth just trying again (the same key: an earlier try whose answer was lost comes back as that booking). */
const RETRY = new Set(['NETWORK', 'SERVICE_BUSY', 'INTERNAL_ERROR'])

export function ConfirmBooking() {
  const t = useT()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const salon = useSalon(id)
  const services = useSalonServices(id)
  const { draft, pickSlot, pickBarber, newAttempt, clear, setEarlierAlert } = useDraft()
  const book = useBook()
  const qc = useQueryClient()
  const setUser = useSession((s) => s.setUser)
  const [error, setError] = useState<{ code: string; message: string; until?: string | null } | null>(null)
  // The total Book was refused at (409 PRICE_CHANGED): Book waits until the prices are read again, then the price shown
  // is the one the next Book is checked against
  const [priceChanged, setPriceChanged] = useState(false)
  // Set when leaving this screen, so changing the draft on the way out doesn't bounce it back to the salon.
  const [leaving, setLeaving] = useState(false)
  // The late-cancel warning depends on the clock: look again every 15 seconds while the screen is open
  const now = useNow()
  // The free times of the services actually sent, read again here (from the cache when fresh): the price at the
  // picked time as it is now, so an offer ended or published meanwhile, or a service gone, shows its real price
  const liveIds = (services.data ?? []).filter((s) => draft?.serviceIds.includes(s.id)).map((s) => s.id)
  const slots = useSlots(id, draft?.date && draft.startAt ? liveIds : [], draft?.date ?? '', undefined, draft?.barber?.id)
  // The face they chose (the list Pick a time just read); without it, his first letter
  useOpensAtTop()
  const women = useSalonSearch((s) => s.filters.women)
  const barbers = useSalonBarbers(id, draft?.barber ? draft.serviceIds : [], women ? draft?.date : null)
  // Once on opening, even if the times were read a moment ago: the price shown is the one asked for now
  const refetchSlots = slots.refetch
  const slotsOn = liveIds.length > 0 && Boolean(draft?.date)
  useEffect(() => {
    if (slotsOn) void refetchSlots()
  }, [slotsOn, refetchSlots])

  // Chosen as a woman: read once more before booking, as that profile may be another person since. Then nobody is booked in her name:
  // Pick a time says it, and she chooses
  const chosenWoman = draft?.salonId === id && draft.barber?.woman === true ? draft.barber.id : null
  const refetchBarbers = barbers.refetch
  useEffect(() => {
    if (chosenWoman) void refetchBarbers()
  }, [chosenWoman, refetchBarbers])
  const reading = chosenWoman !== null && barbers.isFetching
  const listed = barbers.data?.barbers.find((b) => b.id === draft?.barber?.id)
  const notWoman = draft?.salonId === id && listed !== undefined && (!samePerson(listed, draft.barber) || (chosenWoman !== null && !listed.woman))
  useEffect(() => {
    if (!notWoman || leaving) return
    setLeaving(true)
    // The time stays: Pick a time takes it off by itself when whoever is chosen next isn't free then
    backWith(navigate, `/salons/${id}/book`, {})
  }, [notWoman, leaving, navigate, id])

  const chosenPlace = useLocationStore((s) => s.chosen)
  const here = useLocationStore((s) => s.place)

  if (leaving) return null

  if (!draft || draft.salonId !== id || !draft.startAt || draft.serviceIds.length === 0) {
    return <Navigate to={`/salons/${id}`} replace />
  }
  if (salon.isPending || services.isPending) {
    return (
      <Page back={`/salons/${id}/book`} title={t('book.confirmTitle')} shapes={<ConfirmShapes />} footer={
        <>
          <ConfirmButtonShape />
          {/* The room of the rules under it, so that the button stands where it will */}
          <p aria-hidden className="invisible mt-2 text-xs">{t('salon.bookRules', BOOKING_RULES)}</p>
        </>
      }>
        {null}
      </Page>
    )
  }
  // Only when there is nothing to show: a failed refresh (a 429 on coming back to the app) keeps the page
  if ((salon.isError && !salon.data) || (services.isError && !services.data)) {
    return (
      <Page back={`/salons/${id}/book`} title={t('book.confirmTitle')}>
        <ErrorState
          message={salonReadMessage(salon.error ?? services.error)}
          onRetry={() => {
            void salon.refetch()
            void services.refetch()
          }}
        />
      </Page>
    )
  }

  const from = chosenPlace ?? here
  const km = from && salon.data ? kmBetween(from, { lat: salon.data.latitude, lng: salon.data.longitude }) : null
  const barber = draft.barber ? barbers.data?.barbers.find((b) => b.id === draft.barber!.id) : undefined
  const chosen = (services.data ?? []).filter((s) => draft.serviceIds.includes(s.id))
  // A service the salon removed since it was picked: what is sent must be exactly what is shown
  const sendIds = chosen.map((s) => s.id)
  const minutes = chosen.reduce((sum, s) => sum + s.durationMinutes, 0)
  const listPaise = chosen.reduce((sum, s) => sum + s.pricePaise, 0)
  // The time's price from the free times as read now (or, until they are, as picked, if for the same services): with
  // the salon's offer there, less than the services' own prices. The backend prices the booking again when it is
  // made; an offer ended in the last seconds shows on the booking's page
  const fresh = slots.data?.starts.find((s) => s.startAt === draft.startAt)
  // With the customer's loyalty reward: the backend's total for this time with it (the app works nothing out)
  const freshPrice = fresh && slots.data ? slotPriceOf(slots.data, fresh) : null
  const picked = draft.price && draft.price.startAt === draft.startAt && liveIds.length === draft.serviceIds.length ? draft.price : null
  // Read again and the time isn't there any more (taken, or now too soon): no price is claimed for it
  const timeGone = Boolean(slots.data) && !slots.isError && !fresh
  const slotPrice = slots.data ? freshPrice : picked
  // An offer prices this time (its total is the time's price, not the services' usual ones)
  const offer = slotPrice !== null && (slotPrice.listPricePaise !== null || Boolean(slotPrice.lines))
  // The reward lowers this time's price: the time's price struck, and the total the booking will charge beside it
  const rewardPercent = slotPrice?.rewardPercent ?? null
  const rewardTotal = rewardPercent !== null ? (slotPrice?.rewardTotalPaise ?? null) : null
  const reward = rewardTotal !== null
  // Earned, but it lowers nothing at this time: it stays for a later booking (said, so it isn't thought lost)
  // Loyalty has ended at the salon: it stays only until its last day
  const rewardDay = slotPrice?.rewardLastDay
  const rewardKept = rewardPercent !== null && !reward && goodOn(rewardDay, todayIst(new Date(now)))
  const paise = reward ? rewardTotal : offer ? slotPrice.pricePaise : listPaise
  // Crossed out: only the backend's 30-day total, never the list price; with a reward and no offer at this time, the
  // time's price (with an offer that price is the offer's own, which nobody was asked to pay)
  const struck = slotPrice?.lowestTotalPaise ?? (reward && !offer ? slotPrice!.pricePaise : null)
  const isFrom = chosen.some((s) => s.priceIsFrom)
  // Which services the reward prices here (an older backend doesn't say: the reward is then only in the total)
  const rewardLines = reward ? slotPrice?.rewardLines : undefined
  const split = !reward || rewardLines !== undefined
  // The offer's lines among the services chosen
  const offerLines = offer && split ? (slotPrice.lines ?? []).filter((l) => chosen.some((s) => s.id === l.serviceId)) : []
  const cut = offerLines.filter(isCut)
  // An older backend says an offer applies but not what each service costs: no line prices, so none looks cut
  const pricesUnknown = offer && !reward && offerLines.length === 0
  const terms = termsFor(draft.startAt, draft.terms)
  // Within the hour the general rules (move it, free until 1 hour before) aren't true for this booking: only its own are said
  const soon = lateCancelSoon(terms.lateCancelFrom, terms.freeCancelMinutes)
  // A booking within the hour can't be moved, so no earlier time could be offered (the backend leaves it off too)
  const canAlert = isAtLeastMinutesAway(draft.startAt, LATE_CANCEL_MIN)
  const earlierAlert = canAlert && Boolean(draft.earlierAlert)

  // Prices read again after PRICE_CHANGED: until they arrive, what is on screen is the old price
  const rereading = reading || (priceChanged && (slots.isFetching || services.isFetching))

  function submit() {
    if (!draft?.startAt || rereading) return
    setError(null)
    setPriceChanged(false)
    book.mutate(
      // The total shown is the one checked: if the price changed meanwhile nothing is booked (409 PRICE_CHANGED)
      { salonId: id, serviceIds: sendIds, startAt: draft.startAt, idempotencyKey: draft.idempotencyKey, earlierAlert, expectedPricePaise: paise, expectedPriceIsFrom: isFrom, staffId: draft.barber?.id ?? null, ...personOf(draft.barber) },
      {
        onSuccess: (booking) => {
          setLeaving(true)
          forgetCard()
          // Home starts afresh: a search or a filter still on would hide the booking, its code and "I can't find the salon"
          useSalonSearch.getState().reset()
          navigate(`/bookings/${booking.id}?new=1`, { replace: true })
          clear()
        },
        onError: (e) => {
          if (isApiError(e, 'SLOT_TAKEN')) {
            setLeaving(true)
            pickSlot(null)
            newAttempt()
            // The barber stays chosen; that screen says his time went, with both ways on
            backWith(navigate, `/salons/${id}/book`, { slotTaken: true, ...(draft.barber ? { barberId: draft.barber.id, anyoneFree: e.details.anyBarberFree === true } : {}) })
            return
          }
          if (draft.barber && isApiError(e, 'PERSON_CHANGED')) {
            // Another person has that profile since: nothing is booked, and they choose again
            setLeaving(true)
            const was = draft.barber
            // The time stays, as above
            pickBarber(null, false, { name: was.name, askedWoman: was.woman === true })
            newAttempt()
            backWith(navigate, `/salons/${id}/book`, { personChanged: { name: was.name, now: String(e.details.name ?? ''), id: was.id, ...personOf(was), askedWoman: was.woman === true } })
            return
          }
          if (draft.barber && isApiError(e, 'BARBER_NOT_AVAILABLE')) {
            // He left, or no longer does these: nothing is booked with someone else unasked. Anyone is chosen and said
            setLeaving(true)
            const name = draft.barber.name
            pickBarber(null, false, { name, askedWoman: draft.barber.woman === true })
            pickSlot(null)
            newAttempt()
            backWith(navigate, `/salons/${id}/book`, { barberGone: name })
            return
          }
          if (isApiError(e, 'PROFILE_INCOMPLETE')) {
            // The saved profile was out of date: refresh it, finish the missing step, then come back here
            const missing = (e.details.missing as string[] | undefined) ?? []
            if (missing.includes('email')) rememberAfterEmail(`/salons/${id}/confirm`, useSession.getState().user?.id)
            else rememberReturn(`/salons/${id}/confirm`)
            void authApi.me().then(setUser).catch(() => {})
            setLeaving(true)
            navigate(missing.includes('email') ? '/verify-email' : '/welcome/name')
            return
          }
          if (isApiError(e, 'PRICE_CHANGED')) {
            // Never booked at a price they didn't see: the prices are read again (useBook), the new total shows, and
            // they tap Book now again. Nothing was booked, so the same attempt (key) goes on
            const now = typeof e.details.pricePaise === 'number' ? e.details.pricePaise : null
            // The amount may be the same and only "from" new: said as the price is now (an older server doesn't say)
            const nowFrom = typeof e.details.priceIsFrom === 'boolean' ? e.details.priceIsFrom : isFrom
            setPriceChanged(true)
            setError({
              code: e.code,
              message: now === null ? messageOf(e) : t('salon.priceChanged', { price: rupees(now, nowFrom) }),
            })
            return
          }
          if (isApiError(e, 'IDEMPOTENCY_KEY_REUSED')) {
            // An earlier try with this key (one whose answer never arrived) may have booked already.
            newAttempt()
            void qc.invalidateQueries({ queryKey: ['bookings'] })
            setError({
              code: e.code,
              message: t('salon.earlierTryMayHaveBooked'),
            })
            return
          }
          if (isApiError(e) && FINAL.has(e.code)) newAttempt()
          const until = isApiError(e, 'BOOKING_BLOCKED') && typeof e.details.until === 'string' ? e.details.until : null
          setError({
            code: isApiError(e) ? e.code : 'UNKNOWN',
            message: until
              ? t('salon.blockedUntil', { message: messageOf(e), time: dateTimeIst(until) })
              : isApiError(e, 'NETWORK')
                ? // Offline nothing left the phone. Its answer lost: it may be booked, and the same key can't book it twice
                  t(e.nothingSent ? 'book.offline' : 'book.noAnswer')
                : messageOf(e),
            until,
          })
        },
      },
    )
  }

  return (
    <Page
      back={`/salons/${id}/book`}
      title={t('book.confirmTitle')}
      help={salon.data ? { about: t('guide.aboutConfirm', { salon: salon.data.name }) } : undefined}
      footer={
        <>
          {/* Said right above Book now, where the thumb is (below the fold it went unseen), with what to do next */}
          {error && (
            <div role="alert" className="mb-2">
        <Banner tone="bad" live={false}>
          {/* The way on is the link beside it: said once */}
          {error.message}
          {/* Paused for missed bookings: one marked missed by mistake is put right by our support team */}
          {error.code === 'BOOKING_BLOCKED' && (
            <>
              {' '}
              <Link
                className="underline"
                to={chatLink({
                  topic: 'BOOKING',
                  text: error.until ? t('salon.blockedHelpText', { time: dateTimeIst(error.until) }) : t('salon.blockedHelpTextNoTime'),
                  from: 'confirm',
                })}
              >
                {t('salon.blockedWriteToUs')}
              </Link>
            </>
          )}
          {(error.code === 'TOO_MANY_BOOKINGS' || error.code === 'IDEMPOTENCY_KEY_REUSED' || error.code === 'OVERLAPS_YOUR_BOOKING') && (
            <>
              {' '}
              <button type="button" className="underline" onClick={() => navigate('/bookings')}>
                {t('salon.seeMyBookings')}
              </button>
            </>
          )}
          {(error.code === 'NO_BARBER_FOR_SERVICES' || error.code === 'SALON_NOT_BOOKABLE' || error.code === 'VALIDATION_FAILED') && (
            <>
              {' '}
              <button type="button" className="underline" onClick={() => navigate(`/salons/${id}`)}>
                {t('salon.backToSalon')}
              </button>
            </>
          )}
          {error.code === 'SALON_NOT_FOUND' && (
            <>
              {' '}
              <button type="button" className="underline" onClick={() => navigate('/')}>
                {t('salon.findAnotherSalon')}
              </button>
            </>
          )}
          {RETRY.has(error.code) && (
            <>
              {' '}
              <button type="button" className="-my-3 inline-flex min-h-12 items-center font-semibold underline underline-offset-4" onClick={submit}>
                {t('common.retry')}
              </button>
            </>
          )}
          {error.code === 'OUTSIDE_WINDOW' && (
            <>
              {' '}
              <button type="button" className="underline" onClick={() => navigate(`/salons/${id}/book`)}>
                {t('salon.pickAnotherTime')}
              </button>
            </>
          )}
          {!HANDLED.has(error.code) && (
            <>
              {' '}
              <Link
                className="underline"
                to={chatLink({
                  text: `${salon.data ? t('guide.aboutConfirm', { salon: salon.data.name }) : t('salon.confirmTitle')}\n${t('salon.bookFailedText', { reason: error.message })}`,
                  from: 'confirm',
                })}
              >
                {t('salon.writeToUsAbout')}
              </Link>
            </>
          )}
        </Banner>
              {/* Still failing, or today's limit: a person to tell */}
              {(RETRY.has(error.code) || error.code === 'TOO_MANY_CHANGES') && (
                <div className="flex justify-center">
                  <Link to={chatLink({ text: `${salon.data ? t('guide.aboutConfirm', { salon: salon.data.name }) : ''}\n`, from: 'confirm' })} className={`${TEXT_LINK} gap-2 text-sm`}>
                    <LineIcon name="chat" size={18} />
                    {t('page.tellUsChat')}
                  </Link>
                </div>
              )}
            </div>
          )}
          {/* While the prices are read again after PRICE_CHANGED: busy (aria-disabled, still focusable, so the focus
              and a screen reader stay on it), never disabled */}
          <Button className="w-full" progress={LOADER} busy={book.isPending || rereading} disabled={sendIds.length === 0} onClick={submit}>
            {t('salon.bookNow')}
          </Button>
          {/* The rules, for everyone: someone who came from a salon's link never saw Home's How booking works */}
          <p className="mt-2 text-xs text-muted">{t(soon ? 'salon.bookRulesSoon' : 'salon.bookRules', BOOKING_RULES)}</p>
        </>
      }
    >
      {timeGone && (
        <Banner tone="warn">
          {t('salon.timeGone')}{' '}
          <button type="button" className="underline" onClick={() => navigate(`/salons/${id}/book`)}>
            {t('salon.pickAnotherTime')}
          </button>
        </Banner>
      )}
      <Card className="flex flex-col gap-3">
        {salon.data && (
          <div className="flex flex-col gap-1">
            <p className="text-lg leading-snug font-semibold break-words">{salon.data.name}</p>
            <p className="text-sm break-words text-muted">{[salon.data.addressLine, salon.data.area, `${salon.data.city} ${salon.data.pincode}`].filter(Boolean).join(', ')}</p>
            {(salon.data.publicPhone || (km !== null && km < FAR_KM)) && (
              <p className="text-sm text-muted">
                {salon.data.publicPhone && <span className="whitespace-nowrap select-all">{phoneText(salon.data.publicPhone)}</span>}
                {km !== null && km < FAR_KM && (
                  <span className="whitespace-nowrap">
                    {salon.data.publicPhone && ' · '}
                    {t('salon.kmAway', { km: kmText(km) })}
                  </span>
                )}
              </p>
            )}
          </div>
        )}
        {km !== null && km >= FAR_KM && (
          <p className="flex items-center gap-2.5 rounded-xl border border-warn/45 px-3 py-2.5 font-semibold text-warn">
            <LineIcon name="warn" />
            {t('way.farAway', { km: Math.round(km) })}
          </p>
        )}
        <p className="font-display text-xl font-bold">{dateTimeIst(draft.startAt)}</p>
        {draft.barber && (
          <div className="flex items-center gap-4 border-t border-line pt-3">
            <BarberPhoto name={draft.barber.name} url={barber?.photoUrl} className="h-[72px] w-[72px] shrink-0 rounded-2xl" />
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-lg leading-snug font-semibold break-words">{t('barber.with', { name: draft.barber.name })}</p>
              {barber?.woman && <WomanLine large />}
              {barber && <BestAtLine bestAt={barber.bestAt} />}
            </div>
          </div>
        )}
        {/* They looked for women staff: who "Anyone" may be is said once more before they book */}
        {!draft.barber && women && (
          <div className="border-t border-line pt-3">
            <p className="text-lg leading-snug font-semibold">{t('barber.any')}</p>
            <p className="text-sm text-muted">{t('barber.anyMayBe')}</p>
          </div>
        )}
        <ul className="flex flex-col gap-2 border-t border-line pt-3">
          {chosen.map((s) => {
            const line = offerLines.find((l) => l.serviceId === s.id)
            const byReward = rewardLines?.find((l) => l.serviceId === s.id)
            return (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-3">
                {/* As wide as its picture and the name's longest word: a price that doesn't fit beside them goes under them */}
                <span className="flex max-w-full flex-1 items-center gap-3">
                  <ServiceCircle service={s} />
                  <ServiceText name={serviceName(s.name)}>{duration(s.durationMinutes)}</ServiceText>
                </span>
                {!pricesUnknown && (
                  <span className="ml-auto">
                    {byReward ? (
                      <WasNow was={rupees(byReward.listPricePaise, s.priceIsFrom)} now={rupees(byReward.pricePaise, s.priceIsFrom)} />
                    ) : isCut(line) ? (
                      <WasNow was={rupees(line.lowestPricePaise, line.lowestPriceIsFrom)} now={rupees(line.offerPricePaise, line.priceIsFrom)} />
                    ) : (
                      <ServicePrice>{line ? rupees(line.offerPricePaise, line.priceIsFrom) : rupees(s.pricePaise, s.priceIsFrom)}</ServicePrice>
                    )}
                  </span>
                )}
                {isCut(line) && (
                  <span className="block basis-full">
                    <LowestLine price={line} />
                  </span>
                )}
              </li>
            )
          })}
        </ul>
        {!split && <p className="text-xs text-muted">{t('salon.rewardPricesNote')}</p>}
        <div className="flex justify-between gap-3 border-t border-line pt-3 font-bold">
          <span>{t('salon.totalAbout', { duration: duration(minutes) })}</span>
          <span className="text-right">
            {struck !== null ? (
              <WasNow was={rupees(struck, isFrom)} now={rupees(paise, isFrom)} wasClass="font-normal text-muted" />
            ) : (
              rupees(paise, isFrom)
            )}
          </span>
        </div>
        {reward && <p className="text-sm text-accent">{t('salon.rewardLine', { percent: rewardPercent ?? '' })}</p>}
        {offerLines.length > 0 &&
          (cut.length === offerLines.length && !rewardLines?.length ? (
            <p className="text-sm text-accent">{t('salon.offerPriceAtTime')}</p>
          ) : cut.length === 0 ? (
            <p className="text-sm text-muted">{t('salon.priceAtThisTime')}</p>
          ) : cut.length > 2 ? null : (
            // Only one or two are named: more would repeat the prices above
            cut.map((l) => (
              <p key={l.serviceId} className="text-sm text-accent">
                {t('salon.servicePriceAtTime', {
                  service: serviceName(chosen.find((s) => s.id === l.serviceId)!.name),
                  price: rupees(l.offerPricePaise, l.priceIsFrom),
                })}
              </p>
            ))
          ))}
        {rewardKept && <p className="text-sm text-muted">{rewardDay ? t('salon.rewardKeptUntil', { percent: rewardPercent ?? '', day: wholeDate(rewardDay) }) : t('salon.rewardKept', { percent: rewardPercent ?? '' })}</p>}
      </Card>
      {soon &&
        (Date.parse(terms.lateCancelFrom) <= now ? (
          <Banner tone="warn">
            {t('salon.lateCancelWithinHour', { minutes: terms.freeCancelMinutes })}
          </Banner>
        ) : (
          <Banner tone="warn">
            {t('salon.lateCancelJustOverHour', {
              moveUntil: timeIst(terms.lateCancelFrom),
              freeUntil: timeIst(new Date(Math.max(Date.parse(terms.lateCancelFrom), now + terms.freeCancelMinutes * 60_000)).toISOString()),
            })}
          </Banner>
        ))}
      {canAlert && (
        <Card>
          <Switch
            label={t('salon.earlierAlertLabel')}
            hint={t('salon.earlierAlertHint')}
            on={earlierAlert}
            onChange={setEarlierAlert}
          />
        </Card>
      )}
      {draft.barber && <p className="text-sm text-muted">{t('barber.ifAway', { name: draft.barber.name })}</p>}
      <p className="text-sm text-muted">
        {t(soon && Date.parse(terms.lateCancelFrom) <= now ? 'salon.payAtSalonSoon' : 'salon.payAtSalon')}
      </p>
      {/* The policy's one line on the booking screen (privacy why2, auth agreePoint2): what the salon gets */}
      <p className="text-sm text-muted">{t('salon.salonSeesYou')}</p>
    </Page>
  )
}
