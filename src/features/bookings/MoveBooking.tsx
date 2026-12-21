import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { useBooking, useMoveBooking } from '../../api/bookings'
import { useSalon } from '../../api/salons'
import { ApiError, isApiError, messageOf } from '../../api/errors'
import { Banner, Button, ErrorState, Loading, Page } from '../../components/ui'
import { useT } from '../../i18n'
import { dateOfIst, dateTimeIst, timeIst } from '../../lib/ist'
import { rupees } from '../../lib/money'
import type { ChosenBarber, SlotPrice } from '../../store/bookingDraft'
import { DateChips, SlotGrid } from '../salon/SlotGrid'
import { BarberPicker, canChoose, type Chosen } from '../salon/BarberPicker'
import { BusyLegend } from '../salon/busy'
import { useBarberChoice } from '../salon/useBarberChoice'
import { useDayLoads } from '../salon/useDayLoads'

export function MoveBooking() {
  const t = useT()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const booking = useBooking(id)
  // The salon's booking window (day chips); read once the booking says which salon
  const salon = useSalon(booking.data?.salonId ?? '')
  const move = useMoveBooking()
  const [date, setDate] = useState<string | null>(null)
  const [startAt, setStartAt] = useState<string | null>(null)
  // The picked time's price (a move is priced again for its new time: the salon's offer there, or none)
  const [price, setPrice] = useState<SlotPrice | null>(null)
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
  const [pick, setPick] = useState<{ barber: ChosenBarber | null } | null>(null)
  const start = loaded?.requestedBarber
    ? loaded.barberChanged || asked === loaded.requestedBarber.id ? loaded.requestedBarber : (loaded.barber ?? loaded.requestedBarber)
    : null
  const barber: ChosenBarber | null = pick ? pick.barber : start ? { id: start.id, name: start.name } : null
  const chooseBarber = useCallback((next: ChosenBarber | null) => setPick({ barber: next }), [])
  const { list, gone, clearGone, timesPending } = useBarberChoice({
    salonId: loaded?.salonId ?? '',
    serviceIds,
    date: shownDate,
    moving: loaded?.id,
    chosen: barber,
    onChoose: chooseBarber,
  })
  useEffect(() => {
    if (!timesPending) switched.current = false
  }, [timesPending, barber?.id])
  const [chosenNow, setChosenNow] = useState(false)
  const dayLoads = useDayLoads(loaded?.salonId ?? '', serviceIds, shownDate, loaded?.id, barber?.id)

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
            ? <Link to="/bookings" className="font-semibold text-link underline">{t('bookings.backToMyBookings')}</Link>
            : undefined}
        />
      </Page>
    )
  }
  const b = booking.data
  if (!b.canMove) return <Navigate to={`/bookings/${id}`} replace />
  const day = date ?? dateOfIst(b.startsAt)
  // The booking's own time isn't a move with the barber it has (or with Anyone, who would be him again); with another
  // barber it is
  const withHim = barber === null || !b.barber || barber.id === b.barber.id

  function choose(next: Chosen | null) {
    if ((next?.id ?? null) === (barber?.id ?? null)) return
    switched.current = true
    setTaken(false)
    setChosenNow(true)
    move.reset()
    clearGone()
    chooseBarber(next)
  }

  const withBarbers = canChoose(list.data)

  return (
    <Page
      back={`/bookings/${id}`}
      title={t('bookings.moveTitle')}
      help={{ about: t('bookings.helpAbout', { no: b.bookingNo ?? '' }), screen: `bookings/${(b.bookingNo ?? '').toLowerCase()}` }}
      footer={
        <Button
          className="w-full"
          disabled={!startAt || timesPending}
          busy={move.isPending}
          onClick={() =>
            startAt &&
            move.mutate(
              { id, salonId: b.salonId, startAt, staffId: barber?.id ?? null },
              {
                // The booking page says it worked ("Moved to Tue 2 Dec, 5:30 PM"), at the top, in focus
                onSuccess: (moved) => navigate(`/bookings/${id}`, { replace: true, state: { movedTo: moved.startsAt } }),
                onError: (e) => {
                  if (isApiError(e, 'SLOT_TAKEN') || isApiError(e, 'BARBER_NOT_AVAILABLE')) setStartAt(null)
                },
              },
            )
          }
        >
          {startAt ? t('bookings.moveTo', { time: timeIst(startAt) }) : t('bookings.pickNewTime')}
        </Button>
      }
    >
      <p className="text-muted">
        {t('bookings.nowBefore')}
        <span className="text-ink">{dateTimeIst(b.startsAt)}</span>
        {t('bookings.nowAfter', { salon: b.salonName })}
      </p>
      {startAt && price && price.startAt === startAt && price.pricePaise !== b.totalPricePaise && (
        <p role="status">
          {t('bookings.priceAt', { time: timeIst(startAt) })}
          <strong>{rupees(price.pricePaise, b.priceIsFrom)}</strong>{' '}
          <span className="text-muted">{t('bookings.priceNow', { price: rupees(b.totalPricePaise, b.priceIsFrom) })}</span>{' '}
          {price.listPricePaise !== null ? (
            <span className="text-accent">{t('bookings.offerCovers')}</span>
          ) : (
            t('bookings.offerNotCovers')
          )}
        </p>
      )}
      {taken && !startAt && !move.isError && <Banner tone="warn">{t('bookings.timeNotFree')}</Banner>}
      {move.isError && (
        <Banner tone="bad">
          {isApiError(move.error, 'SLOT_TAKEN') ? (barber ? t('barber.taken', { name: barber.name }) : t('bookings.slotTaken')) : messageOf(move.error)}
        </Banner>
      )}
      {gone && <Banner tone="info">{t('barber.gone', { name: gone.name })}</Banner>}
      <BarberPicker list={list} serviceIds={serviceIds} chosen={barber} onChoose={choose} />
      {canChoose(list.data) && (
        <p aria-live="polite" className="sr-only">
          {chosenNow && !timesPending ? `${barber ? t('barber.with', { name: barber.name }) : t('barber.any')}. ${t('barber.timesChanged')}` : ''}
        </p>
      )}
      <DateChips
        legend={!withBarbers}
        days={dayLoads}
        maxDaysAhead={salon.data?.maxDaysAhead}
        value={day}
        onChange={(d) => {
          setDate(d)
          setStartAt(null)
          setTaken(false)
        }}
      />
      <SlotGrid
        salonId={b.salonId}
        serviceIds={serviceIds}
        barber={barber ? { ...barber, photoUrl: list.data?.barbers.find((x) => x.id === barber.id)?.photoUrl ?? (b.barber?.id === barber.id ? b.barber.photoUrl : null) } : null}
        onAnyone={() => choose(null)}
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
      {withBarbers && dayLoads?.some((d) => d.level !== null) && <BusyLegend />}
    </Page>
  )
}
