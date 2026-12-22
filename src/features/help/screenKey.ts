/** The backend's screen key (TicketService.ABOUT): anything else is never sent. */
const SCREEN_KEY = /^[a-z0-9][a-z0-9/:_.-]{0,59}$/

/** A screen key the backend takes; null for anything else (a hand-made link, an old app's value). */
export function validKey(key: string | null | undefined): string | null {
  return key && SCREEN_KEY.test(key) ? key : null
}

/**
 * The screen a page is, as the backend keeps it (`about`): its path in lowercase without the leading slash, ids as
 * ":id" ("/bookings/0b5f…" → "bookings/:id": a UUID, or anything all digits such as a phone number, or over 12
 * characters), at most 60 characters; null for none or the help pages. An item's short code (letters and digits, 4 to
 * 12, like a booking's SB7K3Q9X) stays, so support sees which one: a screen that knows its item passes it itself.
 */
export function screenKey(path: string | null | undefined): string | null {
  if (!path) return null
  const bare = path.split(/[?#]/)[0].replace(/^\/+|\/+$/g, '').toLowerCase()
  if (!bare || bare === 'help' || bare.startsWith('help/')) return null
  const key = bare
    .split('/')
    .map((part) =>
      /\d/.test(part) && (/^\d+$/.test(part) || part.includes('-') || part.length > 12 || part.length < 4)
        ? ':id'
        : part.replace(/[^a-z0-9_.-]/g, ''),
    )
    .filter(Boolean)
    .join('/')
    .slice(0, 60)
  return validKey(key)
}
