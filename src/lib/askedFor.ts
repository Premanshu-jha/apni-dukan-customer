import type { BarberCard, Booking } from '../api/types'

/** Who stands on a salon's profile: its id, and which person it is (`person`; an older backend doesn't say). */
export interface Who {
  id: string
  person?: number
}

/**
 * The same human being: the same profile **and** the same `person`. A salon can put somebody else on a profile: one id, another number.
 * Where one side has no number (an older backend, a link) the id must do. The number itself says nothing; it is only kept and sent back.
 */
export function samePerson(a: Who | null | undefined, b: Who | null | undefined): boolean {
  return !!a && !!b && a.id === b.id && (a.person === undefined || b.person === undefined || a.person === b.person)
}

/** The number that stood beside the name she saw, to send with the id. */
export const personOf = (who: Who | null | undefined): { person?: number } => (who?.person === undefined ? {} : { person: who.person })

/**
 * Whether the one they chose can still be asked for. Whether somebody else will serve them is `barberChanged` alone, never a comparison
 * of ids. With the salon's list: only when they are in it.
 */
export function canStillAsk(b: Pick<Booking, 'barber' | 'requestedBarber' | 'barberChanged'>, list?: BarberCard[]): boolean {
  if (!b.requestedBarber) return false
  if (list) return list.some((x) => samePerson(x, b.requestedBarber))
  // No number yet: with that profile still, and changed all the same, it is somebody else's now
  return !(b.barberChanged === true && b.barber?.id === b.requestedBarber.id)
}
