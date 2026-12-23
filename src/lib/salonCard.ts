import type { PriceLine, RatingSummary, SalonSummary } from '../api/types'
import { t } from '../i18n'
import { clock12 } from './ist'
import { rupees } from './money'
import { serviceName } from './serviceName'

/** "★ 4.6 (120)", or "New" until a salon has 5 ratings (with how many it has, once it has any). */
export function ratingText(r: RatingSummary): string {
  if (r.average === null) return r.count === 0 ? t('misc.ratingNew') : t('misc.ratingNewCount', { count: r.count })
  return `★ ${r.average.toFixed(1)} (${r.count})`
}

/** "Haircut ₹150 · Beard trim ₹80 · +3 more". */
export function servicesText(top: PriceLine[], count: number): string {
  const shown = top.map((s) => `${serviceName(s.name)} ${rupees(s.pricePaise, s.priceIsFrom)}`)
  const more = count - top.length
  return [...shown, ...(more > 0 ? [t('misc.servicesMore', { count: more })] : [])].join(' · ')
}

/**
 * Whether it's open, for the card: "Open · till 9:00 PM", "Opens at 10:00 AM" (later today), "Closed now",
 * "Closed today"; null when the salon hasn't set its hours.
 */
export function openText(s: Pick<SalonSummary, 'openNow' | 'today' | 'closedToday'>, nowHHmm: string): string | null {
  if (s.closedToday) return t('misc.closedToday')
  if (s.openNow === null) return null
  if (s.openNow && s.today) return t('misc.openTill', { time: clock12(s.today.close) })
  if (s.today && nowHHmm < s.today.open) return t('misc.opensAt', { time: clock12(s.today.open) })
  return t('misc.closedNow')
}

/** The keys of the months' short names (translated when asked for, so they follow the language). */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((m) => `misc.month${m}`)

/** "12 Nov" for a yyyy-MM-dd date. */
export function shortDate(date: string): string {
  const [, m, d] = date.split('-').map(Number)
  return t('misc.shortDate', { day: String(d), month: t(MONTHS[m - 1]) })
}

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
