import { metresBetween, round3 } from '../../lib/addressPin'
import type { ChatEvent } from '../../api/chat'
import { serverNow } from '../../lib/serverClock'
import { storage } from '../../lib/storage'
import type { ChatDraft } from './draft'

/**
 * "Tell me when one opens": asked in the chat, where our team writes back. Its screen key is what they know such a message by; the app
 * keeps where it was asked from, so that the button can say that she has asked (only once the server has the message).
 */
export const TELL_ME = 'salons/tell-me'

/** Where she was looking, as rounded as it is sent (about 100 m). */
export interface Spot {
  lat: number
  lng: number
}
interface Asked extends Spot {
  /** Her message: under it stands what we promised */
  seq: number
  /** The request it is on ("CLZ-1042"), and when: how it ends */
  number: string
  at: string
}

/** Goes at sign-out with the chat's drafts (./draft): where somebody lives doesn't stay on a shared phone */
const key = (userId: string) => `ad.tellMe.${userId}`
/** Two places this near are one area: asked once for both. */
const SAME_AREA_METRES = 5_000
const KEPT = 20
/** Our team keeps a request at most 12 months (the server's TellMeRetentionJob): then it has ended here too. */
const ENDS_AFTER_MS = 365 * 86_400_000

function all(userId: string | undefined): Asked[] {
  const kept = userId ? storage.getJson<Asked[]>(key(userId)) : null
  return Array.isArray(kept) ? kept.filter((a) => serverNow() - Date.parse(a.at) < ENDS_AFTER_MS) : []
}

export const sameArea = (a: Spot, b: Spot): boolean => metresBetween(a, b) <= SAME_AREA_METRES
export const hasAsked = (userId: string | undefined, spot: Spot): boolean => all(userId).some((a) => sameArea(a, spot))
export const isAsk = (userId: string, seq: number | undefined): boolean => all(userId).some((a) => a.seq === seq)

export function markAsked(userId: string, spot: Spot, message: { seq: number; requestNumber: string; at: string }): void {
  storage.setJson(key(userId), [...all(userId), { lat: spot.lat, lng: spot.lng, seq: message.seq, number: message.requestNumber, at: message.at }].slice(-KEPT))
}

/** The chat says this request is solved (she was told, or it ended by itself), and not opened again since. */
export function isOver(events: ChatEvent[], number: string): boolean {
  return events.filter((e) => e.number === number && e.type !== 'NEW_REQUEST').reduce<ChatEvent | null>((last, e) => (last && last.id > e.id ? last : e), null)?.type === 'SOLVED'
}

/** The chat was read: what is over isn't waited for any more, so the list offers "Tell me when one opens near me" again. */
export function forgetOver(userId: string, events: ChatEvent[]): void {
  const now = all(userId)
  const left = now.filter((a) => !isOver(events, a.number))
  if (left.length < now.length) storage.setJson(key(userId), left)
}

const plain = (s: string) => s.replace(/\s+/g, ' ').trim()
/** What the app wrote asks, without the place under it or its full stop. */
const asking = (words: string) => plain(words.split('\n')[0]).replace(/[.।]$/, '')

/** The box still asks to be told: it holds the app's own words. Written over with something else it is an ordinary message. */
export const asks = (draft: Pick<ChatDraft, 'text' | 'tellMe'>): boolean => draft.tellMe !== null && plain(draft.text).includes(asking(draft.tellMe.words))

/** A place stands in these words, as the app writes one ("Location: 28.627, 77.372"). */
export const holdsPlace = (text: string): boolean => /-?\d{1,2}\.\d{3}, -?\d{1,3}\.\d{3}/.test(text)

export const spotText = (s: Spot): string => `${s.lat.toFixed(3)},${s.lng.toFixed(3)}`
/** From a link; null for anything that isn't a point. */
export function readSpot(text: string | null): Spot | null {
  const m = /^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/.exec(text ?? '')
  return m ? { lat: round3(Number(m[1])), lng: round3(Number(m[2])) } : null
}

/**
 * The draft with this request in it. What was typed before and never sent is never lost: the request goes under it, with the visit
 * it was about. Opened again for the same area it is as she left it; for another one, words she didn't touch are replaced.
 */
export function askIn(draft: ChatDraft, spot: Spot, words: string): Partial<ChatDraft> {
  const typed = draft.text.trim() !== ''
  if (typed && draft.tellMe && asks(draft) && sameArea(draft.tellMe, spot)) return { about: TELL_ME }
  const keep = typed && draft.text !== draft.tellMe?.words
  return {
    text: keep ? `${draft.text.trimEnd()}\n\n${words}` : words,
    topic: keep ? draft.topic : null,
    visit: keep ? draft.visit : null,
    about: TELL_ME,
    tellMe: { ...spot, words },
  }
}
