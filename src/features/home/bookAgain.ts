import type { Booking } from '../../api/types'
import { canStillAsk, personOf } from '../../lib/askedFor'

type Asked = Pick<Booking, 'barber' | 'requestedBarber' | 'barberChanged' | 'choseWoman'>

/**
 * The salon and services of a booking, as a link that opens that salon with those services already ticked, and the
 * barber they asked for then (if they did) already chosen.
 */
export function bookAgainLink(b: Pick<Booking, 'salonId' | 'services'> & Asked): string {
  const ids = b.services.map((s) => s.serviceId).join(',')
  const barber = ids && canStillAsk(b) ? `&barber=${encodeURIComponent(b.requestedBarber!.id)}` : ''
  return `/salons/${encodeURIComponent(b.salonId)}${ids ? `?services=${encodeURIComponent(ids)}${barber}` : ''}`
}

/**
 * His name goes beside the link (never in an address), to say so if he can't be booked there any more; and whether a woman was chosen:
 * that profile may be somebody else's since.
 */
export function bookAgainState(b: Asked): { barberName?: string; woman?: boolean; person?: number } {
  return canStillAsk(b) ? { barberName: b.requestedBarber!.name, ...(b.choseWoman ? { woman: true } : {}), ...personOf(b.requestedBarber) } : {}
}
