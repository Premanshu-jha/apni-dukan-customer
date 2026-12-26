import { kmBetween } from '../../lib/salonCard'

/** Walking about while scrolling keeps the list; past this many metres a new one starts. */
const NEW_LIST_METRES = 200

interface Point {
  lat: number
  lng: number
}
let start: Point | null = null

/** The point the list starts from: kept, also over a visit to a salon's page, until they are really somewhere else. */
export function startingPoint(now: Point): Point {
  if (start === null || kmBetween(start, now) * 1000 > NEW_LIST_METRES) start = { lat: now.lat, lng: now.lng }
  return start
}

/** The card that was opened, and where on the screen it was: the list is put back there. Used once. */
interface Opened {
  id: string
  top: number
  at: number
}
/** Longer than this, coming back to Home starts at its top. */
const REMEMBERED_MS = 30 * 60_000
let opened: Opened | null = null

const cardOf = (id: string) => document.querySelector<HTMLElement>(`a[data-salon="${CSS.escape(id)}"]`)

export function rememberCard(id: string): void {
  const top = cardOf(id)?.getBoundingClientRect().top
  opened = top === undefined ? null : { id, top, at: Date.now() }
}
/** A booking was made: Home then opens at its top, where that booking is. */
export function forgetCard(): void {
  opened = null
}
/** Puts the opened card back where it was on the screen. */
export function backToCard(): void {
  const to = opened
  opened = null
  if (!to || Date.now() - to.at > REMEMBERED_MS) return
  const card = cardOf(to.id)
  if (!card) return
  const put = () => window.scrollBy(0, card.getBoundingClientRect().top - to.top)
  put()
  card.focus({ preventScroll: true })
  // The phone's Back: the browser puts its own remembered place after this one, from before the page was drawn whole. Once more then
  requestAnimationFrame(() => requestAnimationFrame(put))
}
