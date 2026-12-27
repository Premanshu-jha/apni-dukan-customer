import type { BusyLevel, DayLoad } from '../api/types'
import { t } from '../i18n'

/** The colour of each level: green, amber, red. */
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

/** What a screen reader says for a day button: "Today, Full", "Fri 5 Dec, Can't be booked"; just the day without colours. */
export function dayWords(day: string, load: DayLoad | undefined): string | undefined {
  if (!load) return undefined
  return t('salon.busyDayLabel', { day, level: load.level === null ? t('salon.busyCantBook') : levelText(load.level) })
}
