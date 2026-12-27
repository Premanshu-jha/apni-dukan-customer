import { create } from 'zustand'
import type { ChatTopic } from '../../api/chat'
import type { Booking } from '../../api/types'
import { storage } from '../../lib/storage'
import type { WaitingMessage } from './outbox'
import { asks, type Spot } from './tellMe'

/** What the app knows of a picked visit, to show it above the words and in the message while it waits. */
export interface PickedVisit {
  bookingId: string
  salonName: string
  startsAt: string
  services: string[]
  photoUrl: string | null
}

export interface ChatDraft {
  text: string
  topic: ChatTopic | null
  visit: PickedVisit | null
  /** The screen Help was opened from (a key), sent once with the next message */
  about: string | null
  /** The words hold "Tell me when one opens" for this place (./tellMe), as the app wrote them */
  tellMe: (Spot & { words: string }) | null
}

export const pickedVisit = (b: Booking): PickedVisit => ({
  bookingId: b.id,
  salonName: b.salonName,
  startsAt: b.startsAt,
  services: b.services.map((s) => s.name),
  photoUrl: b.salonPhotoUrl ?? null,
})

const EMPTY: ChatDraft = { text: '', topic: null, visit: null, about: null, tellMe: null }
export const draftKey = (userId: string) => `ad.chatDraft.${userId}`

/**
 * Words typed in the older "Write to us" and "My requests" and never sent (kept per person on this phone before the
 * chat): they come along into the chat's box once, so the update loses nothing.
 */
function olderWords(userId: string): string {
  const found: string[] = []
  const help = storage.getJson<{ message?: unknown }>(`ad.helpDraft.${userId}`)
  if (typeof help?.message === 'string' && help.message.trim()) found.push(help.message.trim())
  try {
    const mine = `ad.requestDraft.${userId}.`
    const keys = Object.keys(window.localStorage).filter((k) => k.startsWith(mine))
    for (const k of keys) {
      const words = storage.getJson<unknown>(k)
      if (typeof words === 'string' && words.trim()) found.push(words.trim())
      storage.remove(k)
    }
  } catch {
    /* storage blocked: nothing was kept */
  }
  storage.remove(`ad.helpDraft.${userId}`)
  storage.remove(`ad.helpNext.${userId}`)
  return found.join('\n\n')
}

interface DraftState {
  userId: string | null
  draft: ChatDraft
  /** This person's draft, read from the phone the first time. */
  open: (userId: string) => void
  change: (patch: Partial<ChatDraft>) => void
  clear: () => void
}

export const useChatDraft = create<DraftState>((set, get) => ({
  userId: null,
  draft: EMPTY,
  open: (userId) => {
    if (get().userId === userId) return
    const saved = { ...EMPTY, ...(storage.getJson<Partial<ChatDraft>>(draftKey(userId)) ?? {}) }
    const older = olderWords(userId)
    set({ userId, draft: older ? { ...saved, text: [saved.text, older].filter(Boolean).join('\n\n') } : saved })
    if (older) get().change({})
  },
  change: (patch) => {
    const { userId } = get()
    const draft = { ...get().draft, ...patch }
    // Everything deleted: whatever is typed next isn't that request any more
    if (draft.tellMe && draft.text.trim() === '') Object.assign(draft, { tellMe: null, about: null })
    set({ draft })
    if (!userId) return
    if (draft.text || draft.topic || draft.visit) storage.setJson(draftKey(userId), draft)
    else storage.remove(draftKey(userId))
  },
  clear: () => get().change(EMPTY),
}))

/**
 * What of the draft goes with a message. `withWords` false: a voice message, sent before the words in the box, which stay. The request to
 * be told goes only with its own words; untouched and alone they need no answer from our team (`readyWords`).
 */
export function outgoing(draft: ChatDraft, withWords: boolean, files: number): Pick<WaitingMessage, 'text' | 'topic' | 'visit' | 'about' | 'tellMe' | 'readyWords'> {
  const { topic, visit } = draft
  const text = draft.text.trim()
  const ask = asks(draft) ? draft.tellMe : null
  const about = draft.tellMe && !(ask && withWords) ? null : draft.about
  if (!withWords) return { text: '', topic, visit, about, tellMe: null, readyWords: false }
  return { text, topic, visit, about, tellMe: ask && { lat: ask.lat, lng: ask.lng }, readyWords: ask !== null && files === 0 && text === ask.words.trim() }
}

/** A recording not sent yet: its length and name (its sound is in ./blobs under `voice:<user>`). */
export const voiceKey = (userId: string) => `ad.chatVoice.${userId}`

/** Signed out: nothing typed or recorded stays on a shared phone. */
export function forgetChatDrafts() {
  useChatDraft.setState({ userId: null, draft: EMPTY })
  try {
    Object.keys(window.localStorage)
      .filter((k) => ['ad.chatDraft.', 'ad.chatVoice.', 'ad.chatOut.', 'ad.helpDraft.', 'ad.helpNext.', 'ad.requestDraft.', 'ad.helpSeen.', 'ad.tellMe.'].some((p) => k.startsWith(p)))
      .forEach((k) => window.localStorage.removeItem(k))
  } catch {
    /* storage blocked: nothing was kept */
  }
}
