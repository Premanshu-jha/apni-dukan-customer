import { useEffect, useRef } from 'react'
import { isApiError, salonReadMessage } from '../../api/errors'
import { useUpcomingBookings } from '../../api/bookings'
import { daysShown, useSlots } from '../../api/salons'
import type { DayLoad, Offer, Slot } from '../../api/types'
import { BusyLegend, DayDot } from './busy'
import { dayWords } from '../../lib/busy'
import { clashesWithMine } from './clash'
import { Banner, Button, Chip, EmptyState, ErrorState } from '../../components/ui'
import { endedLine } from '../../lib/loyaltyDay'
import { wholeDate } from '../../lib/salonCard'
import { clock12, dayLabel, endTimeIst, longDay, nextDates, todayIst } from '../../lib/ist'
import { slotPriceOf, type CancelTerms, type SlotPrice } from '../../store/bookingDraft'
import { useT } from '../../i18n'
import { LoyaltyTerms } from './LoyaltyTerms'
import { rupees } from '../../lib/money'
import { useTightScreen } from '../../lib/textSize'
import { tick } from '../../lib/tick'
import { ShapesSwap } from '../../components/motion/ShapesSwap'
import { TimeShapes } from '../../components/Shapes'
import { NobodyDoes } from './NobodyDoes'

export function DateChips({
  value,
  onChange,
  maxDaysAhead,
  days,
  legend = true,
}: {
  /** What the colours mean, right under the days; false: the screen says it lower down (Legend) */
  legend?: boolean
  value: string
  onChange: (d: string) => void
  maxDaysAhead?: number
  /** How busy each day is (a coloured dot under each day, and a line saying what the colours mean). */
  days?: DayLoad[]
}) {
  const t = useT()
  // The picked day is kept in sight (a day picked by "Try Wed 3 Dec" can be past the edge of a small phone)
  const row = useRef<HTMLDivElement>(null)
  const picked = useRef(false)
  useEffect(() => {
    const chip = row.current?.querySelector<HTMLElement>('[aria-pressed="true"]')
    chip?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
    // Picked by a button that has now gone ("Try Wed 3 Dec"): focus goes to the day, so it is known which one shows
    // (not when the screen opens: then the page starts from its title)
    if (picked.current && document.activeElement === document.body) chip?.focus()
    picked.current = true
  }, [value])
  return (
    <div className="flex flex-col gap-1">
      <div ref={row} role="group" aria-label={t('salon.dayLabel')} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {nextDates(daysShown(maxDaysAhead)).map((d) => (
          <Chip key={d} selected={d === value} onClick={() => onChange(d)} label={dayWords(dayLabel(d), days?.find((x) => x.date === d))}>
            <span className="pillword block">{dayLabel(d)}</span>
            <DayDot day={days?.find((x) => x.date === d)} selected={d === value} />
          </Chip>
        ))}
      </div>
      {/* The colours are the days': said right under them, where the button below never covers it */}
      {legend && <Legend days={days} />}
    </div>
  )
}

/** What the colours mean, when some day has one. With large text on a low screen it stands under the times: they are what the screen is for. */
export function Legend({ days }: { days: DayLoad[] | undefined }) {
  return days?.some((d) => d.level !== null) ? <BusyLegend /> : null
}

/** The free start times for these services on this day. */
export function SlotGrid({
  salonId,
  serviceIds,
  date,
  selected,
  onPick,
  exclude,
  moving,
  minutes,
  onSelectedGone,
  onDate,
  maxDaysAhead,
  closedDates,
  closed = false,
  priceIsFrom = false,
  salonName = '',
  barber = null,
  anyone = false,
  onAnyone,
  anyoneNote,
  otherWoman = null,
  offers,
}: {
  /** The salon's offers, for the days' offer hours. */
  offers?: Offer[]
  /** The barber chosen: only his free times; none: anyone's */
  barber?: { id: string; name: string; photoUrl: string | null } | null
  /** useSlots' `anyone` */
  anyone?: boolean
  /** "Show anyone's times", when the barber chosen has none on this day. */
  onAnyone?: () => void
  /** Under it: "May be a man or a woman", for somebody who asked for women staff. */
  anyoneNote?: string
  /** Another woman who is free on this day, when the one chosen isn't: offered first. */
  otherWoman?: { name: string; onChoose: () => void } | null
  /** The salon's name, for its loyalty terms */
  salonName?: string
  /** A picked service's price is a "from" price: the reward's prices on the times say so too. */
  priceIsFrom?: boolean
  /** The salon's closed days ahead: never offered as "Try …". */
  closedDates?: string[]
  /** The salon doesn't open on this day at all: said so, rather than "fully booked or closed". */
  closed?: boolean
  /** No free times on this day: offers the next day shown, picked with this. */
  onDate?: (d: string) => void
  /** How far ahead the salon takes bookings (the days shown), for "Try the next day". */
  maxDaysAhead?: number
  salonId: string
  serviceIds: string[]
  date: string
  selected: string | null
  /**
   * @param terms the time's cancel terms, when the backend gave them
   * @param price what the services cost at that time (with the salon's offer there, and the customer's loyalty
   *              reward's total there), when the backend gave it
   */
  onPick: (startAt: string, terms: CancelTerms | null, price: SlotPrice | null) => void
  /** A start time not to offer (the booking's own time, when moving it). */
  exclude?: string
  /** The booking being moved: its own time counts as free. */
  moving?: string
  /** How long the visit is, for the end shown under each time: the booking's own length when moving it (else the
   * availability answer's, the services picked) */
  minutes?: number
  /** The picked time is no longer free (a refresh found it taken): the screen clears it and says so. */
  onSelectedGone?: () => void
}) {
  const t = useT()
  const tight = useTightScreen()
  const slots = useSlots(salonId, serviceIds, date, moving, barber?.id, anyone)
  // My own bookings (the cached list My bookings and Home use): times that clash with them are left out
  const mine = useUpcomingBookings({ staleTime: 30_000 })
  // The times shown: the backend's free ones, without the booking's own time when moving, nor any that clash with my
  // own bookings (those arrive on their own: a time picked before they did can turn out to clash)
  const length = slots.data ? (minutes ?? slots.data.durationMinutes) : 0
  const shown = (list: Slot[]) =>
    list.filter((s) => s.startAt !== exclude && !clashesWithMine(s.startAt, length, mine.data ?? [], moving))
  const fresh = slots.data && !slots.isError ? shown(slots.data.starts) : null
  // The booking's own time (when moving) is never "gone": it becomes the picked time the moment a move succeeds
  const selectedGone =
    selected !== null && selected !== exclude && fresh !== null && !fresh.some((s) => s.startAt === selected)

  useEffect(() => {
    if (selectedGone) onSelectedGone?.()
  }, [selectedGone, onSelectedGone])

  // He can't be booked here any more: the screen chooses Anyone and says so, and their times come next
  const waiting = slots.isPending || (barber !== null && isApiError(slots.error, 'BARBER_NOT_AVAILABLE'))
  const times = () => {
  if (slots.isPending || waiting) return null
  // A refresh that failed keeps the times already shown (with a note); only a first read that failed has nothing to show
  if (slots.isError && !slots.data) {
    if (isApiError(slots.error, 'OUTSIDE_WINDOW')) {
      return <EmptyState title={t('salon.notOpenForBooking')} body={slots.error.message} />
    }
    if (isApiError(slots.error, 'NO_BARBER_FOR_SERVICES')) return <NobodyDoes salonId={salonId} services={serviceIds.length} moving={moving} />
    return <ErrorState message={salonReadMessage(slots.error)} onRetry={() => slots.refetch()} />
  }
  const free = slots.data.freeCancelMinutes
  const termsOf = (s: { startAt: string; lateCancelFrom?: string }): CancelTerms | null =>
    s.lateCancelFrom && typeof free === 'number' ? { startAt: s.startAt, lateCancelFrom: s.lateCancelFrom, freeCancelMinutes: free } : null
  // The customer's earned loyalty reward here (null while moving a booking): each time's total with it comes from the
  // backend, priced as the booking will be; nothing is worked out here
  const rewardPercent = slots.data.reward?.percent ?? null
  const ended = endedLine(slots.data.loyaltyEnded, todayIst())
  const priceOf = (s: Slot) => slotPriceOf(slots.data, s)
  const starts = shown(slots.data.starts)
  const withReward = (s: Slot): s is Slot & { pricePaise: number; rewardTotalPaise: number } =>
    rewardPercent !== null && typeof s.pricePaise === 'number' && typeof s.rewardTotalPaise === 'number'
  const anyReward = starts.some(withReward)
  // Crossed out beside a reward's total: the time's own price, only where no offer is in it. A crossed-out price that
  // comes from an offer needs its 30-day line, and this screen has none
  // (listPricePaise is set whenever an offer prices the time, also when the reward beats it and offerIds is empty)
  const crossesOut = (s: Slot) => s.listPricePaise == null && !s.offerIds?.length && typeof s.lowestTotalPaise !== 'number'
  const stale = slots.isError ? (
    <Banner tone="warn">{t('salon.timesStale')}</Banner>
  ) : null
  // Only once the salon's own window is known (else a day it doesn't take could be offered); its closed days skipped
  const days = maxDaysAhead === undefined ? [] : nextDates(daysShown(maxDaysAhead))
  // "Try" a later day: the first one with free times (from the day colours this answer carries), else the next open one
  const later = days.slice(days.indexOf(date) + 1).filter((d) => !closedDates?.includes(d))
  const level = (d: string) => slots.data.days?.find((x) => x.date === d)?.level
  // Past the coloured days (the backend colours up to 14 ahead) a day has no colour: the first of those is still worth a try
  const next =
    later.find((d) => level(d) === 'MANY' || level(d) === 'FILLING') ??
    (slots.data.days ? later.find((d) => level(d) === undefined) : later[0])
  if (starts.length === 0 && barber && !closed) {
    // His day is full: his own next free day (only a day known to have times), or anyone that day, one tap each
    const his = later.find((d) => level(d) === 'MANY' || level(d) === 'FILLING')
    return (
      <>
        {stale}
        <div className="flex flex-col gap-3 pt-1">
          <p className="text-center font-display text-lg leading-snug font-semibold text-balance">{t('barber.noneTitle', { name: barber.name })}</p>
          <div className="flex w-full flex-col gap-2">
            {otherWoman && (
              <Button className="w-full" onClick={otherWoman.onChoose}>
                {date === todayIst() ? t('barber.seeToday', { name: otherWoman.name }) : t('barber.nextDay', { name: otherWoman.name, day: dayLabel(date) })}
              </Button>
            )}
            {his && onDate && (
              <Button variant={otherWoman ? 'secondary' : 'primary'} className="w-full" onClick={() => onDate(his)}>
                {t('barber.nextDay', { name: barber.name, day: dayLabel(his) })}
              </Button>
            )}
            {onAnyone && (
              <Button variant={otherWoman || (his && onDate) ? 'secondary' : 'primary'} className="w-full flex-col gap-0! py-1.5" onClick={onAnyone}>
                <span>{t('barber.showAny')}</span>
                {anyoneNote && <span className="text-[0.8125rem] font-normal">{anyoneNote}</span>}
              </Button>
            )}
          </div>
        </div>
      </>
    )
  }
  if (starts.length === 0) {
    return (
      <>
        {stale}
        <EmptyState
          title={closed ? (date === todayIst() ? t('misc.closedToday') : t('salon.linkClosed', { day: longDay(date) })) : t('salon.noFreeTimes')}
          body={closed ? undefined : t('salon.noFreeTimesBody')}
          action={next && onDate ? <Button variant="secondary" onClick={() => onDate(next)}>{t('salon.tryDay', { day: dayLabel(next) })}</Button> : undefined}
        />
      </>
    )
  }

  const groups = [
    { id: 'morning', name: t('salon.morning'), list: starts.filter((s) => s.time < '12:00') },
    { id: 'afternoon', name: t('salon.afternoon'), list: starts.filter((s) => s.time >= '12:00' && s.time < '17:00') },
    { id: 'evening', name: t('salon.evening'), list: starts.filter((s) => s.time >= '17:00') },
  ].filter((g) => g.list.length)
  // What the visit costs in an offer's hours, said once above the times: a plain price, so no marks and no crossed-out
  // price. Only when every time in those hours costs the same (the reward included); else each time's button says it
  const offerLines = new Set<string>()
  const pays = (s: Slot) => s.rewardTotalPaise ?? s.pricePaise
  for (const offer of offers ?? []) {
    const its = (s: Slot) => s.offerIds?.includes(offer.id) === true
    if (!starts.some(its)) continue
    const { from, until } = offer
    const inHours = starts.filter((s) => its(s) || !from || !until || (s.time >= from && s.time < until))
    const paise = pays(inHours[0])
    if (typeof paise !== 'number' || inHours.some((s) => pays(s) !== paise)) continue
    const price = rupees(paise, priceIsFrom)
    offerLines.add(from && until ? t('salon.priceInHours', { from: clock12(from), until: clock12(until), price }) : t('salon.priceAllDay', { price }))
  }
  // "to {time}": split the same way, so the time itself never breaks across lines
  const [endsBefore, endsAfter = ''] = t('salon.slotEnds').split('{time}')

  return (
    <div className="flex flex-col gap-4">
      {stale}
      {/* The salon's running loyalty (H2 (a)): the count, and its terms (open the first time) */}
      {slots.data.loyalty && <LoyaltyTerms salonId={salonId} salonName={salonName} loyalty={slots.data.loyalty} />}
      {/* It has ended: said where the count stood, naming nobody */}
      {ended && (
        <p className="text-sm text-muted">
          {ended.kind === 'visits' ? t('salon.loyaltyEnded', { salon: salonName }) : t('salon.rewardEnded', { percent: ended.percent, salon: salonName, day: wholeDate(ended.day) })}
        </p>
      )}
      {/* One short line naming the reward, only when it lowers the price at a time shown */}
      {anyReward && <p className="text-sm font-semibold text-accent">{t('salon.rewardLine', { percent: rewardPercent ?? '' })}</p>}
      {[...offerLines].map((line) => (
        <p key={line} className="text-sm">
          {line}
        </p>
      ))}
      {groups.map((g) => (
        <section key={g.id} aria-label={g.name} className={`flex flex-col ${tight ? 'gap-1' : 'gap-2'}`}>
          <h3 className="text-sm font-medium text-muted">{g.name}</h3>
          {/* As many across as fit: 3 at 360 px, 2 with large text */}
          <div className={`grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] ${tight ? 'gap-x-2 gap-y-1.5' : 'gap-2'}`}>
            {g.list.map((s) => (
              <button
                key={s.startAt}
                type="button"
                aria-pressed={s.startAt === selected}
                onClick={() => {
                  onPick(s.startAt, termsOf(s), priceOf(s))
                  // Another time than before, by their own tap
                  if (s.startAt !== selected) tick()
                }}
                className={`flex min-h-[3.25rem] flex-col items-center justify-center rounded-xl border px-1 py-1 text-center transition-colors ${s.startAt === selected ? 'border-brand bg-brand-deep text-brand-deep-ink' : 'border-edge bg-surface'}`}
              >
                {/* The start, large, and under it when the visit ends (start + the picked services' time) */}
                <span className="flex flex-col items-center leading-tight whitespace-nowrap">
                  <span className="font-semibold">{clock12(s.time)}</span>
                  {/* The end may wrap before or after its time (Telugu at a large text size is wider than the button),
                      never inside "11:30 AM" */}
                  <span className={`text-xs whitespace-normal ${s.startAt === selected ? '' : 'text-muted'}`}>
                    {' '}
                    {endsBefore}
                    <span className="whitespace-nowrap">{endTimeIst(s.startAt, length)}</span>
                    {endsAfter}
                  </span>
                  {/* With the reward: the price here struck, and the backend's total with the reward beside it (it
                      wraps under it on a narrow phone or with large text, never past the chip) */}
                  {withReward(s) && !crossesOut(s) && (
                    <span className={`text-xs whitespace-normal ${s.startAt === selected ? 'font-semibold' : 'font-semibold text-accent'}`}>
                      {rupees(s.rewardTotalPaise, priceIsFrom)}
                    </span>
                  )}
                  {withReward(s) && crossesOut(s) && (
                    <span aria-hidden className="flex flex-wrap justify-center gap-x-1 text-xs whitespace-normal">
                      <s className="font-normal">{rupees(s.pricePaise, priceIsFrom)}</s>
                      <span className={s.startAt === selected ? 'font-semibold' : 'font-semibold text-accent'}>
                        {rupees(s.rewardTotalPaise, priceIsFrom)}
                      </span>
                    </span>
                  )}
                </span>
                {withReward(s) && crossesOut(s) && (
                  <span className="sr-only">
                    , {t('salon.rewardPriceSr', { price: rupees(s.rewardTotalPaise, priceIsFrom), was: rupees(s.pricePaise, priceIsFrom) })}
                  </span>
                )}
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
  }
  return (
    <ShapesSwap loading={waiting} shapes={<TimeShapes />} className="flex flex-col gap-4">
      {times()}
    </ShapesSwap>
  )
}
