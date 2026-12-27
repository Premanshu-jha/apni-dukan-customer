import { deviceName } from '../lib/device'
import { isApp } from '../lib/platform'
import { savedRefreshToken, useSession } from '../store/session'
import { ApiError, saysOffline } from './errors'
import type { ErrorBody, Tokens, User } from './types'
import { readServerClock } from '../lib/serverClock'

export const API_URL: string = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || 'http://localhost:8080'

interface Options {
  body?: unknown
  /** Send the access token (default true). */
  auth?: boolean
  headers?: Record<string, string>
  signal?: AbortSignal
}

/** One refresh at a time: requests that hit an expired token together share it. */
let refreshing: Promise<boolean> | null = null

/** Called when the backend ends the session (a refused refresh), to tidy up this browser. Set by the app. */
let onSessionEnded: () => void = () => {}
export function whenSessionEnds(fn: () => void) {
  onSessionEnded = fn
}

/** Resolves once any refresh in flight has finished (sign-out waits for it, so it signs out the newest token). */
export function refreshSettled(): Promise<unknown> {
  return refreshing ?? Promise.resolve()
}

/** A call on its way that replaces this session's tokens (changing the phone number), if any. */
let replacing: Promise<unknown> | null = null

/**
 * Runs a call that ends every token of this account and answers a new pair (changing the phone number), then saves
 * the pair. A refresh already on its way finishes first; one refused while this is on its way (its token was just
 * ended by it) waits for the new pair instead of signing the person out. Other tabs pick the new pair up from
 * storage when their refresh is refused the same way.
 */
export async function replacingSession(fn: () => Promise<Tokens>): Promise<Tokens> {
  await refreshSettled()
  const call = fn()
  replacing = call
  try {
    const tokens = await call
    useSession.getState().signIn(tokens)
    return tokens
  } finally {
    if (replacing === call) replacing = null
  }
}

/** Runs fn with a lock shared by all tabs of this app, so two tabs never swap the same refresh token. */
function acrossTabs<T>(fn: () => Promise<T>): Promise<T> {
  const locks = (navigator as Navigator & { locks?: LockManager }).locks
  return locks ? (locks.request('ad-refresh', fn) as Promise<T>) : fn()
}

/** How long a refresh answered 409 TRY_AGAIN waits for the other tab to save its new pair, if it hasn't yet. */
export const NEWER_TOKEN_WAIT_MS = 1000

/** The refresh token saved for this browser if it is newer than `used`, looking twice (now, then after a moment). */
async function newerSavedToken(used: string): Promise<string | null> {
  for (const wait of [0, NEWER_TOKEN_WAIT_MS]) {
    if (wait) await new Promise((r) => setTimeout(r, wait))
    const saved = savedRefreshToken()
    if (saved && saved !== used) return saved
  }
  return null
}

/**
 * A refresh went out and nothing came back: the server may have swapped the token, and the new pair is lost. It gives another pair for the
 * old token only within 30 seconds of the swap (AuthService.refresh); from then on it signs this device out, and after 60 seconds, taking
 * the token for a stolen copy, every device. So it is asked again by itself, with the same token, while that is still safe. Once it
 * isn't, nothing asks by itself any more: only a call that needs a token, as ever.
 */
let unanswered: { token: string; at: number; tick: number; tries: number } | null = null
/** Counted from before the first call left, so inside the server's 30 seconds whatever the way there takes */
const ASK_AGAIN_FOR_MS = 25_000
/** After the first try, or the one before */
const ASK_AGAIN_AFTER_MS = [2_000, 5_000, 10_000]
let askingAgain: number | undefined

/** Nobody knows whether the token this phone has still counts (no answer to the last refresh). */
export const refreshUnanswered = (): boolean => unanswered !== null && unanswered.token === savedRefreshToken()

/** No answer at all, or a proxy's in place of the server's. The server's own refusals and "busy" say that nothing was swapped. */
const noAnswer = (e: unknown): boolean => !(e instanceof ApiError) || (e.status === 0 ? !e.nothingSent : e.status === 502 || e.status === 504 || e.status >= 520)

/** Asleep meanwhile, a timer comes late: both clocks are asked, as one of them may have stood still or been changed. */
const tooLate = (): boolean => unanswered === null || Math.max(Date.now() - unanswered.at, performance.now() - unanswered.tick) > ASK_AGAIN_FOR_MS

function askAgainSoon() {
  window.clearTimeout(askingAgain)
  if (!unanswered || unanswered.tries >= ASK_AGAIN_AFTER_MS.length) return
  askingAgain = window.setTimeout(() => {
    if (tooLate() || !refreshUnanswered() || replacing || refreshing) return
    if (saysOffline()) return askAgainSoon()
    unanswered!.tries++
    void refreshSession()
  }, ASK_AGAIN_AFTER_MS[unanswered.tries])
}

/** Swap the refresh token for a new pair. false when the session is over (the person must sign in again). */
export function refreshSession(): Promise<boolean> {
  if (refreshing) return refreshing
  refreshing = acrossTabs(async () => {
    const started = useSession.getState().generation
    // Read the token only now, inside the lock: another tab may just have replaced it.
    const refreshToken = savedRefreshToken() ?? useSession.getState().refreshToken
    if (!refreshToken) {
      useSession.getState().signOut()
      return false
    }
    /** The token last sent (the saved one, or a newer pair's from another tab after 409 TRY_AGAIN). */
    let used = refreshToken
    const swap = async (token: string) => {
      const [at, tick] = [Date.now(), performance.now()]
      try {
        const fresh = await send<Tokens>('POST', '/api/v1/auth/refresh', { body: { refreshToken: token, device: deviceName() }, auth: false })
        unanswered = null
        return fresh
      } catch (e) {
        // The first try counts, as the token may have been swapped then. One made too late for that begins anew: either the server has just
        // ended the session for it, or nothing was swapped before
        if (noAnswer(e) && (unanswered?.token !== token || tooLate())) unanswered = { token, at, tick, tries: 0 }
        throw e
      }
    }
    /**
     * A newer pair was saved meanwhile (the phone number changed, here or in another tab): carry on with it. This tab
     * has its access token already when it made the change; another tab swaps the saved token once for its own pair.
     */
    const adopt = async (saved: string): Promise<boolean> => {
      const now = useSession.getState()
      if (now.refreshToken === saved && now.accessToken) return true
      const fresh = await swap(saved)
      if (useSession.getState().generation !== started) {
        void send<void>('POST', '/api/v1/auth/logout', { body: { refreshToken: fresh.refreshToken }, auth: false }).catch(() => {})
        return false
      }
      useSession.getState().signIn(fresh)
      return true
    }
    try {
      let tokens: Tokens
      try {
        tokens = await swap(refreshToken)
      } catch (e) {
        if (!(e instanceof ApiError && e.status === 409 && e.code === 'TRY_AGAIN')) throw e
        // 409 TRY_AGAIN: another tab or request swapped this same token a moment ago, and its new pair is the live
        // one. Use the pair it saved (give its answer a moment to arrive), once: no newer one, or a second 409, keeps
        // the session for the next call. Never a loop.
        const newer = await newerSavedToken(refreshToken)
        if (!newer) return false
        used = newer
        tokens = await swap(newer)
      }
      // A newer pair was saved while this was on its way (the phone number changed, which ended the token this one
      // was swapped for too): keep the newer one
      const savedNow = savedRefreshToken()
      if (savedNow && savedNow !== used && savedNow !== tokens.refreshToken) return await adopt(savedNow)
      if (useSession.getState().generation !== started) {
        // Signed out while this was on its way: don't come back to life, and end the new token too.
        void send<void>('POST', '/api/v1/auth/logout', { body: { refreshToken: tokens.refreshToken }, auth: false }).catch(() => {})
        return false
      }
      useSession.getState().signIn(tokens)
      return true
    } catch (e) {
      // The token was replaced meanwhile (the phone number changed, here or in another tab, which ends every old
      // token and saves a new pair): the session goes on with the new one. Changing here: wait for its answer
      // (at most 15 s: never stuck behind a call that is itself waiting for this refresh)
      if (replacing) await Promise.race([replacing.catch(() => {}), new Promise((r) => setTimeout(r, 15_000))])
      const saved = savedRefreshToken()
      if (saved && saved !== used && useSession.getState().generation === started) {
        try {
          return await adopt(saved)
        } catch {
          /* the newer pair is refused too: as any refused refresh, below */
        }
      }
      // Only a definite "no" ends the session; a network blip keeps the saved session for the next try.
      if (e instanceof ApiError && (e.status === 401 || e.status === 403 || e.status === 400)) {
        if (useSession.getState().generation === started) {
          useSession.getState().signOut()
          onSessionEnded()
        }
      }
      return false
    }
  }).finally(() => {
    refreshing = null
    askAgainSoon()
  })
  return refreshing
}

/**
 * The last answer to each read (GET), in memory only: the backend marks its answers no-store, so a shared phone keeps
 * nothing in the browser's cache after sign-out, and the browser never asks "changed since?" by itself. The next read
 * of the same address sends the kept ETag as If-None-Match; 304 ("nothing changed", no body) returns the kept data, so
 * a screen refreshed every minute downloads nothing. Kept per signed-in person, at most KEPT_MAX addresses (the least
 * recently used goes first), and forgotten on sign-out and when another person signs in.
 */
const kept = new Map<string, { etag: string; data: unknown }>()
const KEPT_MAX = 200

function keep(key: string, etag: string, data: unknown) {
  kept.delete(key)
  kept.set(key, { etag, data })
  if (kept.size > KEPT_MAX) kept.delete(kept.keys().next().value as string)
}

// Sign-out (here, in another tab, or the backend ending the session) and a different person both forget everything
useSession.subscribe((now, before) => {
  if (now.generation !== before.generation || now.user?.id !== before.user?.id) kept.clear()
})

/** @param fresh ask for the whole answer: no If-None-Match, and past any cache on the way */
/** Which app this is, for the admin's Analytics (how many use the Play Store app, how many the website). */
export function clientName(): string {
  return isApp() ? 'customer-app' : 'customer-web'
}

async function send<T>(method: string, path: string, opts: Options, fresh = false): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json', 'X-Clozest-Client': clientName(), ...opts.headers }
  const form = typeof FormData !== 'undefined' && opts.body instanceof FormData
  // A file upload: the browser sets the multipart Content-Type (with its boundary) itself.
  if (opts.body !== undefined && !form) headers['Content-Type'] = 'application/json'
  if (opts.auth !== false) {
    const token = useSession.getState().accessToken
    if (token) headers.Authorization = `Bearer ${token}`
  }
  // A read asks "changed since?" with the ETag of the answer kept for it (see `kept`)
  const { generation, user } = useSession.getState()
  const key = method === 'GET' ? `${user?.id ?? ''} ${path}` : null
  const last = key && !fresh ? kept.get(key) : undefined
  if (last) headers['If-None-Match'] = last.etag
  // Offline before and after: the change never left the phone. Lost on the way, nobody knows whether it arrived
  const unsent = method !== 'GET' && saysOffline()
  const sentAt = Date.now()
  let res: Response
  try {
    res = await fetch(API_URL + path, {
      method,
      headers,
      body: opts.body === undefined ? undefined : form ? (opts.body as FormData) : JSON.stringify(opts.body),
      signal: opts.signal,
      ...(fresh ? { cache: 'no-store' as const } : {}),
    })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw ApiError.network(unsent && saysOffline())
  }
  // 304: nothing changed since the kept answer. Not an error, so never retried.
  if (res.status === 304 && last && key && kept.get(key) === last) {
    keep(key, last.etag, last.data)
    return last.data as T
  }
  // A 304 with nothing kept for it (a cache or proxy on the way, or the person signed out or changed while it was on
  // its way): ask once more for the whole answer, for whoever is signed in now
  if (res.status === 304 && method === 'GET' && !fresh) return send<T>(method, path, opts, true)
  if (res.ok) {
    if (res.status === 204 || res.status === 202) return undefined as T
    const text = await res.text()
    const data = (text ? JSON.parse(text) : undefined) as T
    // Every new pair of tokens says what time it is at the server
    if (method === 'POST') readServerClock((data as Partial<Tokens> | undefined)?.accessToken, sentAt, Date.now())
    const etag = key ? res.headers.get('ETag') : null
    // Not kept if the person signed out (or someone else signed in) while it was on its way
    const now = useSession.getState()
    if (key && etag && now.generation === generation && now.user?.id === user?.id) keep(key, etag, data)
    return data
  }
  let body: Partial<ErrorBody> = {}
  try {
    body = (await res.json()) as ErrorBody
  } catch {
    /* not JSON: keep the default message */
  }
  const retry = Number(res.headers.get('Retry-After'))
  throw new ApiError(res.status, body, Number.isFinite(retry) && retry > 0 ? retry : null)
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * Calls the backend. Refreshes the session once on a 401, and waits and tries once more when the backend
 * says SERVICE_BUSY (only for reads and for calls that carry an Idempotency-Key, which are safe to repeat).
 */
export async function api<T>(method: string, path: string, opts: Options = {}): Promise<T> {
  const auth = opts.auth !== false
  if (auth && !useSession.getState().accessToken && useSession.getState().refreshToken) {
    await refreshSession()
  }
  try {
    return await send<T>(method, path, opts)
  } catch (e) {
    if (!(e instanceof ApiError)) throw e
    if (auth && e.status === 401) {
      if (await refreshSession()) return send<T>(method, path, opts)
      throw e
    }
    // The privacy policy changed since this person agreed, and the app hasn't heard yet (its next refresh would say
    // so): the server refuses until they agree, so the agree screen opens now (the guards read consentNeeded)
    if (auth && e.code === 'CONSENT_NEEDED') {
      // /auth/me first: the agree screen then has the new version, so agreeing once is enough (the old one is
      // refused with 409 POLICY_CHANGED). Unread (offline): the screen still opens, and asks again if it must
      const { user } = useSession.getState()
      if (user) {
        const fresh = await send<User>('GET', '/api/v1/auth/me', {}).catch(() => null)
        const now = useSession.getState()
        if (now.user?.id === user.id) now.setUser(fresh ?? { ...now.user, consentNeeded: true })
      }
      throw e
    }
    const repeatable = method === 'GET' || Boolean(opts.headers?.['Idempotency-Key'])
    if (e.code === 'SERVICE_BUSY' && repeatable) {
      await sleep(Math.min(e.retryAfterSeconds ?? 2, 5) * 1000)
      return send<T>(method, path, opts)
    }
    throw e
  }
}
