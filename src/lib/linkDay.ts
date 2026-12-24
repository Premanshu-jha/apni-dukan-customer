/**
 * The day a salon's "free times" link names (/salons/<id>?day=2026-12-29). Not checked by the backend: anything that
 * isn't a real date is ignored.
 */
import { addDays } from './ist'

export function dayParam(raw: unknown): string | null {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null
  try {
    return addDays(raw, 0) === raw ? raw : null
  } catch {
    return null
  }
}

/** What "Pick a time" is told when it was opened from such a link. */
export interface LinkDayState {
  asked: string
  /** They signed in or installed on the way: "You're in." */
  joined?: boolean
}
