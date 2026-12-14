import { isApiError } from '../../api/errors'
import type { MyRequest, MyRequestDetail } from '../../api/types'
import { openRequests, type Why } from './openRequests'

/** How long the check just before adding may take (no retries): longer, and the add goes ahead without it. */
export const RECHECK_MS = 4_000

/** The calls the add needs (helpApi). */
export interface AddApi {
  openMine: (signal?: AbortSignal) => Promise<MyRequest[]>
  one: (id: string, signal?: AbortSignal) => Promise<MyRequestDetail>
  add: (id: string, message: string, fileIds: string[], about: string | null) => Promise<MyRequestDetail>
}

export type AddOutcome =
  /** Added (or found added: the answer was lost and the message is there). */
  | { kind: 'added'; detail: MyRequestDetail }
  /** Not open any more: a new request instead. `fresh` is the list read just now, when there is one. */
  | { kind: 'fellBack'; why: Why; fresh?: MyRequest[] }
  /** No connection: nothing was sent. */
  | { kind: 'offline' }
  /** Refused or failed: the error to show (what was typed stays). */
  | { kind: 'failed'; error: unknown }

/**
 * The call, given up after `ms` (null then, as for any failure): its request is aborted, and the answer is not waited
 * for even if the call ignores the signal (its own timer settles the race).
 */
export async function within<T>(ms: number, call: (signal: AbortSignal) => Promise<T>): Promise<T | null> {
  const stop = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      stop.abort()
      resolve(null)
    }, ms)
  })
  try {
    return await Promise.race([call(stop.signal).catch(() => null), late])
  } finally {
    clearTimeout(timer)
  }
}

/** The same words as the backend keeps them (MessageText.clean): for telling whether a lost send arrived. */
function same(a: string, b: string): boolean {
  const norm = (s: string) => s.replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').trim()
  return norm(a) === norm(b)
}

/** Whether the newest message is this send of theirs (same words, same number of files). */
function arrived(detail: MyRequestDetail, message: string, files: number): boolean {
  const last = detail.messages[detail.messages.length - 1]
  return !!last && !last.fromSupport && same(last.body, message) && (last.files ?? []).length === files
}

const online = () => typeof navigator === 'undefined' || navigator.onLine !== false

/**
 * Adds the message to the open request, safely:
 * 1. Offline: nothing is tried ("You're offline. What you wrote is kept.").
 * 2. The open list is read once more (at most {@link RECHECK_MS}, no retries): a request no longer in it falls back
 *    to a new request, saying whether it closed or isn't theirs (GET /tickets/{id}: 404).
 * 3. The add. 409 TICKET_CLOSED and 429 TOO_MANY_REOPENS: closed, a new request instead; 404: not theirs.
 * 4. The answer lost on the way (status 0): the request is read again, and a message already there counts as sent,
 *    so a second tap never sends it twice (nor meets 409 FILE_ALREADY_SENT); otherwise Send may be tapped again.
 */
export async function addToOpen(api: AddApi, request: { id: string }, message: string, fileIds: string[], about: string | null): Promise<AddOutcome> {
  if (!online()) return { kind: 'offline' }
  const fresh = await within(RECHECK_MS, (signal) => api.openMine(signal))
  if (fresh && !openRequests(fresh).some((r) => r.id === request.id)) {
    // 404: not theirs to see (another account, or gone); anything else (resolved, or no answer in time): closed
    const why: Why =
      (await within(RECHECK_MS, (signal) => api.one(request.id, signal).then((): Why => 'closed', (e): Why => (isApiError(e, 'NOT_FOUND') ? 'gone' : 'closed')))) ?? 'closed'
    return { kind: 'fellBack', why, fresh }
  }
  try {
    return { kind: 'added', detail: await api.add(request.id, message, fileIds, about) }
  } catch (err) {
    if (isApiError(err, 'TICKET_CLOSED') || isApiError(err, 'TOO_MANY_REOPENS')) return { kind: 'fellBack', why: 'closed' }
    if (isApiError(err, 'NOT_FOUND')) return { kind: 'fellBack', why: 'gone' }
    if (isApiError(err) && err.status === 0) {
      const now = await within(RECHECK_MS, (signal) => api.one(request.id, signal))
      if (now && arrived(now, message, fileIds.length)) return { kind: 'added', detail: now }
      if (!online()) return { kind: 'offline' }
    }
    return { kind: 'failed', error: err }
  }
}
