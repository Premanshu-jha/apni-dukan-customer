/* Which cards and which ready lines fit which salon, and what is drawn when a photo can't be. */
import { CARD_WORDS } from './words'
import { DESIGN, type CardInput, type CardLang, type CardSalonKind, type DesignName, type DrawnName, type LineId, type Occasion } from './types'

/**
 * The card kind of a salon from the app's own category and level. A spa stays a spa; a salon of a higher level than
 * the neighbourhood one reads as premium; "other" reads as unisex.
 */
export function cardKindFor(category: string | null | undefined, level?: string | null): CardSalonKind {
  if (category === 'SPA_WELLNESS') return 'spa'
  if (level && level !== 'NEIGHBOURHOOD') return 'premium'
  if (category === 'MENS_SALON') return 'men'
  if (category === 'BEAUTY_PARLOUR') return 'parlour'
  return 'unisex'
}

/** The designs offered, the first one being the salon's first card. A spa never gets the chair or the barber pole. */
export const DESIGNS: Record<CardSalonKind, Record<Exclude<Occasion, 'new'>, readonly DrawnName[]>> = {
  men: { visit: ['poster', 'chair', 'quiet', 'arch'], birthday: ['poles', 'marigold', 'gold', 'vanity'] },
  parlour: { visit: ['arch', 'mirror', 'quiet', 'poster'], birthday: ['vanity', 'marigold', 'gold', 'poles'] },
  premium: { visit: ['quiet', 'mirror', 'poster', 'arch'], birthday: ['gold', 'marigold', 'vanity', 'poles'] },
  unisex: { visit: ['quiet', 'chair', 'mirror', 'arch', 'poster'], birthday: ['marigold', 'gold', 'vanity', 'poles'] },
  spa: { visit: ['quiet', 'mirror', 'arch'], birthday: ['gold', 'marigold', 'vanity'] },
}

/** Designs that show the salon's photo. */
export const WITH_PHOTO: ReadonlySet<DesignName> = new Set(['own', 'poster', 'arch', 'quiet', 'vanity', 'salon'])
/** The drawn card that stands in for a photo card when there is no photo to show. */
const DRAWN_INSTEAD: Partial<Record<DesignName, DrawnName>> = { poster: 'chair', arch: 'mirror', quiet: 'mirror', vanity: 'marigold' }

export const BIRTHDAY: ReadonlySet<DesignName> = new Set(['marigold', 'vanity', 'poles', 'gold'])

export function designName(design: number): DesignName {
  return (Object.keys(DESIGN) as DesignName[]).find((n) => DESIGN[n] === design) ?? 'mirror'
}

/** The design really drawn: the one asked for, or the drawn card when it needs a photo and has none. */
export function drawnDesign(input: Pick<CardInput, 'design' | 'occasion'>, hasPhoto: boolean): DesignName {
  const name = designName(input.design)
  if (hasPhoto || !WITH_PHOTO.has(name)) return name
  // "My salon" without its photo still stands: the salon's first letter is in the photo's place
  if (name === 'salon') return name
  if (name === 'own') return input.occasion === 'birthday' ? 'marigold' : input.occasion === 'new' ? 'salon' : 'mirror'
  return DRAWN_INSTEAD[name] ?? 'mirror'
}

const VISIT_LINES: Record<CardSalonKind, readonly LineId[]> = {
  men: ['CHAIR', 'SOON', 'FRESH'],
  parlour: ['SERVICES', 'FRESH', 'APPOINT', 'BRIDAL'],
  premium: ['FRESH', 'SOON', 'APPOINT'],
  unisex: ['FRESH', 'SOON', 'CHAIR'],
  spa: ['RELAX', 'SOON', 'APPOINT'],
}
const BIRTHDAY_LINES: readonly LineId[] = ['WARM', 'YEAR']

/**
 * The ready lines offered, the first one picked at the start. The services line needs at least two services (with
 * fewer it is left out, so "Time for a fresh look?" comes first); the bridal line only for a salon that does bridal.
 */
export function linesFor(kind: CardSalonKind, occasion: Occasion, salon: { services?: number; bridal?: boolean } = {}): LineId[] {
  if (occasion === 'birthday') return [...BIRTHDAY_LINES]
  if (occasion === 'new') return ['NEW_HERE', 'BOOK_FIRST']
  return VISIT_LINES[kind].filter((l) => (l !== 'SERVICES' || (salon.services ?? 0) >= 2) && (l !== 'BRIDAL' || salon.bridal === true))
}

/** The line a design starts with: the premium card carries none, the gold and candle cards wish the year ahead. */
export function defaultLine(design: DrawnName, kind: CardSalonKind, salon: { services?: number; bridal?: boolean } = {}): LineId | null {
  if (design === 'quiet' || design === 'prices') return null
  if (design === 'salon') return 'NEW_HERE'
  if (BIRTHDAY.has(design)) return design === 'gold' || design === 'poles' ? 'YEAR' : 'WARM'
  if (design === 'mirror') return kind === 'spa' ? 'RELAX' : 'FRESH'
  return linesFor(kind, 'visit', salon)[0]
}

/* A service name inside a sentence: "Hair spa" reads "hair spa" after the first one; "BB Glow" stays as it is */
const inSentence = (name: string, first: boolean) => (!first && /^\p{Lu}[^\p{Lu}]*$/u.test(name) ? name.toLowerCase() : name)

/** A ready line in the reader's language. The services line without two services becomes "Time for a fresh look?". */
export function lineText(line: LineId, lang: CardLang, services: readonly string[] = []): string {
  const words = CARD_WORDS[lang] ?? CARD_WORDS.en
  if (line !== 'SERVICES') return words[line] ?? ''
  const names = services.map((s) => s.trim()).filter(Boolean).slice(0, 3)
  if (names.length < 2) return words.FRESH
  const list = names.map((n, i) => inSentence(n, i === 0)).map((n) => (n.length <= 14 ? n.replace(/ /g, '\u00a0') : n)).join(', ')
  return words.SERVICES.replace('{services}', () => list)
}

/** The words on a card: the owner's own, or the ready line. The premium card never carries any. */
export function cardLine(input: CardInput, drawn: DesignName): string {
  if (drawn === 'quiet' || drawn === 'own' || drawn === 'prices') return ''
  const own = input.text?.trim()
  if (own) return own
  // A drawn card standing in for the premium card, which has no words, says "See you soon."
  const line = input.line ?? (drawn === 'salon' && input.occasion === 'new' ? 'NEW_HERE' : drawn !== designName(input.design) ? (BIRTHDAY.has(drawn) ? 'WARM' : 'SOON') : null)
  return line ? lineText(line, input.lang, input.services) : ''
}
