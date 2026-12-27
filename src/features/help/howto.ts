import { inEnglish } from '../../i18n'

/**
 * Need help's short answers (src/i18n/<lang>/howto.json: `<id>Q` the question, `<id>A` the answer), in the order a
 * first-time customer meets them. Each has "Take me there": the screen where it is done, or `write` for the chat.
 * The numbers in the answers are the backend's rules (BookingService): free to cancel until 1 hour before the start
 * and for 10 minutes after booking; 3 missed or late-cancelled bookings within 60 days pause online booking for 30
 * days; at most 2 upcoming bookings; "I can't find the salon" from 30 minutes before the start; after the salon's change of person
 * cancelling is free until the start; no moving within the last hour; ratings open for 14 days after a visit.
 */
export interface HowTo {
  id: string
  /**
   * Where "Take me there" goes; 'write' opens the chat with support (with its topic or first words, if it has them).
   */
  to: string | 'write'
  /** For 'write': what the chat is about, and the words it starts with (an i18n key) unless they typed some already. */
  topic?: 'BOOKING'
  textKey?: string
  /** The button's words (an i18n key), when not "Take me there". */
  buttonKey?: string
  /** Has extra search words (`howto.<id>K`), not shown. */
  searchWords?: boolean
}

export const HOWTOS: readonly HowTo[] = [
  // What stops people first: a code that doesn't come, the email, a salon that let them down
  { id: 'smsCode', to: '/contact', searchWords: true },
  { id: 'emailCode', to: '/verify-email', buttonKey: 'howto.verifyEmail' },
  { id: 'whyEmail', to: '/verify-email', buttonKey: 'howto.verifyEmail' },
  { id: 'salonProblem', to: 'write' },
  { id: 'runningLate', to: '/bookings' },
  { id: 'door', to: '/bookings' },
  { id: 'booking', to: '/' },
  { id: 'services', to: '/' },
  { id: 'woman', to: '/' },
  { id: 'free', to: '/' },
  { id: 'code', to: '/bookings' },
  { id: 'pay', to: '/bookings' },
  { id: 'move', to: '/bookings' },
  { id: 'changed', to: '/bookings' },
  { id: 'freeCancel', to: '/bookings' },
  // A booking marked missed by mistake is put right by support: the chat, and which booking
  { id: 'missed', to: 'write', topic: 'BOOKING' },
  { id: 'missedCount', to: 'write' },
  { id: 'earlier', to: '/bookings' },
  { id: 'comeBack', to: '/profile#messages' },
  { id: 'offers', to: '/profile#messages' },
  { id: 'places', to: '/places' },
  { id: 'nearOther', to: '/places' },
  { id: 'ratings', to: '/bookings' },
  { id: 'notifications', to: '/profile#messages' },
  { id: 'phoneEmail', to: '/profile' },
  { id: 'language', to: '/profile#language' },
  { id: 'chatLate', to: 'write' },
  { id: 'delete', to: '/profile/delete' },
  { id: 'noSalons', to: 'write', textKey: 'salon.addSalonsHelpAbout', buttonKey: 'howto.tellUs' },
]

/** Folded for matching: lower case, accents and look-alike forms made plain, spaces squeezed. */
function fold(text: string): string {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

/**
 * The answers matching what was typed, in their order: every word typed must appear in the question or the answer,
 * in the language shown or in English (someone reading Hindi may type "cancel"). Nothing typed: all of them.
 */
export function searchHowTos(query: string, t: (key: string) => string, list: readonly HowTo[] = HOWTOS): HowTo[] {
  const words = fold(query).split(' ').filter(Boolean)
  if (words.length === 0) return [...list]
  return list.filter((h) => {
    // An answer's extra search words (`<id>K`, e.g. "OTP"): found by them without showing them in the answer
    const extra = h.searchWords ? [t(`howto.${h.id}K`), inEnglish(`howto.${h.id}K`)] : []
    const text = fold(
      [t(`howto.${h.id}Q`), t(`howto.${h.id}A`), inEnglish(`howto.${h.id}Q`), inEnglish(`howto.${h.id}A`), ...extra].join(' '),
    )
    return words.every((w) => text.includes(w))
  })
}
