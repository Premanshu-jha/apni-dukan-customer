import { Capacitor, registerPlugin } from '@capacitor/core'
import { storage } from './storage'
import { isApp } from './platform'
import { dayParam } from './linkDay'

/**
 * "Opened from a salon": a walk-in's first WhatsApp links clozest.in/?from=<salon code> (the salon's link code, as in
 * clozest.in/s/87v5vig; before 25 Dec 2026 its shop code, digits from 1001). The website's Download passes it to Google Play as the install referrer
 * (referrer=from%3D<code>), and with the app already installed Android may open that link in the app (App Links). Either
 * way the code is kept on the phone through the language, sign-in and sign-up, and the app then opens that salon's
 * page once. The code goes nowhere but the backend's look-up of the salon.
 */

const KEY = 'ad.fromSalon'
/** The install referrer is read once per install: this marks it read (or found to have nothing for us). */
const READ_KEY = 'ad.referrerRead'

/**
 * How long a code from the install is kept: installing, choosing the language and signing up can take a while (an
 * SMS that comes late, a name to type), and a freshly installed phone is the installer's.
 */
export const FROM_INSTALL_FOR_MS = 24 * 3600_000
/**
 * A code from a link tapped with the app installed: as a remembered return (flow.ts RETURN_FOR_MS), since the phone may
 * be shared and the next person to sign in must not land on a salon somebody else tapped.
 */
export const FROM_LINK_FOR_MS = 30 * 60_000
/** An install whose referrer click is older than this is not a walk-in who just tapped the link: nothing opens. */
export const INSTALL_FRESH_MS = 24 * 3600_000

/** The first shop code the backend hands out (ShopRepository: 1001, 1002, …). */
const FIRST_CODE = 1001

/** A salon's link code (the backend's LinkCode): 7 letters and digits without 0, 1, l and o, at least one a letter. */
const LINK_CODE = /^(?=.*[a-z])[2-9a-km-np-z]{7}$/

/**
 * A salon code as the link carries it: a link code, or the shop code (digits only, from 1001, at most 12 digits: the
 * website's own limit). Else null.
 */
export function salonCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  if (LINK_CODE.test(raw)) return raw
  if (!/^[0-9]{4,12}$/.test(raw)) return null
  return Number(raw) >= FIRST_CODE ? String(Number(raw)) : null
}

/** The code in an install referrer ("from=1042", maybe with Google's own utm_ parts); anything else: null. */
export function codeFromReferrer(referrer: unknown): string | null {
  if (typeof referrer !== 'string' || referrer.length > 512) return null
  try {
    return salonCode(new URLSearchParams(referrer).get('from'))
  } catch {
    return null
  }
}

/**
 * A link opened in the app: `/?from=1042` (the website's front page, with a salon's code). The code, or null for any
 * other screen (a salon's own link, /salons/<id>, opens as before).
 */
export function codeFromLink(path: string): string | null {
  try {
    const u = new URL(path, 'https://app.invalid')
    if (u.origin !== 'https://app.invalid' || (u.pathname !== '/' && u.pathname !== '')) return null
    return salonCode(u.searchParams.get('from'))
  } catch {
    return null
  }
}

/** The day a link names beside the salon's code (`/?from=1042&day=2026-12-29`), or null. */
export function dayFromLink(path: string): string | null {
  try {
    return dayParam(new URL(path, 'https://app.invalid').searchParams.get('day'))
  } catch {
    return null
  }
}

const listeners = new Set<() => void>()

/** Told when a code is kept (the install referrer's answer can come after Home is already on screen). */
export function onFromSalon(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** Keep this code until the person is signed in and set up (a newer one replaces it: the newest tap wins). */
export function keepFromSalon(code: string, forMs: number, day: string | null = null, installed = false) {
  const valid = salonCode(code)
  if (!valid) return
  storage.setJson(KEY, { code: valid, until: Date.now() + forMs, ...(day ? { day, installed } : {}) })
  listeners.forEach((l) => l())
}

/** The code waiting, if it is still fresh (an expired or broken one is forgotten here). */
export function waitingFromSalon(): string | null {
  const saved = storage.getJson<{ code?: unknown; until?: unknown }>(KEY)
  const code = saved ? salonCode(saved.code) : null
  if (code && typeof saved?.until === 'number' && Date.now() < saved.until) return code
  if (storage.get(KEY) !== null) storage.remove(KEY)
  return null
}

/** The day that came with the code, and whether it came through an install. */
export function waitingDay(): { day: string; installed: boolean } | null {
  const saved = storage.getJson<{ day?: unknown; installed?: unknown }>(KEY)
  const day = dayParam(saved?.day)
  return day ? { day, installed: saved?.installed === true } : null
}

/** Done with it: the salon opened, or the backend has no such salon. */
export function forgetFromSalon() {
  storage.remove(KEY)
}

/**
 * The salon's code (its number, or its link code) and day InstallReferrerPlugin found in the install referrer (never the
 * referrer itself), with when the person clicked the link (ms, 0 when Google gave none). `final`: Google answered (with
 * or without a code); false when its service couldn't be reached this time (asked again at the next start).
 */
interface ReferrerAnswer {
  code?: unknown
  /** The day the link named (yyyy-MM-dd), if it named one. */
  day?: unknown
  clickedAt?: unknown
  final?: unknown
}

interface InstallReferrerPlugin {
  read(): Promise<ReferrerAnswer>
}

const InstallReferrer = registerPlugin<InstallReferrerPlugin>('InstallReferrer')

/** The Android app with the plugin (an app from before native level 5 has none; the website never). */
export function canReadInstallReferrer(): boolean {
  return isApp() && Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('InstallReferrer')
}

/**
 * Once per install, at start: the salon code from Google Play's install referrer, kept for after sign-up. A referrer
 * clicked more than a day ago (an old install getting this app version later) opens nothing. Never fails.
 */
export async function readInstallReferrer(now = Date.now()): Promise<void> {
  if (!canReadInstallReferrer() || storage.get(READ_KEY) !== null) return
  try {
    const answer = await InstallReferrer.read()
    if (answer.final !== true) return   // Play's service not reachable now: the next start asks again
    storage.set(READ_KEY, '1')
    const code = salonCode(answer.code)
    const clickedAt = typeof answer.clickedAt === 'number' ? answer.clickedAt : 0
    if (code && clickedAt > 0 && now - clickedAt < INSTALL_FRESH_MS) keepFromSalon(code, FROM_INSTALL_FOR_MS, dayParam(answer.day), true)
  } catch {
    // No Play services, or it refused: nothing to open, and the app works as always
  }
}
