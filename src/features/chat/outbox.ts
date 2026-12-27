import type { QueryClient } from '@tanstack/react-query'
import { create } from 'zustand'
import { chatApi, chatKeys, withPage, type Chat, type ChatTopic } from '../../api/chat'
import { ApiError, isApiError, messageOf } from '../../api/errors'
import { ticketFiles, type TicketFile } from '../../api/ticketFiles'
import { storage } from '../../lib/storage'
import { useSession } from '../../store/session'
import { dropAllBlobs, dropBlob, readBlob } from './blobs'
import type { PickedVisit } from './draft'
import { markAsked, type Spot } from './tellMe'
import { serverDate } from '../../lib/serverClock'

export type FileKind = 'photo' | 'video' | 'voice' | 'pdf' | 'file'

/** A file of a message still to go: its bytes are in ./blobs under `key` until the message is sent. */
export interface WaitingFile {
  key: string
  kind: FileKind
  name: string
  /** As the phone named it: what a video is sent up with */
  type: string
  size: number
  /** How long a voice message is */
  seconds?: number
  /** Sent up already: its id, and when (one not sent with a message is deleted by the backend after a day) */
  id?: string
  upAt?: number
  /** A video already in storage whose last check failed: only that is done again */
  arrived?: string
}

/**
 * A message on its way: `waiting` (its turn, or the internet's, hasn't come), `sending`, or `failed` ("Not sent", with
 * Send again and Delete). Its id is the one the backend keeps, so however often it is tried it is one message.
 */
export interface WaitingMessage {
  id: string
  text: string
  topic: ChatTopic | null
  visit: PickedVisit | null
  about: string | null
  /** It asks to be told when a salon opens near here (./tellMe) */
  tellMe?: Spot | null
  /** ...in the app's own words and nothing else: it needs no answer */
  readyWords?: boolean
  files: WaitingFile[]
  at: string
  status: 'waiting' | 'sending' | 'failed'
  /** 0..1 while a video goes up */
  progress?: number
  error?: string | null
  /** Failed for want of a connection: goes again by itself when there is one */
  offline?: boolean
}

const KEY = (userId: string) => `ad.chatOut.${userId}`
/** The backend deletes a file not sent within a day; one this old is sent up again. */
const UP_FOR_MS = 23 * 3_600_000
/** A short problem (no answer, a busy server) is tried again after these, then the message says "Not sent". */
const TRY_AGAIN_MS = [2_000, 6_000, 15_000]

interface Outbox {
  userId: string | null
  list: WaitingMessage[]
}
export const useOutbox = create<Outbox>(() => ({ userId: null, list: [] }))

let client: QueryClient | null = null
let running = false
/** Uploads under way, by message: Cancel and Delete stop them. */
const uploads = new Map<string, AbortController>()

const online = () => typeof navigator === 'undefined' || navigator.onLine !== false

function save(list: WaitingMessage[]) {
  const { userId } = useOutbox.getState()
  useOutbox.setState({ list })
  if (!userId) return
  // Where each one is in being sent isn't kept: after a restart it is simply waiting (or still "Not sent")
  const kept = list.map(({ progress: _p, ...m }) => ({ ...m, status: m.status === 'failed' ? 'failed' : 'waiting' }))
  if (kept.length) storage.setJson(KEY(userId), kept)
  else storage.remove(KEY(userId))
}
const change = (id: string, patch: Partial<WaitingMessage>) =>
  save(useOutbox.getState().list.map((m) => (m.id === id ? { ...m, ...patch } : m)))
/** Only on screen (a video's percent changes many times a second). */
const show = (id: string, patch: Partial<WaitingMessage>) =>
  useOutbox.setState({ list: useOutbox.getState().list.map((m) => (m.id === id ? { ...m, ...patch } : m)) })
const find = (id: string) => useOutbox.getState().list.find((m) => m.id === id)

/** This person's messages still to go (from an earlier visit to the app too): sent as soon as they can be. */
export function openOutbox(qc: QueryClient, userId: string) {
  client = qc
  if (useOutbox.getState().userId !== userId) {
    const saved = storage.getJson<WaitingMessage[]>(KEY(userId))
    useOutbox.setState({ userId, list: Array.isArray(saved) ? saved.filter((m) => m && typeof m.id === 'string' && Array.isArray(m.files)) : [] })
  }
  void sendWaiting()
}

/** Signed out: what wasn't sent goes, as a draft does (the next person on a shared phone mustn't find it). */
export function forgetOutbox() {
  uploads.forEach((c) => c.abort())
  uploads.clear()
  useOutbox.setState({ userId: null, list: [] })
  void dropAllBlobs()
}

export function queueMessage(m: Pick<WaitingMessage, 'text' | 'topic' | 'visit' | 'about' | 'files' | 'tellMe' | 'readyWords'>) {
  save([...useOutbox.getState().list, { ...m, id: crypto.randomUUID(), at: serverDate().toISOString(), status: 'waiting' }])
  void sendWaiting()
}

export function sendAgain(id: string) {
  change(id, { status: 'waiting', error: null, offline: false })
  void sendWaiting()
}

/** Cancel while it goes up, or Delete once it failed. Its words go with it: they were theirs to take back. */
export function dropMessage(id: string) {
  uploads.get(id)?.abort()
  find(id)?.files.forEach((f) => void dropBlob(f.key))
  save(useOutbox.getState().list.filter((m) => m.id !== id))
}

/** Back online, or back in the app: what failed for want of a connection goes again. */
export function wakeOutbox() {
  const { list } = useOutbox.getState()
  if (list.some((m) => m.status === 'failed' && m.offline)) {
    save(list.map((m) => (m.status === 'failed' && m.offline ? { ...m, status: 'waiting', error: null, offline: false } : m)))
  }
  void sendWaiting()
}

/** One after the other, in the order they were written; one that can't go doesn't hold up the rest. */
async function sendWaiting(): Promise<void> {
  if (running || !client) return
  running = true
  const locks = (navigator as Navigator & { locks?: LockManager }).locks
  try {
    // One tab at a time: two would send a file up twice (the message itself is one either way, by its id)
    if (locks) await locks.request('ad-chat-out', { ifAvailable: true }, (lock) => (lock ? sendAll() : undefined))
    else await sendAll()
  } finally {
    running = false
  }
}

async function sendAll(): Promise<void> {
  for (;;) {
    const next = useOutbox.getState().list.find((m) => m.status === 'waiting')
    // Without internet they wait as they are: the `online` event wakes them
    if (!next || !online() || useSession.getState().status !== 'signedIn') return
    await sendOne(next.id)
  }
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** Worth trying again by itself: no answer, or a server that is busy. */
const passing = (e: unknown) => isApiError(e) && (e.status === 0 || e.status >= 500)

async function sendOne(id: string): Promise<void> {
  const owner = useOutbox.getState().userId
  const still = () => useOutbox.getState().userId === owner && find(id) !== undefined
  change(id, { status: 'sending', error: null })
  let renewed = false
  for (let attempt = 0; ; ) {
    try {
      await sendUp(id)
      const m = find(id)
      if (!m || !still()) return
      const sent = await chatApi.send({
        clientMessageId: m.id,
        message: m.text,
        fileIds: m.files.map((f) => f.id!),
        topic: m.topic,
        bookingId: m.visit?.bookingId ?? null,
        about: m.about,
        readyWords: m.readyWords === true,
      })
      if (!still()) return
      // (To be told is a request of its own: the next message doesn't go to it)
      client!.setQueryData<Chat>(chatKeys.messages(owner!), (chat) => withPage(chat, { messages: [sent.message], ...(m.tellMe ? {} : { request: sent.request }) }))
      m.files.forEach((f) => void dropBlob(f.key))
      if (m.tellMe) markAsked(owner!, m.tellMe, sent.message)
      save(useOutbox.getState().list.filter((x) => x.id !== id))
      // "Opened again", "New question" and "Seen" come with what is read next
      void client!.invalidateQueries({ queryKey: chatKeys.all })
      return
    } catch (e) {
      if (!still()) return   // cancelled, or signed out meanwhile
      // A file deleted after a day unsent, or one the backend counts as sent: sent up again from this phone, once
      if (!renewed && (isApiError(e, 'FILE_NOT_FOUND') || isApiError(e, 'FILE_ALREADY_SENT'))) {
        renewed = true
        change(id, { files: find(id)!.files.map(({ id: _id, upAt: _at, arrived: _a, ...f }) => f) })
        continue
      }
      // The visit isn't theirs to name any more (the booking's number changed hands): the words still go
      if (isApiError(e, 'BOOKING_NOT_FOUND') && find(id)!.visit) {
        change(id, { visit: null })
        continue
      }
      if (passing(e)) {
        if (!online()) {
          change(id, { status: 'waiting' })
          return
        }
        if (attempt < TRY_AGAIN_MS.length) {
          await pause(TRY_AGAIN_MS[attempt++])
          if (!still()) return
          continue
        }
      }
      change(id, { status: 'failed', progress: undefined, error: passing(e) ? null : messageOf(e), offline: isApiError(e) && e.status === 0 })
      return
    }
  }
}

/** Sends up each file not up yet; afterwards every file has its id. */
async function sendUp(id: string): Promise<void> {
  for (const file of find(id)?.files ?? []) {
    if (file.id && file.upAt && Date.now() - file.upAt < UP_FOR_MS) continue
    const set = (patch: Partial<WaitingFile>) => {
      const m = find(id)
      if (m) change(id, { files: m.files.map((f) => (f.key === file.key ? { ...f, ...patch } : f)) })
    }
    const blob = await readBlob(file.key)
    if (!blob) throw new ApiError(400, { code: 'FILE_GONE' })
    const controller = new AbortController()
    uploads.set(id, controller)
    try {
      set({ id: undefined, upAt: undefined })
      let up: TicketFile
      if (file.kind === 'voice') up = await ticketFiles.voice(blob, file.name, controller.signal)
      else if (file.kind === 'video') {
        up = file.arrived
          ? await ticketFiles.complete(file.arrived, controller.signal)
          : await ticketFiles.video(blob, file.type, (progress) => show(id, { progress }), controller.signal, (arrived) => set({ arrived }))
      } else up = await ticketFiles.upload(blob, file.name, controller.signal)
      set({ id: up.id, upAt: Date.now(), arrived: undefined })
      show(id, { progress: undefined })
    } catch (e) {
      // The link to a video's storage ran out, or what arrived was refused: from the start next time
      if (isApiError(e) && e.status >= 400 && e.status < 500) set({ arrived: undefined })
      throw e
    } finally {
      uploads.delete(id)
    }
  }
}

/** The phone's own events; called once, when the app starts. */
export function followConnection() {
  // Another tab sent, wrote or dropped a message: this one's list follows (what it is sending itself stays)
  window.addEventListener('storage', (e) => {
    const { userId, list } = useOutbox.getState()
    if (!userId || e.key !== KEY(userId) || running) return
    const saved = storage.getJson<WaitingMessage[]>(KEY(userId)) ?? []
    const gone = list.some((m) => !saved.some((s) => s.id === m.id))
    useOutbox.setState({ list: saved })
    if (gone) void client?.invalidateQueries({ queryKey: chatKeys.all })
  })
  window.addEventListener('online', wakeOutbox)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') wakeOutbox()
  })
}
