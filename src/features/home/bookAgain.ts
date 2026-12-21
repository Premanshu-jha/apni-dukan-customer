import type { Booking } from '../../api/types'

/**
 * The salon and services of a booking, as a link that opens that salon with those services already ticked, and the
 * barber they asked for then (if they did) already chosen.
 */
export function bookAgainLink(b: Pick<Booking, 'salonId' | 'services' | 'requestedBarber'>): string {
  const ids = b.services.map((s) => s.serviceId).join(',')
  const barber = ids && b.requestedBarber ? `&barber=${encodeURIComponent(b.requestedBarber.id)}` : ''
  return `/salons/${encodeURIComponent(b.salonId)}${ids ? `?services=${encodeURIComponent(ids)}${barber}` : ''}`
}

/** His name goes beside the link (never in an address), to say so if he can't be booked there any more. */
export function bookAgainState(b: Pick<Booking, 'requestedBarber'>): { barberName?: string } {
  return b.requestedBarber ? { barberName: b.requestedBarber.name } : {}
}
