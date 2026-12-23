import type { AdPrice, AdView } from '../../api/featured'
import { designName, DESIGN, LINE_IDS, lineText, WITH_PHOTO, type CardInput, type CardLang, type LineId } from '../../cards'
import { todayIst } from '../../lib/ist'
import { rupees } from '../../lib/money'
import { serviceName } from '../../lib/serviceName'
import { seenCounter } from '../../lib/seenCounter'
import { featuredApi } from '../../api/featured'

/** A line this app doesn't know yet (a newer server's) is said as "New here? Come and see us." */
function knownLine(line: string | null): LineId | null {
  if (!line) return null
  return (LINE_IDS as readonly string[]).includes(line) ? (line as LineId) : 'NEW_HERE'
}

/** Only the usual price is drawn: a reduced one would have to stand beside its 30-day lowest, and a picture goes stale. */
const price = (p: AdPrice) => ({ name: serviceName(p.name), price: rupees(p.pricePaise, p.priceIsFrom), from: p.priceIsFrom, icon: p.icon })

export function adCardInput(ad: AdView, lang: CardLang): CardInput {
  // "Our prices" with no price left: "My salon" is drawn instead, never an empty price list
  const design = ad.design === DESIGN.prices && !ad.prices?.length ? DESIGN.salon : ad.design
  return {
    design,
    lang,
    salon: ad.salon.name,
    area: [ad.salon.area, ad.salon.city].filter(Boolean).join(', '),
    line: knownLine(ad.line) ?? (design === ad.design ? null : 'NEW_HERE'),
    text: ad.words,
    photo: WITH_PHOTO.has(designName(design)) ? ad.photoUrl : null,
    services: [],
    ai: ad.madeWithAi,
    occasion: 'new',
    salonKind: ad.salonKind.toLowerCase() as CardInput['salonKind'],
    prices: (ad.prices ?? []).map(price),
  }
}

/** The picture that leaves the app says the day of its prices: it stays in chats after they change. */
export function sharedCard(input: CardInput, ad: AdView, pricesOn: (date: string) => string): CardInput {
  return ad.pricesOn ? { ...input, note: pricesOn(ad.pricesOn) } : input
}

/** The words beside the small picture: the salon's own, its line, or "Our prices". Null: the picture says it all. */
export function adWords(ad: AdView, lang: CardLang, ourPrices: string): string | null {
  if (ad.design === DESIGN.prices && ad.prices?.length) return ourPrices
  if (ad.words) return ad.words
  const line = knownLine(ad.line)
  return line ? lineText(line, lang, []) : null
}

const counter = seenCounter((batch) => featuredApi.seen(batch), () => todayIst())
export const adSeen = counter.seen
export const forgetAdSeen = counter.forget
