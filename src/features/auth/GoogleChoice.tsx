import { useEffect, useRef, useState } from 'react'
import { authApi } from '../../api/auth'
import { ApiError, isApiError } from '../../api/errors'
import type { User } from '../../api/types'
import { useLanguage, useT } from '../../i18n'
import { emailInToken, GoogleClosed, googleFits, loadWebScript, nativeIdToken, renderWebButton } from '../../lib/googleSignIn'
import { isApp } from '../../lib/platform'
import { Spinner } from '../../components/ui'
import { PHONE_CODE_ERRORS } from './phoneCodeErrors'
import { serverNow } from '../../lib/serverClock'

/** What went wrong with Google, in the words of google.json (the screen shows them above the two ways). */
export type GoogleProblem =
  | { kind: 'closed' | 'failed' | 'notProven' }
  | { kind: 'taken'; email: string }
  /** Only where a phone code was given (Change email): the server did not take it (wrong, used up, or missing), so the phone step is asked again. */
  | { kind: 'phone'; error: ApiError }
  | { kind: 'other'; error: unknown }

/** The one-time number, kept for the 9 minutes it is good (10 at the server) so coming back to the step asks nothing more. */
let kept: { nonce: string; until: number } | null = null
/** The ask on its way: two at once (the screen drawn twice) would each replace the other's number at the server. */
let asking: Promise<string> | null = null
function nonce(): Promise<string> {
  if (kept && kept.until > serverNow()) return Promise.resolve(kept.nonce)
  if (asking) return asking
  asking = authApi
    .googleStart()
    .then((fresh) => {
      kept = { nonce: fresh.nonce, until: Math.min(Date.parse(fresh.expiresAt) || 0, serverNow() + 9 * 60_000) - 30_000 }
      return fresh.nonce
    })
    .finally(() => {
      asking = null
    })
  return asking
}
/** The test hook and a used number: the next ask gets a new one. */
export function forgetGoogleNonce() {
  kept = null
}

/**
 * "Continue with Google" for the email step: the button (Google's own on the website, ours in the app), what it says
 * under it, and the work after a choice. Nothing shows while it is being found out whether Google can answer here, and
 * nothing at all when it can't (no client id, an app too old, the backend not switched on, Google down): typing the email
 * stays. A choice sends Google's token to the backend, which proves the address; `onDone` gets the person.
 * `phoneCode` is given on Change email, where a checked email is being replaced and the phone's SMS code goes with the token.
 */
export function GoogleChoice({
  onDone,
  onProblem,
  onShown,
  phoneCode,
}: {
  onDone: (user: User) => void
  onProblem: (p: GoogleProblem | null) => void
  onShown: (shown: boolean) => void
  phoneCode?: string
}) {
  const t = useT()
  const lang = useLanguage()
  const [state, setState] = useState<'checking' | 'ready' | 'off'>('checking')
  const [busy, setBusy] = useState(false)
  // The number the website's button was drawn with (the app asks for it again when tapped, in case it ran out)
  const [number, setNumber] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  // The latest callbacks, so the button isn't drawn again when the screen re-renders
  const latest = useRef({ onDone, onProblem, phoneCode })
  useEffect(() => {
    latest.current = { onDone, onProblem, phoneCode }
  })
  // Whether the button is there: the screen draws "or type your email" under it only then
  useEffect(() => {
    onShown(state === 'ready')
  }, [state, onShown])
  const working = useRef(false)

  async function chosen(idToken: string) {
    if (working.current) return
    working.current = true
    setBusy(true)
    latest.current.onProblem(null)
    try {
      const user = await authApi.googleVerify(idToken, latest.current.phoneCode)
      forgetGoogleNonce()
      latest.current.onDone(user)
    } catch (e) {
      forgetGoogleNonce()   // used up or not good: the next try gets a new one
      if (latest.current.phoneCode !== undefined && isApiError(e) && PHONE_CODE_ERRORS.has(e.code)) latest.current.onProblem({ kind: 'phone', error: e })
      else if (isApiError(e, 'EMAIL_IN_USE')) latest.current.onProblem({ kind: 'taken', email: emailInToken(idToken) ?? '' })
      else if (isApiError(e, 'GOOGLE_EMAIL_NOT_PROVEN')) latest.current.onProblem({ kind: 'notProven' })
      else if (isApiError(e, 'GOOGLE_TOKEN_INVALID') || isApiError(e, 'GOOGLE_SIGN_IN_OFF') || isApiError(e, 'SERVICE_BUSY')) {
        latest.current.onProblem({ kind: 'failed' })
        if (!isApiError(e, 'GOOGLE_TOKEN_INVALID')) setState('off')
      } else latest.current.onProblem({ kind: 'other', error: e })
      // The website's button is drawn again with a new number (the old one is used up)
      if (!isApp() && !isApiError(e, 'GOOGLE_SIGN_IN_OFF') && !isApiError(e, 'SERVICE_BUSY')) {
        nonce()
          .then(setNumber)
          .catch(() => {})
      }
    } finally {
      working.current = false
      setBusy(false)
    }
  }

  // Whether Google can answer here, and (on the website) Google's own button drawn
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        if (!(await googleFits())) throw new Error('off')
        if (!isApp()) await loadWebScript()
        const first = await nonce()
        if (cancelled) return
        setNumber(first)
        setState('ready')
      } catch {
        // Not switched on, no network, Google not answering: no button, typing stays (the screen's own errors say the rest)
        if (!cancelled) setState('off')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  // The website's button, drawn by Google in the box once the box is there (and again in another language)
  useEffect(() => {
    if (state !== 'ready' || number === null || isApp() || !box.current) return
    let cancelled = false
    renderWebButton(box.current, number, lang, (token) => void chosen(token)).catch(() => {
      if (!cancelled) setState('off')
    })
    return () => {
      cancelled = true
    }
    // `chosen` only uses refs and setters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, number, lang])

  async function tapNative() {
    if (working.current) return
    working.current = true
    latest.current.onProblem(null)
    try {
      const token = await nativeIdToken(await nonce())
      working.current = false
      await chosen(token)
    } catch (e) {
      working.current = false
      if (e instanceof GoogleClosed) latest.current.onProblem({ kind: 'closed' })
      else {
        // an old nonce may be the cause: the next try asks for a new one
        forgetGoogleNonce()
        latest.current.onProblem({ kind: 'failed' })
        setState('off')
      }
    }
  }

  if (state === 'off') return null
  if (state === 'checking') return <div aria-hidden className="min-h-12" />
  return (
    <div className="flex flex-col gap-2">
      {isApp() ? (
        // Google's button rules (developers.google.com/identity/branding-guidelines): light, fill #FFFFFF, 1 px inside
        // stroke #747775, text #1F1F1F, 12 px before the G, 10 px after it. The G is Google's own, in its colours.
        <button
          type="button"
          onClick={() => void tapNative()}
          disabled={busy}
          className="flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl px-3 disabled:opacity-60"
          style={{ background: '#fff', boxShadow: 'inset 0 0 0 1px #747775', color: '#1f1f1f' }}
        >
          <GoogleG />
          <span className="font-medium" style={{ fontSize: 14, lineHeight: '20px' }}>
            {busy ? t('google.waiting') : t('google.button')}
          </span>
        </button>
      ) : (
        <div ref={box} aria-label={t('google.button')} className="flex min-h-12 w-full justify-center" />
      )}
      {busy && !isApp() && (
        <div className="flex justify-center text-sm">
          <Spinner small label={t('google.waiting')} />
        </div>
      )}
      <p className="text-center text-sm text-muted">
        {t('google.fast')} {t('google.what')}
      </p>
    </div>
  )
}

/** Google's "G" in its own colours (never alone, never recoloured). */
function GoogleG() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 48 48" width={20} height={20} className="shrink-0">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}
