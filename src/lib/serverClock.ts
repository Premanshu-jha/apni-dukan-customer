/**
 * The time as the server has it. A phone's own clock can be wrong (set by hand, or in the wrong time zone): 15 minutes fast and the
 * start code went away while the salon still waited; slow, and a cancel was called free when it was late. Every sign-in and refresh
 * brings an access token with the second it was made (`iat`), so how far this phone is off is known from the app's first call, and
 * again at least every 15 minutes of use. Not yet known (no internet since the app opened): the phone's own clock.
 *
 * For what a person is shown or offered by a time the server gave. How long something took, or was kept on the phone, is measured
 * on the phone's clock alone (Date.now()).
 */
let ahead = 0

/** The server's time now, in milliseconds. */
export const serverNow = (): number => Date.now() + ahead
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
