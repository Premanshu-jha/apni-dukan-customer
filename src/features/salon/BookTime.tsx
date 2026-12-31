import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { daysShown, useSalon, useSalonServices, useSlots } from '../../api/salons'
import { TEXT_LINK } from '../../components/look'
import { Banner, Button, Page } from '../../components/ui'
import { addDays, dayLabel, longDay, todayIst, timeIst } from '../../lib/ist'
import type { LinkDayState } from '../../lib/linkDay'
import { BlockedDay, LinkSalonCard, SeeFree, useFirstFree, type Blocked } from './LinkDay'
import { personOf } from '../../lib/askedFor'
import { duration, rupees } from '../../lib/money'
import { useNow } from '../../lib/useNow'
import { takeHanded, useOpensAtTop, useSendOn } from '../../lib/nav'
import { useDraft, type ChosenBarber } from '../../store/bookingDraft'
import { useSalonSearch } from '../../store/salonSearch'
import { DateChips, Legend, SlotGrid } from './SlotGrid'
import { useDayLoads } from './useDayLoads'
import { BarberPicker, canChoose, onlyWoman, type Chosen } from './BarberPicker'
import { PersonGone, type PersonChanged } from './PersonGone'
import { useBarberChoice } from './useBarberChoice'
import { NobodyDoes } from './NobodyDoes'
import { TimeShapes } from '../../components/Shapes'
import { useT } from '../../i18n'
import { Hint } from '../guide/Hint'
import { serviceName } from '../../lib/serviceName'
import { useTightScreen } from '../../lib/textSize'
import type { SalonDetails } from '../../api/types'
import { useAtBookingLimit } from '../../api/bookings'
import { TwoAlready } from './TwoAlready'
import { onServerClock } from '../../lib/serverClock'

const NO_SERVICES: string[] = []

/** The salon doesn't open on this day: a holiday, or a weekday without hours. */
function closedOn(salon: Pick<SalonDetails, 'closedDates' | 'hours'>, date: string): boolean {
  const weekday = ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1
  return salon.closedDates.includes(date) || (salon.hours.length > 0 && !salon.hours.some((h) => h.weekday === weekday))
}

interface CameWith {
  slotTaken?: boolean
  barberId?: string
  anyoneFree?: boolean
  barberGone?: string
  /** Book was refused: somebody else is on that profile now */
  personChanged?: PersonChanged
  linkDay?: LinkDayState
}

export function BookTime() {
  const t = useT()
  useOpensAtTop()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  // Back from Confirm: the time was just taken (with the barber chosen then, if one was), or he can't be booked any more
  const [news] = useState(() => takeHanded<CameWith>(`/salons/${id}/book`))
  const arrived = useLocation().state as CameWith | null
  const cameWith = news ?? arrived
  // Opened by a salon's "free times" link: the day it named
  const link = cameWith?.linkDay ?? null
  const slotTaken = Boolean(cameWith?.slotTaken)
  const salon = useSalon(id)
  const services = useSalonServices(id)
  const { draft, pickDate, pickSlot, pickBarber } = useDraft()
  const ready = draft?.salonId === id && draft.serviceIds.length > 0
  // Nothing chosen (Back to here after booking): on to the salon, never met twice
  useSendOn(ready ? null : `/salons/${id}`)
  // Left open overnight: a day that is over is today again
  const today = todayIst(new Date(useNow()))
  const over = draft?.date != null && draft.date < today
  const date = draft?.date && !over ? draft.date : today
  // The picked time was taken by someone else while on screen (a refresh no longer lists it)
  const tight = useTightScreen()
  const [taken, setTaken] = useState(false)
  const atLimit = useAtBookingLimit()
  // They picked a day or a barber themselves; and the full day the screen moved on from by itself
  const [chose, setChose] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const [jumpedFrom, setJumpedFrom] = useState<string | null>(null)
  // Someone else chosen after a time: a time he isn't free at is taken off, and nobody took it
  const switched = useRef(false)
  const selectedGone = useCallback(() => {
    pickSlot(null)
    if (!switched.current) setTaken(true)
  }, [pickSlot])
  const barber = ready ? (draft.barber ?? null) : null
  // Came with the list's "Women staff" on (a link's own day is about that day, not about who)
  const asksWomen = useSalonSearch((s) => s.filters.women) && link === null
  const replaced = useCallback((next: ChosenBarber | null) => {
    const before = useDraft.getState().draft
    const off = before?.barber
    pickBarber(next, false, next || !off?.name ? before?.was : { name: off.name, askedWoman: off.woman === true || asksWomen })
  }, [pickBarber, asksWomen])
  const { list, nobody, unread, out, gone, clearGone, timesPending } = useBarberChoice({
    salonId: id,
    serviceIds: ready ? draft.serviceIds : NO_SERVICES,
    date,
    chosen: barber,
    onChoose: replaced,
    women: asksWomen,
    goneBefore: cameWith?.personChanged,
  })
  // Nobody is chosen for somebody who said "Anyone" themselves. Else the one woman who does it is, and with "Women staff" on the
  // first woman free that day: never a man without a word
  const listed = list.isPlaceholderData ? undefined : list.data
  const alone = onlyWoman(list.data)
  const open = ready && barber === null && !draft.anyone && link === null
  // Whom they chose isn't there any more: they choose again themselves, never "Anyone" in silence (with "Women staff" on: another woman)
  const [chosenNow, setChosenNow] = useState(false)
  // (what Confirm said counts until they choose, also after the page was loaded again)
  const changedTo = gone?.changed ?? (chosenNow || !draft?.was ? null : (cameWith?.personChanged ?? null))
  // Never the new person in the place of the one they chose, unless they say so
  const women = asksWomen ? (listed?.barbers.filter((b) => b.woman && !out.includes(b.id) && b.id !== changedTo?.id) ?? []) : []
  const chooseAgain = !nobody && ready && barber === null && !draft.anyone && (changedTo !== null || gone?.why === 'notWoman')
  const forThem = open && listed && (asksWomen || !chooseAgain) ? ((alone && !out.includes(alone.id) ? alone : null) ?? women.find((b) => b.freeThatDay) ?? women[0] ?? null) : null
  useEffect(() => {
    if (!forThem || !ready) return
    // A time kept from before that she isn't free at goes without "somebody took it"
    switched.current = true
    pickBarber({ id: forThem.id, name: forThem.name, services: draft.serviceIds, ...(forThem.woman ? { woman: true } : {}), ...personOf(forThem) }, false, useDraft.getState().draft?.was)
  }, [forThem, ready, draft?.serviceIds, pickBarber])
  // No woman told of for these services: they say themselves who they'd like, and see times only then
  const undecided = (asksWomen && open && listed !== undefined && listed.barbers.length > 0 && women.length === 0) || (chooseAgain && !asksWomen)
  const finding = asksWomen && open && (forThem !== null || list.isPending || list.isPlaceholderData)
  // Nor times while who works there can't be read: "Anyone" may be a man, and only they can say that it will do
  const before = barber === null && !draft?.anyone ? (draft?.was ?? null) : null
  const womanAsked = asksWomen || changedTo?.askedWoman === true || gone?.why === 'notWoman' || before?.askedWoman === true
  const waits = undecided || finding || (open && unread)
  // His times are in: from now on a time that goes was taken by someone (declared after the times' own effects ran)
  useEffect(() => {
    if (!timesPending) switched.current = false
  }, [timesPending, barber?.id])
  // "The times below changed", for a screen reader: who they are of now (only after a tap on a card)
  function choose(next: Chosen | null) {
    // "Anyone" where nobody is chosen yet is a choice too
    if ((next?.id ?? null) === (barber?.id ?? null) && !waits) return
    switched.current = true
    setTaken(false)
    setChose(true)
    setChosenNow(true)
    clearGone()
    pickBarber(next && ready ? { ...next, services: draft.serviceIds } : null, next === null)
  }
  const dayLoads = useDayLoads(id, ready ? draft.serviceIds : [], date, undefined, barber?.id)
  // The same answer the times are drawn from (shared cache), for the picked time's price on the button
  const slots = useSlots(id, ready ? draft.serviceIds : [], date, undefined, barber?.id)
  // The link's day is one the salon takes bookings for: it is shown as it is, even when nothing is free on it
  const lastDay = addDays(todayIst(), daysShown(salon.data?.maxDaysAhead) - 1)
  const onLinkDay = link !== null && !chose && date === link.asked && link.asked <= lastDay
  // A fresh draft starts on today. Declared before the jump below: effects run in order, so on a first render with the
  // colours already read the jump's day is the one that stays (not today again)
  useEffect(() => {
    if (ready && (!draft.date || over)) pickDate(today)
  }, [ready, draft?.date, over, today, pickDate])

  // Opened on today but today is full (or closed): once, before the person picks a day themselves, the first day with
  // free times is shown instead (the card already said "Next free: …"), and it says so
  useEffect(() => {
    // With a barber chosen his own "no free time this day" offers both ways on instead
    if (!ready || (barber && barber.id !== alone?.id) || waits || chose || jumpedFrom !== null || !dayLoads || date !== todayIst() || onLinkDay) return
    const today = dayLoads.find((d) => d.date === date)
    if (today && (today.level === 'MANY' || today.level === 'FILLING')) return
    const first = dayLoads.find((d) => d.date > date && (d.level === 'MANY' || d.level === 'FILLING'))
    if (!first) return
    setJumpedFrom(date)
    pickDate(first.date)
  }, [ready, barber, alone?.id, waits, chose, jumpedFrom, dayLoads, date, onLinkDay, pickDate])

  // Why the link's day has nothing to book, if it hasn't
  const paused = salon.data?.pausedUntil && Date.parse(salon.data.pausedUntil) > onServerClock(slots.dataUpdatedAt) ? salon.data.pausedUntil : null
  const closed = salon.data ? closedOn(salon.data, date) : false
  const blocked: Blocked | null = !link || !salon.data
    ? null
    : paused
      ? { kind: 'paused', until: paused }
      : !onLinkDay
        ? null
        : closed
          ? { kind: 'closed' }
          : !barber && slots.data && slots.data.starts.length === 0
            ? { kind: 'full' }
            : null
  const first = useFirstFree(id, ready ? draft.serviceIds : [], date, dayLoads, blocked !== null && blocked.kind !== 'paused')
  // The message may have named a part of the day that has filled since: said for any part, without naming one
  const stillFree = onLinkDay && !blocked && (slots.data?.starts.length ?? 0) > 0

  if (!ready) return null

  const picked = (services.data ?? []).filter((s) => draft.serviceIds.includes(s.id)).map((s) => serviceName(s.name))
  const isFrom = (services.data ?? []).some((s) => draft.serviceIds.includes(s.id) && s.priceIsFrom)
  const minutes = (services.data ?? [])
    .filter((s) => draft.serviceIds.includes(s.id))
    .reduce((sum, s) => sum + s.durationMinutes, 0)

  const her = women.find((b) => b.id === barber?.id)
  const otherWoman = her ? (women.find((b) => b.id !== her.id && b.freeThatDay) ?? null) : null
  const withBarbers = canChoose(list.data)
  const price = (services.data ?? []).filter((x) => draft.serviceIds.includes(x.id)).reduce((sum, x) => sum + x.pricePaise, 0)
  const start = slots.data?.starts.find((s) => s.startAt === draft.startAt)
  const startPaise = start && (slots.data?.reward && typeof start.rewardTotalPaise === 'number' ? start.rewardTotalPaise : start.pricePaise)

  return (
    <Page
      back={`/salons/${id}`}
      title={t('salon.pickTimeTitle')}
      tight={tight ? 'small' : true}
      help={salon.data ? { about: t('guide.aboutPickTime', { salon: salon.data.name }) } : undefined}
      footer={
        blocked?.kind === 'paused' ? (
          <Button className="w-full" onClick={() => navigate(`/salons/${id}`)}>
            {t('salon.linkSeeSalon')}
          </Button>
        ) : blocked && first ? (
          <SeeFree
            first={first}
            onPick={(d) => {
              setChose(true)
              pickDate(d)
            }}
          />
        ) : nobody && barber === null ? undefined : draft.startAt && !timesPending && !waits ? (
          <Button className="w-full" onClick={() => navigate(`/salons/${id}/confirm`)}>
            {typeof startPaise === 'number'
              ? t('salon.continueWithPrice', { time: timeIst(draft.startAt), price: rupees(startPaise, isFrom) })
              : t('salon.continueWith', { time: timeIst(draft.startAt) })}
          </Button>
        ) : (slots.data?.starts.length ?? 0) > 0 && !waits ? (
          // Never a grey button: a sentence while times wait to be chosen, nothing where there are none
          <p className="py-0.5 text-center text-sm font-semibold text-ink">{t('book.chooseTime')}</p>
        ) : undefined
      }
    >
      {link ? (
        <>
          {/* The day is read out on opening */}
          <p role="status" className="sr-only">{t('salon.linkDayRead', { day: longDay(date) })}</p>
          {salon.data && <LinkSalonCard salon={salon.data} />}
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 text-sm break-words">
              <span className="font-semibold">{picked.join(', ')}</span>
              <span className="text-muted">
                {minutes > 0 && ` · ${duration(minutes)}`}
                {price > 0 && ` · ${rupees(price, isFrom)}`}
              </span>
            </p>
            <Link to={`/salons/${id}`} className="inline-flex min-h-12 shrink-0 items-center text-sm font-semibold text-link">
              {t('salon.linkChangeService')}
            </Link>
          </div>
          {withBarbers && !blocked && !choosing && (
            <div className="flex items-center justify-between gap-3">
              <p className="min-w-0 text-sm font-semibold break-words">{barber ? t('barber.with', { name: barber.name }) : t('salon.linkAnyone')}</p>
              <button type="button" className="inline-flex min-h-12 shrink-0 items-center text-sm font-semibold text-link" onClick={() => setChoosing(true)}>
                {t('salon.linkChoose')}
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          {/* Where and what was picked, to check before choosing a time: short, so the times still show on a small phone */}
          <p className={`${tight ? 'text-xs' : 'text-sm'} leading-snug`}>
            <span className="font-semibold">{salon.data?.name}</span>
            <span className="text-muted">
              {picked.length > 0 && ` · ${picked.join(', ')}`}
              {minutes > 0 && ` · ${t('salon.aboutDuration', { duration: duration(minutes) })}`}
            </span>
          </p>
          <Hint name="hint.pickTime">{t('guide.hintPickTime')}</Hint>
        </>
      )}
      {atLimit && <TwoAlready />}
      {link?.joined && onLinkDay && !blocked && <Banner tone="good">{t('salon.linkJoined', { day: longDay(date) })}</Banner>}
      {link && link.asked < todayIst() && date === todayIst() && !chose && jumpedFrom === null && <Banner tone="info">{t('salon.linkOver', { day: longDay(link.asked) })}</Banner>}
      {stillFree && !link?.joined && <Banner tone="info">{t('salon.linkStillFree', { day: longDay(date) })}</Banner>}
      {gone?.why === 'notWoman' && <Banner tone="info">{t('barber.notToldWoman', { name: gone.name })}</Banner>}
      {changedTo ? (
        <PersonGone gone={changedTo} told={list.data && !list.isFetching && !list.isError ? list.data.barbers.some((b) => b.id === changedTo.id && b.woman) : undefined} instead={barber?.name} />
      ) : gone?.why === 'notWoman' ? null : gone && barber ? (
        // Somebody else was chosen for them already (the only woman, or a woman free that day)
        <Banner tone="info">{t('barber.onlyOther', { name: gone.name, now: barber.name })}</Banner>
      ) : gone && !waits ? (
        <Banner tone="info">{t(gone.why === 'gone' ? 'barber.gone' : 'barber.notAll', { name: gone.name })}</Banner>
      ) : cameWith?.barberGone && !chosenNow && !draft.startAt && !waits ? (
        <Banner tone="info">{barber ? t('barber.onlyOther', { name: cameWith.barberGone, now: barber.name }) : t('barber.gone', { name: cameWith.barberGone })}</Banner>
      ) : before && !waits && !nobody && !cameWith?.barberGone ? (
        // Loaded or opened again since: what was said then is gone, and "Anyone" stands chosen without a tap
        <Banner tone="info">{t('barber.anyNow', { name: before.name })}</Banner>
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
                {asksWomen && <span className="block text-sm">{t('barber.anyMayBe')}</span>}
              </>
            )}
          </Banner>
        )
      ) : (
        <Banner tone="warn">{t('salon.slotTaken')}</Banner>
      ))}
      {taken && !draft.startAt && <Banner tone="warn">{t('salon.timeNotFree')}</Banner>}
      {jumpedFrom !== null && !chose && (
        <Banner tone="info">
          {salon.data && closedOn(salon.data, jumpedFrom)
            ? t('salon.closedFirstDay', { day: dayLabel(date) })
            : t('salon.firstFreeDay', { today: dayLabel(jumpedFrom), day: dayLabel(date) })}
        </Banner>
      )}
      {undecided && womanAsked && listed && !list.isError && !listed.barbers.some((b) => b.woman) && (
        <div role="status" className="flex flex-col items-start rounded-xl border border-line bg-raised px-4 pt-3 pb-1 text-[0.9375rem] leading-snug">
          <p>{t('barber.noWoman', { service: picked.join(', ') })}</p>
          <Link to={`/salons/${id}`} className={TEXT_LINK}>
            {t('salon.changeServices')}
          </Link>
        </div>
      )}
      {(!link || (choosing && !blocked)) && !(nobody && barber === null) && <BarberPicker list={list} serviceIds={draft.serviceIds} chosen={barber} onChoose={choose} women={womanAsked} undecided={undecided || (open && unread)} />}
      {withBarbers && (
        <p aria-live="polite" className="sr-only">
          {chosenNow && !timesPending ? `${barber ? t('barber.with', { name: barber.name }) : t('barber.any')}. ${t('barber.timesChanged')}` : ''}
        </p>
      )}
      {/* Paused: no day takes a booking, so none is offered to tap */}
      {blocked?.kind !== 'paused' && (
        <DateChips
          value={date}
          onChange={(d) => {
            setTaken(false)
            setChose(true)
            pickDate(d)
          }}
          maxDaysAhead={salon.data?.maxDaysAhead}
          days={dayLoads}
          legend={!tight}
        />
      )}
      {blocked ? (
        <>
          <BlockedDay blocked={blocked} date={date} services={picked.join(', ')} first={first} />
        </>
      ) : nobody && barber === null ? (
        <NobodyDoes salonId={id} services={draft.serviceIds.length} />
      ) : waits && !finding ? (
        <p className="rounded-xl border border-dashed border-edge/60 px-4 py-6 text-center leading-snug text-muted">{t('barber.chooseWho')}</p>
      ) : finding ? (
        <TimeShapes />
      ) : (
        <SlotGrid
          salonId={id}
          salonName={salon.data?.name ?? ''}
          serviceIds={draft.serviceIds}
          date={date}
          selected={draft.startAt}
          barber={barber ? { ...barber, photoUrl: list.data?.barbers.find((b) => b.id === barber.id)?.photoUrl ?? null } : null}
          onAnyone={alone ? undefined : () => choose(null)}
          anyoneNote={asksWomen ? t('barber.anyMayBe') : undefined}
          otherWoman={otherWoman && { name: otherWoman.name, onChoose: () => choose(otherWoman) }}
          onPick={(at, terms, price) => {
            switched.current = false
            setTaken(false)
            pickSlot(at, terms, price)
          }}
          onSelectedGone={selectedGone}
          maxDaysAhead={salon.data?.maxDaysAhead}
          closedDates={salon.data?.closedDates}
          closed={closed}
          priceIsFrom={isFrom}
          offers={salon.data?.offers}
          onDate={(d) => {
            setTaken(false)
            setChose(true)
            pickDate(d)
          }}
        />
      )}
      {tight && blocked?.kind !== 'paused' && <Legend days={dayLoads} />}
    </Page>
  )
}
