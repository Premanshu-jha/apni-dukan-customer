import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { useSalon, useSalonServices, useSlots } from '../../api/salons'
import { Banner, Button, Page } from '../../components/ui'
import { dayLabel, todayIst, timeIst } from '../../lib/ist'
import { duration, rupees } from '../../lib/money'
import { useDraft } from '../../store/bookingDraft'
import { DateChips, SlotGrid } from './SlotGrid'
import { useDayLoads } from './useDayLoads'
import { BarberPicker, canChoose, type Chosen } from './BarberPicker'
import { BusyLegend } from './busy'
import { useBarberChoice } from './useBarberChoice'
import { useT } from '../../i18n'
import { Hint } from '../guide/Hint'
import { serviceName } from '../../lib/serviceName'
import { useTightScreen } from '../../lib/textSize'

const NO_SERVICES: string[] = []

export function BookTime() {
  const t = useT()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  // Back from Confirm: the time was just taken (with the barber chosen then, if one was), or he can't be booked any more
  const cameWith = useLocation().state as { slotTaken?: boolean; barberId?: string; anyoneFree?: boolean; barberGone?: string } | null
  const slotTaken = Boolean(cameWith?.slotTaken)
  const salon = useSalon(id)
  const services = useSalonServices(id)
  const { draft, pickDate, pickSlot, pickBarber } = useDraft()
  const ready = draft?.salonId === id && draft.serviceIds.length > 0
  const date = draft?.date ?? todayIst()
  // The picked time was taken by someone else while on screen (a refresh no longer lists it)
  const tight = useTightScreen()
  const [taken, setTaken] = useState(false)
  // They picked a day or a barber themselves; and the full day the screen moved on from by itself
  const [chose, setChose] = useState(false)
  const [jumpedFrom, setJumpedFrom] = useState<string | null>(null)
  // Someone else chosen after a time: a time he isn't free at is taken off, and nobody took it
  const switched = useRef(false)
  const selectedGone = useCallback(() => {
    pickSlot(null)
    if (!switched.current) setTaken(true)
  }, [pickSlot])
  const barber = ready ? (draft.barber ?? null) : null
  const { list, gone, clearGone, timesPending } = useBarberChoice({
    salonId: id,
    serviceIds: ready ? draft.serviceIds : NO_SERVICES,
    date,
    chosen: barber,
    onChoose: pickBarber,
  })
  // His times are in: from now on a time that goes was taken by someone (declared after the times' own effects ran)
  useEffect(() => {
    if (!timesPending) switched.current = false
  }, [timesPending, barber?.id])
  // "The times below changed", for a screen reader: who they are of now (only after a tap on a card)
  const [chosenNow, setChosenNow] = useState(false)
  function choose(next: Chosen | null) {
    if ((next?.id ?? null) === (barber?.id ?? null)) return
    switched.current = true
    setTaken(false)
    setChose(true)
    setChosenNow(true)
    clearGone()
    pickBarber(next && ready ? { ...next, services: draft.serviceIds } : null)
  }
  const dayLoads = useDayLoads(id, ready ? draft.serviceIds : [], date, undefined, barber?.id)
  // The same answer the times are drawn from (shared cache), for the picked time's price on the button
  const slots = useSlots(id, ready ? draft.serviceIds : [], date, undefined, barber?.id)
  // A fresh draft starts on today. Declared before the jump below: effects run in order, so on a first render with the
  // colours already read the jump's day is the one that stays (not today again)
  useEffect(() => {
    if (ready && !draft.date) pickDate(todayIst())
  }, [ready, draft?.date, pickDate])

  // Opened on today but today is full (or closed): once, before the person picks a day themselves, the first day with
  // free times is shown instead (the card already said "Next free: …"), and it says so
  useEffect(() => {
    // With a barber chosen his own "no free time this day" offers both ways on instead
    if (!ready || barber || chose || jumpedFrom !== null || !dayLoads || date !== todayIst()) return
    const today = dayLoads.find((d) => d.date === date)
    if (today && (today.level === 'MANY' || today.level === 'FILLING')) return
    const first = dayLoads.find((d) => d.date > date && (d.level === 'MANY' || d.level === 'FILLING'))
    if (!first) return
    setJumpedFrom(date)
    pickDate(first.date)
  }, [ready, barber, chose, jumpedFrom, dayLoads, date, pickDate])

  if (!ready) return <Navigate to={`/salons/${id}`} replace />

  const picked = (services.data ?? []).filter((s) => draft.serviceIds.includes(s.id)).map((s) => serviceName(s.name))
  const isFrom = (services.data ?? []).some((s) => draft.serviceIds.includes(s.id) && s.priceIsFrom)
  const minutes = (services.data ?? [])
    .filter((s) => draft.serviceIds.includes(s.id))
    .reduce((sum, s) => sum + s.durationMinutes, 0)

  const withBarbers = canChoose(list.data)
  const start = slots.data?.starts.find((s) => s.startAt === draft.startAt)
  const startPaise = start && (slots.data?.reward && typeof start.rewardTotalPaise === 'number' ? start.rewardTotalPaise : start.pricePaise)

  return (
    <Page
      back={`/salons/${id}`}
      title={t('salon.pickTimeTitle')}
      tight={tight ? 'small' : true}
      help={salon.data ? { about: t('guide.aboutPickTime', { salon: salon.data.name }) } : undefined}
      footer={
        <Button className="w-full" disabled={!draft.startAt || timesPending} onClick={() => navigate(`/salons/${id}/confirm`)}>
          {!draft.startAt
            ? t('salon.pickTime')
            : typeof startPaise === 'number'
              ? t('salon.continueWithPrice', { time: timeIst(draft.startAt), price: rupees(startPaise, isFrom) })
              : t('salon.continueWith', { time: timeIst(draft.startAt) })}
        </Button>
      }
    >
      {/* Where and what was picked, to check before choosing a time: short, so the times still show on a small phone */}
      <p className={`${tight ? 'text-xs' : 'text-sm'} leading-snug`}>
        <span className="font-semibold">{salon.data?.name}</span>
        <span className="text-muted">
          {picked.length > 0 && ` · ${picked.join(', ')}`}
          {minutes > 0 && ` · ${t('salon.aboutDuration', { duration: duration(minutes) })}`}
        </span>
      </p>
      <Hint name="hint.pickTime">{t('guide.hintPickTime')}</Hint>
      {gone ? (
        <Banner tone="info">{t(gone.why === 'gone' ? 'barber.gone' : 'barber.notAll', { name: gone.name })}</Banner>
      ) : cameWith?.barberGone && !chosenNow && !draft.startAt ? (
        <Banner tone="info">{t('barber.gone', { name: cameWith.barberGone })}</Banner>
      ) : null}
      {slotTaken && !taken && !draft.startAt && (cameWith?.barberId ? (
        // His time went: he stays chosen, and another time or anyone is one tap away (gone once they chose someone else)
        barber?.id === cameWith.barberId && (
          <Banner tone="warn">
            {t('barber.taken', { name: barber.name })}
            {/* Someone else is free at that very time */}
            {cameWith.anyoneFree && (
              <>
                {' '}
                <button type="button" className="font-semibold underline" onClick={() => choose(null)}>
                  {t('barber.showAny')}
                </button>
              </>
            )}
          </Banner>
        )
      ) : (
        <Banner tone="warn">{t('salon.slotTaken')}</Banner>
      ))}
      {taken && !draft.startAt && <Banner tone="warn">{t('salon.timeNotFree')}</Banner>}
      {jumpedFrom !== null && !chose && (
        <Banner tone="info">{t('salon.firstFreeDay', { today: dayLabel(jumpedFrom), day: dayLabel(date) })}</Banner>
      )}
      <BarberPicker list={list} serviceIds={draft.serviceIds} chosen={barber} onChoose={choose} />
      {withBarbers && (
        <p aria-live="polite" className="sr-only">
          {chosenNow && !timesPending ? `${barber ? t('barber.with', { name: barber.name }) : t('barber.any')}. ${t('barber.timesChanged')}` : ''}
        </p>
      )}
      <DateChips
        legend={!withBarbers}
        value={date}
        onChange={(d) => {
          setTaken(false)
          setChose(true)
          pickDate(d)
        }}
        maxDaysAhead={salon.data?.maxDaysAhead}
        days={dayLoads}
      />
      <SlotGrid
        salonId={id}
        salonName={salon.data?.name ?? ''}
        serviceIds={draft.serviceIds}
        date={date}
        selected={draft.startAt}
        barber={barber ? { ...barber, photoUrl: list.data?.barbers.find((b) => b.id === barber.id)?.photoUrl ?? null } : null}
        onAnyone={() => choose(null)}
        onPick={(at, terms, price) => {
          switched.current = false
          setTaken(false)
          pickSlot(at, terms, price)
        }}
        onSelectedGone={selectedGone}
        maxDaysAhead={salon.data?.maxDaysAhead}
        closedDates={salon.data?.closedDates}
        priceIsFrom={isFrom}
        offers={salon.data?.offers}
        onDate={(d) => {
          setTaken(false)
          setChose(true)
          pickDate(d)
        }}
      />
      {withBarbers && dayLoads?.some((d) => d.level !== null) && <BusyLegend />}
    </Page>
  )
}
