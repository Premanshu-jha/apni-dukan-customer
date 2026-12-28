/**
 * The time as the server has it. A phone's own clock can be wrong (set by hand, or in the wrong time zone): 15 minutes fast and the
 * start code went away while the salon still waited; slow, and a cancel was called free when it was late. Every sign-in and refresh
 * brings an access token with the second it was made (`iat`), so how far this phone is off is known from the app's first call, and
 * again at least every 15 minutes of use. Not yet known (no internet since the app opened): the phone's own clock.
 *
 * The phone's clock can also be changed while the app is open. The browser has a second one that only counts on and can't be set
 * (performance.now()): once the two have moved apart by more than a minute since the last token, what was known may no longer hold. It
 * may stand still while the phone sleeps, so ahead can also mean "asleep"; back can't. A new token is asked for (api/clockWatch.ts) only
 * where the time may really be wrong: put back, or ahead on a phone whose clock was wrong. A right phone that slept is still right.
 * Until the token comes (or while it can't): put back, the time is counted on from the last token, as no time runs backwards; and
 * whether a cancel is late goes by the later of what the time can be (latestNow), so it is never called free when it isn't.
 *
 * For what a person is shown or offered by a time the server gave. How long something took, or was kept on the phone, is measured
 * on the phone's clock alone (Date.now()).
 */
let ahead = 0
/** How far apart the phone's two clocks stood when the last token came; null: no token yet, nothing is known */
let apart: number | null = null
const MOVED_MS = 60_000
const told = new Set<() => void>()

/** The phone's clock against the one that can't be set, since the last token: ahead (put forward, or asleep), or back (negative). */
const moved = (): number => {
  const by = apart === null ? 0 : Date.now() - performance.now() - apart
  return Math.abs(by) > MOVED_MS ? by : 0
}
/** What was known of this phone's clock may no longer hold. */
export const clockMoved = (): boolean => moved() !== 0
/** ...and only the server can say what time it is: not for a right phone that was merely asleep. */
export const clockUnsure = (): boolean => moved() < 0 || (moved() > 0 && Math.abs(ahead) > MOVED_MS)

/** The server's time now, in milliseconds. */
export const serverNow = (): number => Date.now() + ahead - Math.min(0, moved())
/** The latest it can be: for "is it too late", while the phone's clock has moved and the server hasn't been asked yet. */
export const latestNow = (): number => (clockMoved() ? Math.max(serverNow(), Date.now()) : serverNow())
export const serverDate = (): Date => new Date(serverNow())
/** A moment noted on this phone's clock (when a list was read), as the server's. */
export const onServerClock = (phoneMs: number): number => phoneMs + ahead

/**
 * An answer with a new access token came: asked for at `sentAt`, here at `receivedAt`, both on this phone's clock. The token was made
 * somewhere between the two, so a slow answer is never taken for a wrong clock; past that, the smallest correction that fits.
 */
export function readServerClock(accessToken: unknown, sentAt: number, receivedAt: number): void {
  const second = issuedAt(accessToken)
  if (second === null) return
  const least = second * 1000 - receivedAt
  const most = second * 1000 + 999 - sentAt   // iat has no milliseconds
  ahead = least > 0 ? least : most < 0 ? most : 0
  apart = receivedAt - performance.now()
  told.forEach((fn) => fn())
}

/** Calls `fn` each time the server's time was read again; returns how to stop. */
export function onClockRead(fn: () => void): () => void {
  told.add(fn)
  return () => void told.delete(fn)
}

function issuedAt(token: unknown): number | null {
  if (typeof token !== 'string') return null
  try {
    const { iat } = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { iat?: unknown }
    return typeof iat === 'number' && iat > 0 ? iat : null
  } catch {
    return null
  }
}
