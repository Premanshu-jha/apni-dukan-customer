import type { MessageCard } from '../../api/cards'
import { designName, LINE_IDS, lineText, WITH_PHOTO, type CardInput, type CardLang, type LineId } from '../../cards'
import { isApp } from '../../lib/platform'
import { serviceName } from '../../lib/serviceName'

const birthday = (c: MessageCard) => c.kind === 'BIRTHDAY'

/** A line this app doesn't know yet (a newer server's) is said as "See you soon." or the plain birthday wish. */
function knownLine(c: MessageCard): LineId | null {
  if (!c.line) return null
  return (LINE_IDS as readonly string[]).includes(c.line) ? (c.line as LineId) : birthday(c) ? 'WARM' : 'SOON'
}

/** What the card is drawn from, in the reader's language; null when it can't be shown any more. */
export function cardInput(c: MessageCard, lang: CardLang): CardInput | null {
  if (!c.available || c.design === null) return null
  return {
    design: c.design,
    lang,
    salon: c.salon.name,
    area: [c.salon.area, c.salon.city].filter(Boolean).join(', '),
    line: knownLine(c),
    text: c.words,
    photo: WITH_PHOTO.has(designName(c.design)) ? c.photoUrl : null,
    services: c.services.map(serviceName),
    ai: c.madeWithAi,
    occasion: birthday(c) ? 'birthday' : 'visit',
  }
}

/** A reminder card's own words, as the title over it; null when it carries none. */
export function cardWords(c: MessageCard, lang: CardLang): string | null {
  const line = knownLine(c)
  return c.words || (line ? lineText(line, lang, c.services.map(serviceName)) : null)
}

export const SITE_NAME: Record<string, string> = {
  YOUTUBE: 'YouTube',
  INSTAGRAM: 'Instagram',
  FACEBOOK: 'Facebook',
  THREADS: 'Threads',
  X: 'X',
  SNAPCHAT: 'Snapchat',
  SHARECHAT: 'ShareChat',
  MOJ: 'Moj',
  PINTEREST: 'Pinterest',
  LINKEDIN: 'LinkedIn',
}

/** Opens the salon's video or page outside the app (its own app or the browser); Back comes back to this screen. */
export const outside = () => (isApp() ? {} : { target: '_blank', rel: 'noopener noreferrer' })
