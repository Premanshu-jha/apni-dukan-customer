import type { ListedSalon, SalonDetails, SalonLoad } from '../api/types'
import { t } from '../i18n'
import { clock12, dateOfIst, dayLabel, timeIst, todayIst } from './ist'
import { rupees } from './money'
import { serviceName } from './serviceName'

/** What the pill on a salon's photo needs to know of it. */
export type Hours = Pick<ListedSalon, 'openNow' | 'today' | 'closedToday'> & { load?: SalonLoad | null }

export interface Pill {
  /** full: a hollow ring; none: closed, or nothing known of its free times */
  dot: 'good' | 'warn' | 'full' | 'none'
  /** "Filling fast", "Full today": said first, in its colour */
  first: string | null
  rest: string
}

/** A moment as India time "HH:mm". */
export function hhmmIst(at: number): string {
  return new Date(at + 5.5 * 3600_000).toISOString().slice(11, 16)
}

/**
 * The one line on a card's photo, as of `at` (when the card was read): when you can come. "Next free: 5:00 PM", "Filling fast · Next
 * free: 5:45 PM", "Full today · Next free: Tomorrow 10:00 AM"; closed: "Closed · Opens 6:00 PM", "Closed today", or "Closed
 * now" with the next free time. Null when the salon told us neither hours nor free times.
 */
export function pillOf(s: Hours, at: number): Pill | null {
  const now = new Date(at)
  const next = s.load ? nextFreeText(s.load, now) : null
  if (s.closedToday) return { dot: 'none', first: null, rest: t('misc.closedToday') }
  if (s.openNow === false) {
    if (s.today && hhmmIst(at) < s.today.open) return { dot: 'none', first: null, rest: t('list.closedOpens', { time: clock12(s.today.open) }) }
    return { dot: 'none', first: next && t('misc.closedNow'), rest: next ?? t('misc.closedNow') }
  }
  if (!s.load || !next) return s.openNow && s.today ? { dot: 'none', first: null, rest: t('misc.openTill', { time: clock12(s.today.close) }) } : null
  if (s.load.level === 'MANY') return { dot: 'good', first: null, rest: next }
  if (s.load.level === 'FILLING') return { dot: 'warn', first: t('salon.busyFilling'), rest: next }
  return { dot: 'full', first: s.load.date === todayIst(now) ? t('salon.busyFullToday') : t('salon.busyFull'), rest: next }
}

/** A salon's page as of `now`: whether it is open, from its hours and closed days; null when it hasn't told us its hours. */
export function hoursToday(s: Pick<SalonDetails, 'hours' | 'closedDates'>, now: number): Hours | null {
  if (s.hours.length === 0) return null
  const date = todayIst(new Date(now))
  const today = s.closedDates?.includes(date) ? undefined : s.hours.find((h) => h.weekday === weekdayOf(date))
  const time = hhmmIst(now)
  return { today: today ?? null, closedToday: today === undefined, openNow: today !== undefined && time >= today.open && time < today.close }
}

/** 1 (Monday) to 7 (Sunday) for a yyyy-MM-dd date. */
export function weekdayOf(date: string): number {
  return ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1
}

/** "Next free: 5:00 PM", with the day when it isn't today; "No free time this week". */
export function nextFreeText(load: SalonLoad, now: Date): string {
  if (!load.nextFree) return t('salon.busyNoneThisWeek')
  const day = dateOfIst(load.nextFree)
  return t('salon.busyNextFree', { when: day === todayIst(now) ? timeIst(load.nextFree) : `${dayLabel(day, now)} ${timeIst(load.nextFree)}` })
}

/** "Haircut ₹120 today, 2:00 PM to 5:00 PM": only an offer that is really lower, runs today and still has a free time in its hours. */
export function offerToday(s: Pick<ListedSalon, 'offer' | 'offerFreeToday'>): { service: string; text: string } | null {
  const deal = s.offer?.lower && s.offerFreeToday === true ? s.offer.service : null
  if (!deal) return null
  const words = { service: serviceName(deal.name), price: rupees(deal.price.offerPricePaise, deal.price.priceIsFrom) }
  const { from, until } = s.offer!
  return { service: deal.name, text: from && until ? t('list.offerToday', { ...words, from: clock12(from), to: clock12(until) }) : t('list.offerTodayAll', words) }
}

/** "0.4", "15.3", "1,240.5" */
export const kmText = (km: number): string => km.toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** As the crow flies, in km: how far a salon's pin is from where they are looking. */
export function kmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** The keys of the months' short names (translated when asked for, so they follow the language). */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((m) => `misc.month${m}`)

/** "12 Nov" for a yyyy-MM-dd date. */
export function shortDate(date: string): string {
  const [, m, d] = date.split('-').map(Number)
  return t('misc.shortDate', { day: String(d), month: t(MONTHS[m - 1]) })
}

/** The same inside a sentence: never broken after its number. */
export const wholeDate = (date: string): string => shortDate(date).replaceAll(' ', '\u00a0')

/** "29 Dec, 10:00 AM to 12:00 PM", "12 Nov – 14 Nov"; the hours only when set. */
export function offerWhen(o: { startsOn: string; endsOn: string; from?: string | null; until?: string | null }): string {
  const days = o.startsOn === o.endsOn ? shortDate(o.startsOn) : `${shortDate(o.startsOn)} – ${shortDate(o.endsOn)}`
  return o.from && o.until ? t('misc.dayTimes', { date: days, from: clock12(o.from), to: clock12(o.until) }) : days
}

/** "31 Mar 2027" from "2027-03-31". */
export function licenceDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}

/** From this far the nearest salon is said to be far, and she can ask to be told of a nearer one. */
const FAR_METRES = 5_000

/**
 * How far the nearest salon is, in whole km, when that is far; null when it isn't, or can't be said: `accuracy` is how many metres off
 * the point she is looking from may be.
 */
export function farAway(nearestMetres: number, accuracy: number): number | null {
  if (nearestMetres - accuracy <= FAR_METRES || accuracy > nearestMetres / 4) return null
  return Math.round(nearestMetres / 1000)
}
