import { useCallback, useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { useSalon, useSalonServices } from '../../api/salons'
import { Banner, Button, Page } from '../../components/ui'
import { dayLabel, todayIst, timeIst } from '../../lib/ist'
import { duration } from '../../lib/money'
import { useDraft } from '../../store/bookingDraft'
import { DateChips, SlotGrid } from './SlotGrid'
import { useDayLoads } from './useDayLoads'
import { useT } from '../../i18n'
import { Hint } from '../guide/Hint'
import { serviceName } from '../../lib/serviceName'

export function BookTime() {
  const t = useT()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const slotTaken = Boolean((useLocation().state as { slotTaken?: boolean } | null)?.slotTaken)
  const salon = useSalon(id)
  const services = useSalonServices(id)
  const { draft, pickDate, pickSlot } = useDraft()
  const ready = draft?.salonId === id && draft.serviceIds.length > 0
  const date = draft?.date ?? todayIst()
  // The picked time was taken by someone else while on screen (a refresh no longer lists it)
  const [taken, setTaken] = useState(false)
  const selectedGone = useCallback(() => {
    pickSlot(null)
    setTaken(true)
  }, [pickSlot])
  const dayLoads = useDayLoads(id, ready ? draft.serviceIds : [], date)
  // A fresh draft starts on today. Declared before the jump below: effects run in order, so on a first render with the
  // colours already read the jump's day is the one that stays (not today again)
  useEffect(() => {
    if (ready && !draft.date) pickDate(todayIst())
  }, [ready, draft?.date, pickDate])

  // Opened on today but today is full (or closed): once, before the person picks a day themselves, the first day with
  // free times is shown instead (the card already said "Next free: …"), and it says so
  const [chose, setChose] = useState(false)
  const [jumpedFrom, setJumpedFrom] = useState<string | null>(null)
  useEffect(() => {
    if (!ready || chose || jumpedFrom !== null || !dayLoads || date !== todayIst()) return
    const today = dayLoads.find((d) => d.date === date)
    if (today && (today.level === 'MANY' || today.level === 'FILLING')) return
    const first = dayLoads.find((d) => d.date > date && (d.level === 'MANY' || d.level === 'FILLING'))
    if (!first) return
    setJumpedFrom(date)
    pickDate(first.date)
  }, [ready, chose, jumpedFrom, dayLoads, date, pickDate])


  if (!ready) return <Navigate to={`/salons/${id}`} replace />

  const picked = (services.data ?? []).filter((s) => draft.serviceIds.includes(s.id)).map((s) => serviceName(s.name))
  const isFrom = (services.data ?? []).some((s) => draft.serviceIds.includes(s.id) && s.priceIsFrom)
  const minutes = (services.data ?? [])
    .filter((s) => draft.serviceIds.includes(s.id))
    .reduce((sum, s) => sum + s.durationMinutes, 0)

  return (
    <Page
      back={`/salons/${id}`}
      title={t('salon.pickTimeTitle')}
      help={salon.data ? { about: t('guide.aboutPickTime', { salon: salon.data.name }) } : undefined}
      footer={
        <Button className="w-full" disabled={!draft.startAt} onClick={() => navigate(`/salons/${id}/confirm`)}>
          {draft.startAt ? t('salon.continueWith', { time: timeIst(draft.startAt) }) : t('salon.pickTime')}
        </Button>
      }
    >
      <p className="text-muted">
        {salon.data?.name}
        {minutes > 0 && ` · ${t('salon.aboutDuration', { duration: duration(minutes) })}`}
      </p>
      {/* What was picked, to check before choosing a time */}
      {picked.length > 0 && <p className="text-sm">{picked.join(', ')}</p>}
      <Hint name="hint.pickTime">{t('guide.hintPickTime')}</Hint>
      {slotTaken && !taken && !draft.startAt && (
        <Banner tone="warn">{t('salon.slotTaken')}</Banner>
      )}
      {taken && !draft.startAt && <Banner tone="warn">{t('salon.timeNotFree')}</Banner>}
      {jumpedFrom !== null && !chose && (
        <Banner tone="info">{t('salon.firstFreeDay', { today: dayLabel(jumpedFrom), day: dayLabel(date) })}</Banner>
      )}
      <DateChips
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
        onPick={(at, terms, price) => {
          setTaken(false)
          pickSlot(at, terms, price)
        }}
        onSelectedGone={selectedGone}
        maxDaysAhead={salon.data?.maxDaysAhead}
        closedDates={salon.data?.closedDates}
        priceIsFrom={isFrom}
        onDate={(d) => {
          setTaken(false)
          setChose(true)
          pickDate(d)
        }}
      />
    </Page>
  )
}
