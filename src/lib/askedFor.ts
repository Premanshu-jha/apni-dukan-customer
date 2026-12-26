import type { Booking } from '../api/types'

/**
 * Whether the one they chose can still be asked for by their id. Whether somebody else will serve them is `barberChanged` alone: when
 * the salon puts a new person on the same profile, `barber` and `requestedBarber` have one id and two names. That id is then the new
 * person's, so "with Lakshmi" can't be asked for with it.
 */
export function canStillAsk(b: Pick<Booking, 'barber' | 'requestedBarber' | 'barberChanged'>): boolean {
  return !!b.requestedBarber && !(b.barberChanged === true && b.barber?.id === b.requestedBarber.id)
}
