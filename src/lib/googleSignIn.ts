import { registerPlugin } from '@capacitor/core'
import { AppSettings } from './appSettings'
import { GOOGLE_CLIENT_ID } from './config'
import { isApp } from './platform'

/**
 * Google's side of "Continue with Google" on the email step. The app asks Android's account window
 * (GoogleSignInPlugin.java); the website uses Google's own button (its script, loaded only when the step is opened).
 * Either gives an idToken made for the one-time number (nonce) the backend gave; the backend checks it.
 */

/** The native part that has the window (android/native-level 6, this round's): an older app has no such plugin. */
export const GOOGLE_NATIVE_LEVEL = 6

/** Google's window was closed without a choice. */
export class GoogleClosed extends Error {}
/** Google can't answer here: no Google services, no network, a script that did not load. */
export class GoogleUnavailable extends Error {}

interface NativeGoogle {
  getIdToken(options: { clientId: string; nonce: string }): Promise<{ idToken: string }>
}
const Native = registerPlugin<NativeGoogle>('GoogleSignIn')

/** Whether Continue with Google can be offered at all on this device (a client id, and an app new enough). */
export async function googleFits(): Promise<boolean> {
  if (GOOGLE_CLIENT_ID === '') return false
  if (!isApp()) return true
  const info = await AppSettings.nativeInfo().catch(() => null)
  return info !== null && info.nativeLevel >= GOOGLE_NATIVE_LEVEL
}

/** The app's account window: the idToken, or GoogleClosed / GoogleUnavailable. */
export async function nativeIdToken(nonce: string): Promise<string> {
  try {
    return (await Native.getIdToken({ clientId: GOOGLE_CLIENT_ID, nonce })).idToken
  } catch (e) {
    const code = (e as { code?: string } | null)?.code
    if (code === 'CANCELLED') throw new GoogleClosed()
    throw new GoogleUnavailable()
  }
}

interface Gsi {
  initialize(options: Record<string, unknown>): void
  renderButton(el: HTMLElement, options: Record<string, unknown>): void
}
declare global {
  interface Window {
    google?: { accounts?: { id?: Gsi } }
  }
}

let loading: Promise<Gsi> | null = null
/** Google's sign-in script, once. Rejects with GoogleUnavailable (blocked, offline). */
function loadGsi(): Promise<Gsi> {
  const ready = window.google?.accounts?.id
  if (ready) return Promise.resolve(ready)
  if (loading) return loading
  loading = new Promise<Gsi>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => {
      const id = window.google?.accounts?.id
      if (id) resolve(id)
      else {
        loading = null
        reject(new GoogleUnavailable())
      }
    }
    s.onerror = () => {
      loading = null
      reject(new GoogleUnavailable())
    }
    document.head.appendChild(s)
  })
  return loading
}

/** Google's script for the website, loaded (rejects with GoogleUnavailable): checked before the button is promised. */
export async function loadWebScript(): Promise<void> {
  await loadGsi()
}

/**
 * The website's button, drawn by Google in `el` (Google's own button: its look and words, "Continue with Google" in the
 * language asked). `onToken` gets the idToken when the person has chosen an account. Call again with a new nonce after
 * a token was used: Google keeps one nonce per initialize.
 */
export async function renderWebButton(el: HTMLElement, nonce: string, language: string, onToken: (idToken: string) => void): Promise<void> {
  const gsi = await loadGsi()
  gsi.initialize({
    client_id: GOOGLE_CLIENT_ID,
    nonce,
    callback: (response: { credential?: string }) => {
      if (response.credential) onToken(response.credential)
    },
    auto_select: false,
    cancel_on_tap_outside: true,
    use_fedcm_for_prompt: true,
    ux_mode: 'popup',
  })
  el.replaceChildren()
  gsi.renderButton(el, {
    type: 'standard',
    theme: 'outline',
    size: 'large',
    text: 'continue_with',
    shape: 'rectangular',
    logo_alignment: 'left',
    width: Math.min(400, Math.max(200, Math.floor(el.clientWidth || 320))),
    locale: language,
  })
}

/** The email an idToken names, to say it in the words: read for display only (the backend is who checks the token). */
export function emailInToken(idToken: string): string | null {
  try {
    const part = idToken.split('.')[1]
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'))
    const email = (JSON.parse(json) as { email?: unknown }).email
    return typeof email === 'string' ? email : null
  } catch {
    return null
  }
}
