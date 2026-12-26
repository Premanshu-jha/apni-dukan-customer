import { hasText, t } from '../i18n'
import type { ErrorBody } from './types'

/** Every failed call becomes one of these. `code` is the backend's error code, or NETWORK / UNKNOWN. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details: Record<string, unknown>
  readonly retryAfterSeconds: number | null
  /** A change that never left the phone (no internet): sure to have changed nothing. Any other failed connection leaves it open. */
  readonly nothingSent: boolean

  constructor(status: number, body: Partial<ErrorBody>, retryAfterSeconds: number | null = null, nothingSent = false) {
    super(body.message || t('error.UNKNOWN'))
    this.name = 'ApiError'
    this.status = status
    this.code = body.code || 'UNKNOWN'
    this.details = body.details ?? {}
    this.retryAfterSeconds = retryAfterSeconds
    this.nothingSent = nothingSent
  }

  static network(nothingSent = false): ApiError {
    return new ApiError(0, { code: 'NETWORK', message: "You're offline or the server can't be reached. Try again." }, null, nothingSent)
  }

  /** A change to a booking whose answer was lost, and the booking couldn't tell either: it may have gone through. */
  static noAnswer(): ApiError {
    return new ApiError(0, { code: 'NO_ANSWER', message: "No answer came back, so we don't know if it went through." })
  }
}

/** The phone says there is no internet. It can be wrong, so no call is refused for it: it only explains one that failed. */
export const saysOffline = (): boolean => typeof navigator !== 'undefined' && navigator.onLine === false

/**
 * How long TanStack Query waits before trying a failed read again: what the backend asked for in Retry-After when it
 * sent one (SERVICE_BUSY: 5 s; at most 30 s), else 1 s, 2 s, 4 s… up to 30 s. The client has already waited and tried
 * once more for SERVICE_BUSY, so a busy backend gets a call every 5 s at most, never a burst.
 */
export function retryDelay(attempt: number, error: unknown): number {
  if (error instanceof ApiError && error.retryAfterSeconds) return Math.min(error.retryAfterSeconds, 30) * 1000
  return Math.min(1000 * 2 ** attempt, 30_000)
}

/** Whether TanStack Query tries a failed read again: network blips and 5xx, at most twice; a 4xx is final. Offline it isn't: said at once, and read when the internet is back. */
export function retryRead(count: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status === 0 && saysOffline()) return false
  return count < 2 && (!(error instanceof ApiError) || error.status === 0 || error.status >= 500)
}

export function isApiError(e: unknown, code?: string): e is ApiError {
  return e instanceof ApiError && (code === undefined || e.code === code)
}

/**
 * The words to show a person for any error, in their language: the app's own words for the backend's code
 * (error.json), else for the backend's exact message (server.json), else the backend's message as it came (English,
 * written for people).
 */
export function messageOf(e: unknown): string {
  // 429 TRY_LATER (sign-in codes): this network has to wait before the next try; Retry-After says how long
  if (e instanceof ApiError && e.code === 'TRY_LATER') return tryLaterText(e.retryAfterSeconds)
  if (e instanceof ApiError) {
    if (e.code === 'NETWORK') return t(e.nothingSent ? 'error.NOTHING_SENT' : 'error.NETWORK')
    if (hasText(`error.${e.code}`)) return t(`error.${e.code}`, textVars(e.details))
    return serverText(e.message)
  }
  return t('error.UNKNOWN')
}

/** A message the backend wrote, in the person's language when the app has words for exactly that message. */
export function serverText(message: string): string {
  return t(`server.${message}`, undefined, message)
}

/** The details that can fill a message's blanks (numbers and words; never lists or objects). */
function textVars(details: Record<string, unknown>): Record<string, string | number> {
  const out: Record<string, string | number> = {}
  for (const [k, v] of Object.entries(details)) {
    if (typeof v === 'string' || typeof v === 'number') out[k] = v
  }
  return out
}

/**
 * The words for a failed salon page, service list or free-time check. Past 60 of these a minute the backend answers
 * 429 TOO_MANY_REQUESTS (with Retry-After, up to a minute): never retried by itself (a 4xx is final, and the client
 * repeats only SERVICE_BUSY), so tapping around can't make it worse; the person waits and taps Try again.
 * A longer wait is a day's limit (salons opened, lists of who works there): the server's own words, never "wait a minute".
 */
export function salonReadMessage(e: unknown): string {
  if (e instanceof ApiError && e.status === 429) return (e.retryAfterSeconds ?? 0) > 60 ? serverText(e.message) : t('error.TOO_MANY_REQUESTS')
  return messageOf(e)
}

/** VALIDATION_FAILED details map field names to messages; this picks one field's message. */
export function fieldError(e: unknown, field: string): string | undefined {
  if (!(e instanceof ApiError) || e.code !== 'VALIDATION_FAILED') return undefined
  const value = e.details[field]
  return typeof value === 'string' ? serverText(value) : undefined
}

/** "Too many tries from this network. Try again in 4 minutes." (from Retry-After; at least a minute). */
export function tryLaterText(seconds: number | null): string {
  const minutes = Math.max(1, Math.ceil((seconds ?? 60) / 60))
  return t('error.TRY_LATER', { count: minutes })
}
