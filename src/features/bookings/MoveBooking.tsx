import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { movedThere, useBooking, useMoveBooking } from '../../api/bookings'
import { useSalon, useSalonBarbers, useSlots } from '../../api/salons'
import { ApiError, isApiError, messageOf } from '../../api/errors'
import { LOADER } from '../../components/movements'
import { Banner, Button, ErrorState, Loading, Page } from '../../components/ui'
import { TimeShapes } from '../../components/Shapes'
import { useT } from '../../i18n'
import { canStillAsk, personOf, samePerson } from '../../lib/askedFor'
import { dateOfIst, dateTimeIst, timeIst } from '../../lib/ist'
import { rupees } from '../../lib/money'
import { backWith, useOpensAtTopUnlessBack } from '../../lib/nav'
import { serviceName } from '../../lib/serviceName'
import { useTightScreen } from '../../lib/textSize'
import { isCut, LowestLine, WasNow } from '../salon/price'
import { slotPriceOf, type ChosenBarber, type SlotPrice } from '../../store/bookingDraft'
import { DateChips, Legend, SlotGrid } from '../salon/SlotGrid'
import { BarberPicker, canChoose, onlyWoman, type Chosen } from '../salon/BarberPicker'
import { PersonGone, type PersonChanged } from '../salon/PersonGone'
import { useBarberChoice } from '../salon/useBarberChoice'
import { NobodyDoes } from '../salon/NobodyDoes'
import { useDayLoads } from '../salon/useDayLoads'

export function MoveBooking() {
  const t = useT()
  useOpensAtTopUnlessBack()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const booking = useBooking(id)
  // The salon's booking window (day chips); read once the booking says which salon
  const salon = useSalon(booking.data?.salonId ?? '')
  const move = useMoveBooking()
  const tight = useTightScreen()
  const [date, setDate] = useState<string | null>(null)
  const [startAt, setStartAt] = useState<string | null>(null)
  // The picked time's price (a move is priced again for its new time: the salon's offer there, or none)
  const [pickedPrice, setPrice] = useState<SlotPrice | null>(null)
  const [taken, setTaken] = useState(false)
  // Someone else chosen after a time: a time he isn't free at is taken off, and nobody took it
  const switched = useRef(false)
  const selectedGone = useCallback(() => {
    setStartAt(null)
    if (!switched.current) setTaken(true)
  }, [])
  // The day buttons' colours, from the same free-times answer the times come from (hooks before any early return)
  const loaded = booking.data
  const serviceIds = loaded?.services.map((s) => s.serviceId) ?? []
  const shownDate = date ?? (loaded ? dateOfIst(loaded.startsAt) : '')
  // Who with: until they tap a card, the one they asked for ("Another time with Ravi" too), or the one they kept after
  // the salon changed him; a booking that asked for nobody: Anyone
  const asked = useSearchParams()[0].get('barber')
  // `byApp`: the one before can't be booked any more, so somebody else stands there without a tap
  // `tapped`: she chose this person herself, also when the salon has put the name right since (somebody else there is never kept)
  const [picked, setPick] = useState<{ barber: ChosenBarber | null; byApp?: boolean; tapped?: boolean } | null>(null)
  // A new person on the profile of the one they chose: nobody to start with, as when that one can't be booked any more
  const goneName = loaded?.requestedBarber && !canStillAsk(loaded) ? loaded.requestedBarber.name : null
  const pick = goneName !== null && picked && !picked.tapped && picked.barber?.id === loaded?.requestedBarber?.id ? null : picked
  const start = loaded?.requestedBarber && goneName === null
    ? loaded.barberChanged || asked === loaded.requestedBarber.id ? loaded.requestedBarber : (loaded.barber ?? loaded.requestedBarber)
    : null
  // "Another time with Ravi", on the booking, is a tap on his name too
  const byName = pick?.tapped === true || (asked !== null && start?.id === asked && !pick?.byApp && (!pick || pick.barber?.id === asked))
  const barber: ChosenBarber | null = pick ? pick.barber : start ? { id: start.id, name: start.name, ...personOf(start), ...(loaded?.barberChanged && loaded.choseWoman ? { woman: true } : {}) } : null
  const chooseBarber = useCallback((next: ChosenBarber | null) => setPick({ barber: next, tapped: next !== null }), [])
  const readAgain = booking.refetch
  const replaced = useCallback((next: ChosenBarber | null) => {
    // With its number it is the same person under a corrected name, and stays her own tap. An older server doesn't say which it is
    setPick((p) => ({ barber: next, byApp: next === null, tapped: next?.person !== undefined && p?.tapped === true }))
    // Another name on that profile: a correction, or somebody else. Only the booking says which
    if (next) void readAgain()
  }, [readAgain])
  // She chose a woman for this booking: women first here too, and never a man without a word. An older server doesn't say it: then
  // whether the one she asked for is told of as a woman (not to be read: as if she had, so that "Anyone" says who it may be)
  const known = useSalonBarbers(loaded?.salonId ?? '', loaded && loaded.choseWoman === undefined && loaded.requestedBarber ? serviceIds : [])
  const women = loaded?.choseWoman ?? known.data?.barbers.some((x) => x.woman && x.id === loaded?.requestedBarber?.id) ?? known.isError
  // "Anyone", tapped by herself: only then a man's times are asked for
  const anyone = (loaded?.choseWoman === true || (loaded?.choseWoman === false && loaded.barberChanged === true)) && pick !== null && pick.barber === null && !pick.byApp
  const { list, nobody, unread, out, gone, clearGone, notThere, timesPending } = useBarberChoice({
    salonId: loaded?.salonId ?? '',
    serviceIds,
    date: shownDate,
    moving: loaded?.id,
    chosen: barber,
    onChoose: replaced,
    women,
    anyone,
  })
  // Hers can't be booked any more: another woman, the first one free that day. None: she says herself who
  const fellAway = women && (pick ? pick.byApp === true && pick.barber === null : goneName !== null)
  // Never the new person on that profile, unless she says so
  const [refused, setRefused] = useState<PersonChanged | null>(null)
  const notHer = [refused?.id, gone?.changed?.id, goneName !== null ? loaded?.requestedBarber?.id : undefined]
  const herself = list.isPlaceholderData ? undefined : list.data?.barbers.filter((x) => x.woman && !out.includes(x.id) && (!fellAway || !notHer.includes(x.id)))
  const instead = fellAway ? (herself?.find((x) => x.freeThatDay) ?? herself?.[0] ?? null) : null
  useEffect(() => {
    if (!instead) return
    // A time kept from before that she isn't free at goes without "somebody took it"
    switched.current = true
    setPick({ barber: { id: instead.id, name: instead.name, woman: true, ...personOf(instead) }, byApp: true })
  }, [instead])
  // Somebody else is on that profile: found in the list, said by the booking itself, or the server's answer to Move
  const changedTo: PersonChanged | null = refused ?? gone?.changed ?? (goneName !== null && loaded?.barber && (!pick || pick.byApp) ? { name: goneName, now: loaded.barber.name, id: loaded.barber.id, askedWoman: women } : null)
  // Who can't be asked for any more, until they choose somebody themselves
  const left = (gone?.why === 'notWoman' ? null : gone?.name) ?? (!pick || pick.byApp ? goneName : null)
  // No woman left, or who works there can't be read: nobody is chosen until she says who. While it is read: no times
  const chooseAgain = !women && changedTo !== null && barber === null && !(pick && !pick.byApp)
  const undecided = !nobody && (chooseAgain || (fellAway && (herself !== undefined ? herself.length === 0 : unread)))
  const finding = fellAway && !undecided && !nobody
  const noOne = nobody && barber === null
  useEffect(() => {
    if (!timesPending) switched.current = false
  }, [timesPending, barber?.id])
  const [chosenNow, setChosenNow] = useState(false)
  // The free times as read now (the same read as the times below): a price changed meanwhile shows the new one
  const slots = useSlots(loaded?.salonId ?? '', serviceIds, shownDate, loaded?.id, barber?.id, anyone)
  const fresh = slots.data?.starts.find((s) => s.startAt === startAt)
  const price = fresh && slots.data ? slotPriceOf(slots.data, fresh) : pickedPrice
  // What the booking would cost there, with the reward it holds
  const newTotal = price && price.startAt === startAt ? (price.rewardTotalPaise ?? price.pricePaise) : undefined
  // Refused for the price: Move waits until the prices are read again
  const rereading = isApiError(move.error, 'PRICE_CHANGED') && slots.isFetching
  const dayLoads = useDayLoads(loaded?.salonId ?? '', serviceIds, shownDate, loaded?.id, barber?.id, anyone)

  // The answer of a move was lost, and the booking says now that it stands at that time: as if the answer had come
  const wanted = move.variables
  const movedAfterAll = isApiError(move.error, 'NO_ANSWER') && loaded !== undefined && wanted !== undefined && movedThere(loaded, wanted.startAt, wanted.staffId, wanted.person)
  useEffect(() => {
    if (movedAfterAll) backWith(navigate, `/bookings/${id}`, { movedTo: loaded!.startsAt })
  }, [movedAfterAll, navigate, id, loaded])

  if (booking.isPending) {
    return (
      <Page back={`/bookings/${id}`} title={t('bookings.moveTitle')}>
        <Loading />
      </Page>
    )
  }
  // A failed refresh keeps the booking on screen (a weak signal mustn't take the times away); only no booking at all
  // is an error page
  if (booking.isError && !booking.data) {
    return (
      <Page back={`/bookings/${id}`} title={t('bookings.moveTitle')}>
        <ErrorState
          message={messageOf(booking.error)}
          onRetry={booking.error instanceof ApiError && booking.error.status === 404 ? undefined : () => booking.refetch()}
          action={booking.error instanceof ApiError && booking.error.status === 404
            ? <Link to="/bookings" className="inline-flex min-h-12 items-center font-semibold text-link underline">{t('bookings.backToMyBookings')}</Link>
            : undefined}
        />
      </Page>
    )
  }
  const b = booking.data
  // Nobody answered "I can't find the salon": once, it may still move to a later time
  const onlyLater = !b.canMove && b.cantFind?.canMoveLater === true
  if (!b.canMove && !onlyLater) return <Navigate to={`/bookings/${id}`} replace />
  const day = date ?? dateOfIst(b.startsAt)
  // The booking's own time isn't a move with the barber it has (or with Anyone, who would be him again); with another
  // barber it is
  const withHim = barber === null || !b.barber || samePerson(barber, b.barber)

  const otherWoman = (women && barber && herself?.some((x) => x.id === barber.id) && herself.find((x) => x.id !== barber.id && x.freeThatDay)) || null
  // Nothing is asked for on a day with no time to choose
  const anyTime = (slots.data?.starts ?? []).some((s) => !withHim || s.startAt !== b.startsAt)

  function choose(next: Chosen | null) {
    if ((next?.id ?? null) === (barber?.id ?? null) && !pick?.byApp && !fellAway && !undecided) {
      // Whoever stands there already, tapped: from now on her own choice, and nothing else changes
      if (barber) setPick({ barber, tapped: true })
      return
    }
    switched.current = true
    setTaken(false)
    setChosenNow(true)
    move.reset()
    clearGone()
    setRefused(null)
    chooseBarber(next)
  }

  return (
    <Page
      back={`/bookings/${id}`}
      title={t(onlyLater ? 'lost.moveLater' : 'bookings.moveTitle')}
      help={{ about: t('bookings.helpAbout', { no: b.bookingNo ?? '' }), screen: `bookings/${(b.bookingNo ?? '').toLowerCase()}` }}
      footer={
        undecided || finding || noOne || (!startAt && !anyTime) ? undefined : !startAt || timesPending ? (
          // As in Pick a time: a sentence while times wait to be chosen, never a grey button, and nothing where there are none
          <p className="py-0.5 text-center text-sm font-semibold text-ink">{t('book.chooseTime')}</p>
        ) : (
        <Button
          className="w-full"
          progress={LOADER} busy={move.isPending || rereading}
          onClick={() =>
            !rereading &&
            move.mutate(
              { id, salonId: b.salonId, startAt, staffId: barber?.id ?? null, ...personOf(barber), anyone, byName, expectedPricePaise: newTotal },
              {
                // The booking page says it worked ("Moved to Tue 2 Dec, 5:30 PM"), at the top, in focus
                onSuccess: (moved) => backWith(navigate, `/bookings/${id}`, { movedTo: moved.startsAt, unchanged: moved.unchanged === true }),
                onError: (e) => {
                  if (barber && isApiError(e, 'PERSON_CHANGED')) {
                    // The time stays: it goes by itself when whoever is chosen next isn't free then
                    notThere(barber)
                    setRefused({ name: barber.name, now: String(e.details.name ?? ''), id: barber.id, askedWoman: women || barber.woman === true })
                    setPick({ barber: null, byApp: true })
                    void booking.refetch()
                  }
                  if (isApiError(e, 'SLOT_TAKEN') || isApiError(e, 'BARBER_NOT_AVAILABLE')) setStartAt(null)
                },
              },
            )
          }
        >
          {t('bookings.moveTo', { time: timeIst(startAt) })}
        </Button>
        )
      }
    >
      <p className="text-muted">
        {t('bookings.nowBefore')}
        <span className="text-ink">{dateTimeIst(b.startsAt)}</span>
        {t('bookings.nowAfter', { salon: b.salonName })}
      </p>
      {/* Said before the move: late once is late, also when the new time is days away (the server's lateCancelFrom) */}
      {onlyLater && (
        <Banner tone="info">
          {t('lost.moveOnce')}
          {!b.cantFind?.wontCount && ` ${t('lost.moveOnceLate')}`}
        </Banner>
      )}
      {startAt && !undecided && !finding && !noOne && price && newTotal !== undefined && newTotal !== b.totalPricePaise && (
        <div role="status" className="flex flex-col gap-1">
          <p>
            {t('bookings.priceAt', { time: timeIst(startAt) })}
            <strong>
              {price.lowestTotalPaise !== undefined ? (
                <WasNow was={rupees(price.lowestTotalPaise, b.priceIsFrom)} now={rupees(newTotal, b.priceIsFrom)} />
              ) : (
                rupees(newTotal, b.priceIsFrom)
              )}
            </strong>{' '}
            <span className="text-muted">{t('bookings.priceNow', { price: rupees(b.totalPricePaise, b.priceIsFrom) })}</span>{' '}
            {price.lowestTotalPaise !== undefined && <span className="text-accent">{t('bookings.offerCovers')}</span>}
            {/* Said only when this booking was really cheaper with an offer that the new time is outside */}
            {price.listPricePaise === null && !price.lines && b.services.some((s) => s.offerPrice?.lower) && t('bookings.offerNotCovers')}
          </p>
          {/* The new price stands beside what she pays today: each offer service with its 30-day lowest, crossed out
              only when really cheaper */}
          {price.lines?.filter((line) => line.lowestPricePaise !== null).map((line) => (
            <p key={line.serviceId} className="flex flex-wrap justify-between gap-x-3 text-sm">
              <span>{serviceName(b.services.find((s) => s.serviceId === line.serviceId)?.name ?? '')}</span>
              <span className="ml-auto text-right">
                {isCut(line) ? (
                  <WasNow was={rupees(line.lowestPricePaise, line.lowestPriceIsFrom)} now={rupees(line.offerPricePaise, line.priceIsFrom)} />
                ) : (
                  rupees(line.offerPricePaise, line.priceIsFrom)
                )}
                <LowestLine price={line} beside />
              </span>
            </p>
          ))}
        </div>
      )}
      {taken && !startAt && !move.isError && <Banner tone="warn">{t('bookings.timeNotFree')}</Banner>}
      {move.isError && !isApiError(move.error, 'PERSON_CHANGED') && (
        <Banner tone="bad">
          {isApiError(move.error, 'SLOT_TAKEN')
            ? (barber ? t('barber.taken', { name: barber.name }) : t('bookings.slotTaken'))
            : isApiError(move.error, 'PRICE_CHANGED') && typeof move.error.details.pricePaise === 'number'
              ? t('bookings.priceChanged', { price: rupees(move.error.details.pricePaise, b.priceIsFrom) })
              : messageOf(move.error)}
        </Banner>
      )}
      {gone?.why === 'notWoman' && <Banner tone="info">{t('barber.notToldWoman', { name: gone.name })}</Banner>}
      {changedTo && (barber === null || !pick || pick.byApp) && (
        <PersonGone gone={changedTo} told={list.data && !list.isFetching && !list.isError ? list.data.barbers.some((x) => x.id === changedTo.id && x.woman) : undefined} instead={barber?.name} />
      )}
      {left && !changedTo && !fellAway && <Banner tone="info">{barber ? t('barber.onlyOther', { name: left, now: barber.name }) : t('barber.gone', { name: left })}</Banner>}
      {left && women && undecided && list.data && !list.isError && !list.data.barbers.some((x) => x.woman) && <Banner tone="info">{t('barber.noWoman', { service: b.services.map((s) => serviceName(s.name)).join(', ') })}</Banner>}
      {!noOne && <BarberPicker list={list} serviceIds={serviceIds} chosen={barber} onChoose={choose} women={women || changedTo?.askedWoman === true} undecided={undecided} />}
      {canChoose(list.data) && (
        <p aria-live="polite" className="sr-only">
          {chosenNow && !timesPending ? `${barber ? t('barber.with', { name: barber.name }) : t('barber.any')}. ${t('barber.timesChanged')}` : ''}
        </p>
      )}
      <DateChips
        days={dayLoads}
        legend={!tight}
        maxDaysAhead={salon.data?.maxDaysAhead}
        value={day}
        onChange={(d) => {
          setDate(d)
          setStartAt(null)
          setTaken(false)
        }}
      />
      {noOne ? (
        <NobodyDoes salonId={b.salonId} services={serviceIds.length} moving={b.id} />
      ) : undecided ? (
        <p className="rounded-xl border border-dashed border-edge/60 px-4 py-6 text-center leading-snug text-muted">{t('barber.chooseWho')}</p>
      ) : finding ? (
        <TimeShapes />
      ) : (
      <SlotGrid
        salonId={b.salonId}
        offers={salon.data?.offers}
        priceIsFrom={b.priceIsFrom}
        serviceIds={serviceIds}
        barber={barber ? { ...barber, photoUrl: list.data?.barbers.find((x) => x.id === barber.id)?.photoUrl ?? (b.barber?.id === barber.id ? b.barber.photoUrl : null) } : null}
        anyone={anyone}
        onAnyone={onlyWoman(list.data) ? undefined : () => choose(null)}
        anyoneNote={women ? t('barber.anyMayBe') : undefined}
        otherWoman={otherWoman && { name: otherWoman.name, onChoose: () => choose(otherWoman) }}
        date={day}
        selected={startAt}
        onPick={(at, _terms, p) => {
          switched.current = false
          setTaken(false)
          setStartAt(at)
          setPrice(p)
        }}
        exclude={withHim ? b.startsAt : undefined}
        moving={b.id}
        // A move keeps the booking's own length, whatever the salon's services take now
        minutes={Math.round((Date.parse(b.endsAt) - Date.parse(b.startsAt)) / 60_000)}
        onSelectedGone={selectedGone}
        maxDaysAhead={salon.data?.maxDaysAhead}
        closedDates={salon.data?.closedDates}
        onDate={(d) => {
          setDate(d)
          setStartAt(null)
          setTaken(false)
        }}
      />
      )}
      {tight && <Legend days={dayLoads} />}
    </Page>
  )
}
