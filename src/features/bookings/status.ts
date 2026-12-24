import { compareTimes } from '../../lib/ist'
import type { Booking, BookingStatus } from '../../api/types'

/** The key of each status's words (translated where shown). */
export const statusKey: Record<BookingStatus, string> = {
  CONFIRMED: 'bookings.statusConfirmed',
  IN_SERVICE: 'bookings.statusInService',
  COMPLETED: 'bookings.statusCompleted',
  CANCELLED_BY_CUSTOMER: 'bookings.statusCancelledByCustomer',
  CANCELLED_BY_SALON: 'bookings.statusCancelledBySalon',
  NO_SHOW: 'bookings.statusNoShow',
}

/** She came late and the salon added her as a walk-in: the backend closes the booking as cancelled by the salon, with this code. */
export function cameLate(b: Pick<Booking, 'cancelReasonCode'>): boolean {
  return b.cancelReasonCode === 'CAME_LATE'
}

/** A booking's status as shown: its words' key and its colours. */
export function statusShown(b: Pick<Booking, 'status' | 'cancelReasonCode'>): { key: string; tone: string } {
  return cameLate(b) ? { key: 'bookings.statusCameLate', tone: statusTone.COMPLETED } : { key: statusKey[b.status], tone: statusTone[b.status] }
}

export const statusTone: Record<BookingStatus, string> = {
  CONFIRMED: 'bg-brand/15 text-link',
  IN_SERVICE: 'bg-good/15 text-good',
  COMPLETED: 'bg-raised text-muted',
  CANCELLED_BY_CUSTOMER: 'bg-raised text-muted',
  CANCELLED_BY_SALON: 'bg-bad/15 text-bad',
  NO_SHOW: 'bg-bad/15 text-bad',
}

/**
 * The earlier time an "earlier slot" message offers (`?earlier=` on the link it opens), as an ISO instant, or null if
 * there is none or it isn't a time (a hand-typed link).
 */
export function earlierOffer(value: string | null): string | null {
  if (!value) return null
  const t = Date.parse(value)
  return Number.isNaN(t) ? null : new Date(t).toISOString()
}

/** Whether instant a is before instant b (as moments: "…:00Z" and "…:00.000Z" are the same time). */
export function isEarlier(a: string, b: string): boolean {
  return compareTimes(a, b) < 0
}
