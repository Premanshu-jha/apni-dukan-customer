import { ApiError } from './errors'

/**
 * The backend's new-device limit on POST /me/push-devices and /me/push-subscriptions (backend 795da3f, api.md §12: 5
 * new devices an hour per account): 429 TOO_MANY_REQUESTS with Retry-After. Nothing to show: this phone or browser keeps
 * its token or subscription, the save is tried again after Retry-After (while the app stays open), and the claim at
 * the next start (every start signed in claims it) tries again too.
 */
export function deviceLimited(e: unknown): e is ApiError {
  return e instanceof ApiError && e.status === 429
}

/** At most an hour: the limit's own window. */
const MAX_WAIT_MS = 3_600_000

/** Tries {@code again} once after the refusal's Retry-After (a minute when it gave none); never throws. */
export function retryAfterLimit(e: ApiError, again: () => Promise<void>): void {
  const wait = Math.min(MAX_WAIT_MS, Math.max(1, e.retryAfterSeconds ?? 60) * 1000)
  setTimeout(() => void again().catch(() => {}), wait)
}
