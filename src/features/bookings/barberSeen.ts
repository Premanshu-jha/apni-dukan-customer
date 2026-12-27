import type { Who } from '../../lib/askedFor'
import { storage } from '../../lib/storage'

/**
 * Which new barber this person was shown for a booking the salon changed, kept per account on the phone: when it is yet
 * another one later, the card says "again". (The backend says only that it changed, not how often.) The latest few
 * bookings: at most 2 are ahead at once.
 */
const key = (userId: string) => `ad.barberSeen.${userId}`
const KEEP = 5

type Seen = Array<{ booking: string; barber: string; again?: boolean }>

function read(userId: string): Seen {
  const saved = storage.getJson<unknown>(key(userId))
  return Array.isArray(saved) ? (saved as Seen).filter((s) => s && typeof s.booking === 'string' && typeof s.barber === 'string') : []
}

/** One key for one human being: a profile's first person is its id alone, as it was kept before there were numbers. */
export const seenAs = (who: Who): string => (who.person === undefined || who.person === 1 ? who.id : `${who.id}#${who.person}`)

/** The card is shown with this barber: true when an earlier change of this booking was shown with someone else. */
export function changedAgain(userId: string, booking: string, barber: string): boolean {
  const seen = read(userId)
  const before = seen.find((s) => s.booking === booking)
  if (before?.barber === barber) return before.again === true
  const again = before !== undefined
  storage.setJson(key(userId), [{ booking, barber, again }, ...seen.filter((s) => s.booking !== booking)].slice(0, KEEP))
  return again
}
