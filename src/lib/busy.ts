import type { BusyLevel, DayLoad, SalonLoad } from '../api/types'
import { t } from '../i18n'
import { dateOfIst, dayLabel, timeIst, todayIst } from './ist'

/** The colour of each level: green, amber, red (the same on cards and day buttons). */
export const BUSY_TONE: Record<BusyLevel, string> = {
  MANY: 'text-good',
  FILLING: 'text-warn',
  FULL: 'text-bad',
}

export const DOT_TONE: Record<BusyLevel, string> = {
  MANY: 'bg-good',
  FILLING: 'bg-warn',
  FULL: 'bg-bad',
}

/**
 * A level's dot: full is a hollow ring, so it differs by shape, not only by colour. On the selected day (deep blue) it
 * keeps its colour inside a white ring, so all three stay visible.
 */
export function dotClass(level: keyof typeof DOT_TONE, selected = false): string {
  const dot = level === 'FULL' ? 'border-[1.5px] border-bad' : DOT_TONE[level]
  return selected ? `${dot} ring-[1.5px] ring-brand-deep-ink` : dot
}

/** "Many free times" / "Filling fast" / "Full" (for a day button: "Full", not "Full today"). */
export function levelText(level: BusyLevel): string {
  return level === 'MANY' ? t('salon.busyMany') : level === 'FILLING' ? t('salon.busyFilling') : t('salon.busyFull')
}

/**
 * A salon card's busy label, as of `now`:
 * - today: "Many free times · Next free: 11:30 AM", "Filling fast · Next free: 5:30 PM",
 *   "Full today · Next free: Tomorrow 10:00 AM" (or "No free time this week")
 * - another day (today is over or closed): "Tomorrow: Many free times · Next free: 10:00 AM"
 * The day of the next free time is named only when it isn't the day the label is about.
 */
export function busyText(load: SalonLoad, now: Date = new Date()): { level: string; next: string } {
  const today = todayIst(now)
  const isToday = load.date === today
  const level = load.level === 'FULL' && isToday ? t('salon.busyFullToday') : levelText(load.level)
  const head = isToday ? level : t('salon.busyOnDay', { day: dayLabel(load.date, now), level })
  if (!load.nextFree) return { level: head, next: t('salon.busyNoneThisWeek') }
  const day = dateOfIst(load.nextFree)
  const when = day === load.date ? timeIst(load.nextFree) : `${dayLabel(day, now)} ${timeIst(load.nextFree)}`
  return { level: head, next: t('salon.busyNextFree', { when }) }
}

/** What a screen reader says for a day button: "Today, Full", "Fri 5 Dec, Can't be booked"; just the day without colours. */
export function dayWords(day: string, load: DayLoad | undefined): string | undefined {
  if (!load) return undefined
  return t('salon.busyDayLabel', { day, level: load.level === null ? t('salon.busyCantBook') : levelText(load.level) })
}
