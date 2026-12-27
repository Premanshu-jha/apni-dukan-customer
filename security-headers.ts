/**
 * The security headers of the built site, worked out from the build's settings. One list for both servers of the
 * build: Caddy on Railway (the build writes them to dist/security-headers.caddy, which the Caddyfile imports) and
 * `vite preview`, which the end-to-end tests run, so every end-to-end test runs under the same policy.
 *
 * What the app loads, and from where:
 * - its own scripts, styles, icons and service worker ('self');
 * - the backend (VITE_API_URL): every API call;
 * - Cloudflare Turnstile (only when VITE_TURNSTILE_SITE_KEY is set): its script and its frame;
 * - Google's sign-in script, button and window (only when VITE_GOOGLE_CLIENT_ID is set, the website's "Continue with
 *   Google"; Google's own list: script /gsi/client, frames and requests /gsi/, styles /gsi/style);
 * - salon photos: signed links to Cloudflare R2 (PHOTO_ORIGIN, default any *.r2.cloudflarestorage.com address);
 * - support files: a video sent straight to R2 with a one-time link (connect-src) and played from a signed link
 *   (media-src), photos shown from signed links (img-src);
 * - Google's map (only when VITE_GOOGLE_MAPS_KEY is set): its script, pictures, calls, letters, frames, and workers it makes
 *   itself (blob:). The hosts are the ones Google lists; its 'unsafe-inline' and 'unsafe-eval' for scripts are left out.
 * Styles allow 'unsafe-inline': the map and the Turnstile widget set inline styles. Scripts never run inline.
 */
export interface HeaderSettings {
  VITE_API_URL?: string
  VITE_TURNSTILE_SITE_KEY?: string
  VITE_GOOGLE_CLIENT_ID?: string
  PHOTO_ORIGIN?: string
  VITE_GOOGLE_MAPS_KEY?: string
}

const TURNSTILE = 'https://challenges.cloudflare.com'
const GSI = 'https://accounts.google.com/gsi/'
const R2 = 'https://*.r2.cloudflarestorage.com'
const MAP_HOSTS = 'https://*.googleapis.com https://*.gstatic.com https://*.google.com'

/** The origin of a URL (the app falls back to these defaults, so does this). */
function originOf(url: string | undefined, fallback: string): string {
  try {
    return new URL(url || fallback).origin
  } catch {
    return new URL(fallback).origin
  }
}

export function securityHeaders(env: HeaderSettings): Record<string, string> {
  const api = originOf(env.VITE_API_URL, 'http://localhost:8080')
  const turnstile = env.VITE_TURNSTILE_SITE_KEY ? ` ${TURNSTILE}` : ''
  const google = Boolean(env.VITE_GOOGLE_CLIENT_ID)
  const photos = env.PHOTO_ORIGIN || R2
  const map = Boolean(env.VITE_GOOGLE_MAPS_KEY)
  const frames = [turnstile.trim(), google ? GSI : '', map ? 'https://*.google.com' : ''].filter(Boolean)
  const csp = [
    "default-src 'self'",
    `script-src 'self'${turnstile}${google ? ` ${GSI}client` : ''}${map ? ' https://maps.googleapis.com' : ''}`,
    `frame-src ${frames.join(' ') || "'none'"}`,
    `connect-src 'self' ${api} ${photos}${google ? ` ${GSI}` : ''}${map ? ` ${MAP_HOSTS}` : ''}`,
    `img-src 'self' data: blob: ${photos}${map ? ` ${MAP_HOSTS} https://*.googleusercontent.com` : ''}`,
    `media-src 'self' blob: ${photos}`,
    `style-src 'self' 'unsafe-inline'${google ? ` ${GSI}style` : ''}${map ? ' https://fonts.googleapis.com' : ''}`,
    `font-src 'self'${map ? ' https://fonts.gstatic.com' : ''}`,
    "manifest-src 'self'",
    `worker-src 'self'${map ? ' blob:' : ''}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ')
  return {
    'Content-Security-Policy': csp,
    'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Content-Type-Options': 'nosniff',
    // The location (salons near you, a saved place's address) and the microphone (a voice message to support) are used, by
    // this page only; everything else is off, for it and any frame in it
    'Permissions-Policy': 'geolocation=(self), camera=(), microphone=(self), payment=(), usb=(), midi=(), accelerometer=(), gyroscope=(), magnetometer=()',
  }
}

/** The same headers as a Caddyfile snippet (a `header` block), for the Caddyfile's `import`. */
export function caddyHeaders(headers: Record<string, string>): string {
  const lines = Object.entries(headers).map(([name, value]) => `\t${name} "${value}"`)
  return `# Written by the build from security-headers.ts. Do not edit: change security-headers.ts.\nheader {\n${lines.join('\n')}\n}\n`
}
