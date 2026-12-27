import { formatInTimeZone } from 'date-fns-tz'
import { language, t, wholeTimes } from '../i18n'
import { serverDate } from './serverClock'

/** Salons work in India time, whatever zone the phone is set to. */
export const IST = 'Asia/Kolkata'

/** Today's date in India as yyyy-MM-dd. */
export function todayIst(now: Date = serverDate()): string {
  return formatInTimeZone(now, IST, 'yyyy-MM-dd')
}

/** A yyyy-MM-dd date plus some days, as yyyy-MM-dd (calendar maths, no time zones involved). */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + days))
  return t.toISOString().slice(0, 10)
}

/** The next `count` dates starting today, in India. */
export function nextDates(count: number, now: Date = serverDate()): string[] {
  const start = todayIst(now)
  return Array.from({ length: count }, (_, i) => addDays(start, i))
}

/** "Today", "Tomorrow" or "Fri 7 Nov" for a yyyy-MM-dd date. */
export function dayLabel(date: string, now: Date = serverDate()): string {
  const today = todayIst(now)
  if (date === today) return t('misc.dayToday')
  if (date === addDays(today, 1)) return t('misc.dayTomorrow')
  const [y, m, d] = date.split('-').map(Number)
  const at = new Date(Date.UTC(y, m - 1, d, 6))
  return local(at, 'UTC', DAY) ?? formatInTimeZone(at, 'UTC', 'EEE d MMM')
}

const DAY: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }

/**
 * A date or time in the app's language (its own day and month names, digits 0-9); null in English, which keeps the
 * wording it always had.
 */
function local(at: Date, timeZone: string, options: Intl.DateTimeFormatOptions): string | null {
  const lang = language()
  if (lang === 'en') return null
  try {
    return new Intl.DateTimeFormat(`${lang}-IN-u-nu-latn`, { ...options, timeZone }).format(at)
  } catch {
    return null // a phone without this language's formats: as in English
  }
}

/** "4:30 PM" for an instant, in India time. */
export function timeIst(instant: string): string {
  // In another language: the same "4:30 PM" words as opening hours use (clock12), so one screen never mixes styles
  return language() === 'en' ? wholeTimes(formatInTimeZone(new Date(instant), IST, 'h:mm a'))
    : clock12(formatInTimeZone(new Date(instant), IST, 'HH:mm'))
}

/** "4:30 PM" for the moment `minutes` after an instant, in India time: when a booking starting then ends. */
export function endTimeIst(startAt: string, minutes: number): string {
  return timeIst(new Date(Date.parse(startAt) + minutes * 60_000).toISOString())
}

/** "Fri 7 Nov, 4:30 PM" for an instant, in India time. */
export function dateTimeIst(instant: string): string {
  const day = local(new Date(instant), IST, DAY)
  return `${day ?? formatInTimeZone(new Date(instant), IST, 'EEE d MMM')}, ${timeIst(instant)}`
}

/** "Fri 7 Nov" for an instant, in India time. */
export function dayIst(instant: string): string {
  return local(new Date(instant), IST, DAY) ?? formatInTimeZone(new Date(instant), IST, 'EEE d MMM')
}

/** "Tuesday, 29 December" for a yyyy-MM-dd date, in the app's language. */
export function longDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const at = new Date(Date.UTC(y, m - 1, d, 6))
  return local(at, 'UTC', { weekday: 'long', day: 'numeric', month: 'long' }) ?? formatInTimeZone(at, 'UTC', 'EEEE, d MMMM')
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/**
 * "7 Nov 2026" for a yyyy-MM-dd date (a day that isn't this week, such as when a request was resolved), in the
 * app's language with the app's own month words (the same on every phone, whatever its date formats; digits 0-9).
 * As the partner app's.
 */
export function fullDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  if (language() === 'en') {
    const at = new Date(Date.UTC(y, m - 1, d, 6))
    return at.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  }
  return `${t('misc.dayMonth', { day: d, month: t(`misc.monthShort${MONTHS[m - 1]}`) })} ${y}`
}

/** The yyyy-MM-dd date of an instant, in India time. */
export function dateOfIst(instant: string): string {
  return formatInTimeZone(new Date(instant), IST, 'yyyy-MM-dd')
}

/** Whether an instant is at least this many minutes away, to the millisecond (no rounding at the edge). */
export function isAtLeastMinutesAway(instant: string, minutes: number, now: Date = serverDate()): boolean {
  return new Date(instant).getTime() - now.getTime() >= minutes * 60_000
}

/** Minutes from now until an instant (negative once it has passed). */
export function minutesUntil(instant: string, now: Date = serverDate()): number {
  return Math.round((new Date(instant).getTime() - now.getTime()) / 60000)
}

/** The keys of the weekdays' short names (translated when asked for, so they follow the language). */
const WEEKDAYS = ['misc.weekdayMon', 'misc.weekdayTue', 'misc.weekdayWed', 'misc.weekdayThu', 'misc.weekdayFri', 'misc.weekdaySat', 'misc.weekdaySun']

/** "Mon" for the backend's weekday number (1 = Monday … 7 = Sunday). */
export function weekdayName(weekday: number): string {
  const key = WEEKDAYS.at(weekday - 1)
  return key ? t(key) : ''
}

/** "10:00" (24-hour, as the backend sends it) as "10:00 AM". */
export function clock12(hhmm: string): string {
  if (hhmm === '24:00') return t('misc.midnight')   // the end of the day: "12:00 AM" would read as its start
  const [h, m] = hhmm.split(':').map(Number)
  const h12 = h % 12 === 0 ? 12 : h % 12
  const time = `${h12}:${String(m).padStart(2, '0')}`
  return h >= 12 && h < 24 ? t('misc.clockPm', { time }) : t('misc.clockAm', { time })
}

/** "Good morning" before noon, "Good afternoon" until 5 PM, else "Good evening": by the clock in India. */
export function greeting(now: Date = serverDate()): string {
  const hour = Number(formatInTimeZone(now, IST, 'H'))
  if (hour >= 5 && hour < 12) return t('misc.greetingMorning')
  if (hour >= 12 && hour < 17) return t('misc.greetingAfternoon')
  return t('misc.greetingEvening')
}

/**
 * A time the backend sent (Instant.toString: 0, 3, 6 or 9 digits after the second) made the same length, so comparing
 * the text keeps time order: "10:00:00.120Z" is earlier than "10:00:00.120456Z" (Date.parse would drop the microseconds).
 */
export function timeKey(instant: string): string {
  const m = /^(.*T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?Z$/.exec(instant)
  return m ? `${m[1]}.${(m[2] ?? '').padEnd(9, '0')}Z` : instant
}

/** Two times the backend sent, in time order (for sort). */
export function compareTimes(a: string, b: string): number {
  const x = timeKey(a)
  const y = timeKey(b)
  return x < y ? -1 : x > y ? 1 : 0
}
