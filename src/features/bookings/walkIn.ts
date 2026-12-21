import type { Booking } from '../../api/types'

/**
 * A walk-in visit the salon added for this phone number, which this account was asked to rate ("How was your visit?").
 * The backend gives it no booking number; it is seen and rated only, never moved or cancelled, and it is in the past list only.
 */
export function isWalkInVisit(b: Pick<Booking, 'bookingNo'>): boolean {
  return !b.bookingNo
}
