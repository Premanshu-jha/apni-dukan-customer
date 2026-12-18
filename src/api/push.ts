import { isApp } from '../lib/platform'
import { watchForUpdates } from '../lib/swUpdate'
import { api } from './client'
import { deviceLimited, retryAfterLimit } from './pushLimit'
import { appPushBuilt, appPushOn, claimAppPush, clearAppNotifications, dropAppPush, turnOffAppPush, turnOnAppPush } from './appPush'

/**
 * Notifications for booking messages. On the website: browser notifications (Web Push), with the backend's VAPID
 * key. In the Play Store app: Firebase Cloud Messaging (appPush.ts); every function here hands over to it there, so
 * the screens ask the same questions in both.
 */

export function pushSupported(): boolean {
  if (isApp()) return appPushBuilt()
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

/** iPhone Safari offers notifications only to an app added to the Home Screen. */
export function needsHomeScreen(): boolean {
  if (isApp()) return false
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent)
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  return ios && !standalone && !pushSupported()
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4)
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

/**
 * Registers the service worker: notifications, the offline page and new versions (see lib/swUpdate). Registered
 * wherever service workers exist, also where notifications don't (an iPhone browser tab).
 */
export async function registerWorker(): Promise<ServiceWorkerRegistration | null> {
  // The app: no service worker (it opens without the network from its own files, gets messages through Firebase and
  // new versions through the Play Store)
  if (isApp() || !('serviceWorker' in navigator)) return null
  try {
    const reg = await navigator.serviceWorker.register('/sw.js')
    watchForUpdates(reg)
    return reg
  } catch {
    return null
  }
}

/** Whether notifications are on for this browser, or for this phone in the app. */
export async function pushIsOn(): Promise<boolean> {
  if (isApp()) return appPushOn()
  return Boolean(await currentSubscription())
}

/** The current subscription, if notifications are on for this browser (the website). */
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (isApp() || !pushSupported()) return null
  const reg = await navigator.serviceWorker.getRegistration()
  return (await reg?.pushManager.getSubscription()) ?? null
}

export type PushResult = 'on' | 'denied' | 'unsupported' | 'not-configured'

/** Asks for permission, subscribes and tells the backend. */
export async function turnOnPush(): Promise<PushResult> {
  if (isApp()) return turnOnAppPush()
  if (!pushSupported()) return 'unsupported'
  const { publicKey } = await api<{ publicKey: string | null }>('GET', '/api/v1/push/public-key')
  if (!publicKey) return 'not-configured'
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return 'denied'
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await registerWorker())
  if (!reg) return 'unsupported'
  await navigator.serviceWorker.ready
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }))
  try {
    await api<void>('POST', '/api/v1/me/push-subscriptions', { body: sub.toJSON() })
  } catch (e) {
    // The new-device limit (429): no error, the subscription kept, saved again after Retry-After and at the next start
    if (deviceLimited(e)) {
      retryAfterLimit(e, claimSubscription)
      return 'on'
    }
    // The backend doesn't have it: drop it here too, so the switch never says On for a dead subscription
    await sub.unsubscribe().catch(() => false)
    throw e
  }
  return 'on'
}

/** Stops notifications for this browser (also called before signing out). Never throws. */
export async function turnOffPush(): Promise<void> {
  if (isApp()) return turnOffAppPush()
  try {
    const sub = await currentSubscription()
    if (!sub) return
    await api<void>('DELETE', '/api/v1/me/push-subscriptions', { body: { endpoint: sub.endpoint } }).catch(() => {})
    await sub.unsubscribe()
  } catch {
    /* best effort */
  }
}

/**
 * The browser's subscription belongs to whoever was signed in when it was made. After a sign-in, claim it for
 * this person (the backend moves an existing address to the caller), so nobody gets someone else's messages.
 */
export async function claimSubscription(): Promise<void> {
  if (isApp()) return claimAppPush()
  try {
    const sub = await currentSubscription()
    if (sub) await api<void>('POST', '/api/v1/me/push-subscriptions', { body: sub.toJSON() })
  } catch (e) {
    // The new-device limit: tried again after Retry-After (and at the next start); anything else, best effort
    if (deviceLimited(e)) retryAfterLimit(e, claimSubscription)
    /* best effort: the switch on Profile shows the real state */
  }
}

/** The session ended without a sign-out call (refused refresh): drop this browser's subscription. Never throws. */
export async function dropBrowserSubscription(): Promise<void> {
  if (isApp()) return dropAppPush()
  try {
    await (await currentSubscription())?.unsubscribe()
  } catch {
    /* nothing more to do */
  }
}

/** Closes this app's notifications still in the phone's tray (sign-out: the next person mustn't read them). */
export async function closeShownNotifications(): Promise<void> {
  if (isApp()) return clearAppNotifications()
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    for (const n of (await reg?.getNotifications()) ?? []) n.close()
  } catch {
    /* nothing more to do */
  }
}
