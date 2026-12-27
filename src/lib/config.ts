/** The Cloudflare Turnstile site key (public). Empty = no robot check (a local backend without a secret). */
export const TURNSTILE_SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) || ''

/** Where customers write for help and to ask for salons in their area. */
export const SUPPORT_EMAIL = (import.meta.env.VITE_SUPPORT_EMAIL as string | undefined) || 'support@clozest.in'

/**
 * Kirana shops, off by default (VITE_KIRANA_ENABLED=true turns them on; keep it the same as the backend's KIRANA_ENABLED).
 * The customer app has no kirana screens yet: when they are built, everything kirana shows only while this is true.
 */
export const KIRANA_ENABLED = import.meta.env.VITE_KIRANA_ENABLED === 'true'

/**
 * A kirana test build of the Play Store app (CI's android job on a kirana… branch, scripts/kirana-build.mjs): it shows
 * the "Kirana test build" label (components/TestBuildMark.tsx). False everywhere else.
 */
export const KIRANA_TEST_BUILD = import.meta.env.VITE_KIRANA_TEST_BUILD === 'true'

/**
 * The Google "web" OAuth client id (public) for Continue with Google on the email step: the website's button and, in the
 * Android app, the id Google's account picker is asked for (its idToken is made for this id; the backend's
 * GOOGLE_SIGN_IN_CLIENT_IDS must list it). Empty = the button never shows.
 */
export const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || ''

/**
 * Google's key for the map on the screen (the Maps JavaScript API). Public: every map on the web carries its own, so it is limited
 * at Google (our address, this one service, a daily quota). Empty = no map: the way to a salon is its address, distance and
 * direction, and a place is saved without a map.
 */
export const GOOGLE_MAPS_KEY = (import.meta.env.VITE_GOOGLE_MAPS_KEY as string | undefined) || ''
