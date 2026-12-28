import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { api } from './client'
import type { Booking, RequestFile } from './types'

/**
 * Chat with Clozest support: one conversation per person, the same in the customer and partner apps (SupportChat in the
 * backend, docs/round-2026-12/api.md section 1). The person never picks or sees a ticket; the backend finds the right
 * one. The partner app can take this file and features/chat as they are: what differs is CHAT_APP and its choices.
 */
export const CHAT_APP = 'CUSTOMER'

export type ChatTopic = 'BOOKING' | 'SALON_PROBLEM' | 'MY_SALON' | 'OTHER'

/** A file on a message; a voice message has its length. */
export interface ChatFile extends RequestFile {
  durationSeconds?: number | null
}

/** The visit picked with a message. */
export interface ChatVisit {
  bookingId: string
  /** Null for a walk-in visit (it has no number) */
  bookingNo: string | null
  salonId: string
  salonName: string
  startsAt: string
  status: Booking['status']
  barberName: string | null
  bookedAt: string
  startedAt: string | null
  finishedAt: string | null
}

export interface ChatMessage {
  seq: number
  fromSupport: boolean
  /** The first name of who answered; null on my own, and when unknown */
  supportName: string | null
  body: string
  at: string
  files: ChatFile[]
  /** "CLZ-1042" */
  requestNumber: string
  topic: ChatTopic | null
  visit: ChatVisit | null
  /** Mine, and support has opened the request since (never who or when) */
  seen: boolean
}

/** A line between two messages; `beforeSeq`: the message it stands above, null: below the newest. */
export interface ChatEvent {
  id: number
  type: 'SOLVED' | 'REOPENED' | 'NEW_REQUEST'
  number: string
  at: string
  beforeSeq: number | null
}

/** The one the next message goes to (or the last one). Never "Tell me when one opens": that is a request of its own. */
export interface ChatRequest {
  id: string
  number: string
  status: 'OPEN' | 'WAITING' | 'RESOLVED'
  dueBy: string | null
  resolvedAt: string | null
  /** Resolved under 7 days ago: the next message opens it again; later it starts a new one */
  writingReopens: boolean
}

interface ChatPage {
  messages: ChatMessage[]
  hasMore: boolean
  request: ChatRequest | null
  events: ChatEvent[]
}

/** The conversation as far as it is on this phone: `hasOlder` says there is more above. */
export interface Chat {
  messages: ChatMessage[]
  events: ChatEvent[]
  request: ChatRequest | null
  hasOlder: boolean
}

export interface ChatState {
  /** Support's answers they haven't read, counted to 100 ("99+") */
  unread: number
  /** The "New reply" line stands above the first answer after it */
  readSeq: number
  lastReply: { seq: number; supportName: string | null; preview: string; at: string; hasFiles: boolean } | null
  request: ChatRequest | null
}

export interface SendMessage {
  clientMessageId: string
  message: string
  fileIds: string[]
  topic: ChatTopic | null
  bookingId: string | null
  /** The screen it was written from, a key ("bookings/:id") */
  about: string | null
  /** Only with about "salons/tell-me": the app's own words, untouched. Our team has nothing to answer then */
  readyWords?: boolean
}

export interface Sent {
  outcome: 'STARTED' | 'ADDED' | 'REOPENED' | 'REPEATED'
  request: ChatRequest
  message: ChatMessage
}

export const chatKeys = {
  all: ['chat'] as const,
  messages: (userId: string) => ['chat', 'messages', userId] as const,
  state: (userId: string) => ['chat', 'state', userId] as const,
}

const PATH = '/api/v1/helpdesk/chat'

export const chatApi = {
  newest: (signal?: AbortSignal) => api<ChatPage>('GET', PATH, { signal }),
  before: (seq: number, signal?: AbortSignal) => api<ChatPage>('GET', `${PATH}?before=${seq}`, { signal }),
  after: (seq: number, signal?: AbortSignal) => api<ChatPage>('GET', `${PATH}?after=${seq}`, { signal }),
  state: (signal?: AbortSignal) => api<ChatState>('GET', `${PATH}/state`, { signal }),
  read: (seq: number) => api<ChatState>('PUT', `${PATH}/read`, { body: { seq } }),
  /** The same clientMessageId again answers with the message already saved, so trying again never sends twice. */
  send: (m: SendMessage) =>
    api<Sent>('POST', `${PATH}/messages`, {
      body: {
        app: CHAT_APP,
        clientMessageId: m.clientMessageId,
        ...(m.message ? { message: m.message } : {}),
        ...(m.fileIds.length ? { fileIds: m.fileIds } : {}),
        ...(m.topic ? { topic: m.topic } : {}),
        ...(m.bookingId ? { bookingId: m.bookingId } : {}),
        ...(m.about ? { about: m.about } : {}),
        ...(m.readyWords ? { readyWords: true } : {}),
      },
    }),
}

/** Each message once (the later copy wins: "seen" and file links move on), in order. */
function joined<T>(a: T[], b: T[], id: (x: T) => number): T[] {
  const byId = new Map(a.map((x) => [id(x), x]))
  for (const x of b) byId.set(id(x), x)
  return [...byId.values()].sort((x, y) => id(x) - id(y))
}

/** What was on screen with a page read since (older, newer, or the one just sent). */
export function withPage(chat: Chat | undefined, page: Partial<ChatPage>, hasOlder?: boolean): Chat {
  return {
    messages: joined(chat?.messages ?? [], page.messages ?? [], (m) => m.seq),
    events: joined(chat?.events ?? [], page.events ?? [], (e) => e.id),
    request: page.request !== undefined ? page.request : (chat?.request ?? null),
    hasOlder: hasOlder ?? chat?.hasOlder ?? false,
  }
}

/** The most catching up done at once (500 messages); further behind, the newest page starts afresh. */
const CATCH_UP_PAGES = 5

/**
 * Reads the conversation: the newest page the first time, then only what came after the last message on this phone
 * (what is on screen stays, and older pages already loaded aren't read again).
 */
async function readChat(qc: QueryClient, userId: string, signal: AbortSignal): Promise<Chat> {
  const key = chatKeys.messages(userId)
  const now = () => qc.getQueryData<Chat>(key)
  const last = now()?.messages.at(-1)
  if (last) {
    let page = await chatApi.after(last.seq, signal)
    let chat = withPage(now(), page)
    for (let i = 1; page.hasMore && i < CATCH_UP_PAGES; i++) {
      page = await chatApi.after(chat.messages.at(-1)!.seq, signal)
      chat = withPage(withPage(now(), chat), page)
    }
    // Older pages can have been added while this was on its way: joined with what is there now
    if (!page.hasMore) return withPage(now(), { messages: chat.messages, events: chat.events, request: page.request })
  }
  const page = await chatApi.newest(signal)
  // Nothing was there, or too far behind to join: only this page (a hole in the middle would never be noticed)
  return withPage(undefined, page, page.hasMore)
}

/** How often an open chat asks for what is new: a person answers, so seconds don't matter. A message pushed to the
 *  phone asks at once (main.tsx). Never while the app is in the background. */
export const CHAT_REFRESH_MS = 15_000

export function useChat(userId: string) {
  const qc = useQueryClient()
  return useQuery({
    queryKey: chatKeys.messages(userId),
    queryFn: ({ signal }) => readChat(qc, userId, signal),
    refetchInterval: CHAT_REFRESH_MS,
    refetchIntervalInBackground: false,
    staleTime: 5_000,
  })
}

/** Adds the page before the first message on this phone. */
export async function loadOlder(qc: QueryClient, userId: string): Promise<void> {
  const key = chatKeys.messages(userId)
  const first = qc.getQueryData<Chat>(key)?.messages[0]
  if (!first) return
  const page = await chatApi.before(first.seq)
  qc.setQueryData<Chat>(key, (chat) => withPage(chat, { messages: page.messages, events: page.events }, page.hasMore))
}

/** Reads one message again for fresh links to its files (they open for a while only). */
export async function refreshLinks(qc: QueryClient, userId: string, seq: number): Promise<void> {
  const page = await chatApi.before(seq + 1)
  qc.setQueryData<Chat>(chatKeys.messages(userId), (chat) => withPage(chat, { messages: page.messages }))
}

/** How long the Help button trusts what it read (then again when a screen opens or the app comes back; no timer). */
export const CHAT_STATE_STALE_MS = 2 * 60_000

/** The chat in short: unread answers for the Help button, the last answer for the Help page. */
export function useChatState(userId: string | null) {
  return useQuery({
    queryKey: chatKeys.state(userId ?? ''),
    queryFn: ({ signal }) => chatApi.state(signal),
    enabled: userId !== null,
    staleTime: CHAT_STATE_STALE_MS,
  })
}
