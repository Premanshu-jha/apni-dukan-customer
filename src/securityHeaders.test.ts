import { describe, expect, it } from 'vitest'
import { securityHeaders } from '../security-headers'

const directive = (csp: string, name: string) => csp.split(';').map((d) => d.trim()).find((d) => d.startsWith(`${name} `)) ?? ''

describe('the security headers', () => {
  it('without a map key nothing of Google Maps is allowed, and no map tiles of anybody', () => {
    const csp = securityHeaders({ VITE_API_URL: 'https://api.example.com' })['Content-Security-Policy']
    expect(csp).not.toMatch(/google|gstatic|openstreetmap/)
    expect(directive(csp, 'img-src')).toBe("img-src 'self' data: blob: https://*.r2.cloudflarestorage.com")
    expect(directive(csp, 'connect-src')).toBe("connect-src 'self' https://api.example.com https://*.r2.cloudflarestorage.com")
    expect(directive(csp, 'media-src')).toBe("media-src 'self' blob: https://*.r2.cloudflarestorage.com")
    expect(directive(csp, 'worker-src')).toBe("worker-src 'self'")
  })

  it("with a map key: Google's map hosts, one script host, and still no inline or evaluated scripts; the key isn't in the policy", () => {
    const csp = securityHeaders({ VITE_API_URL: 'https://api.example.com', VITE_GOOGLE_MAPS_KEY: 'the-key' })['Content-Security-Policy']
    expect(directive(csp, 'script-src')).toBe("script-src 'self' https://maps.googleapis.com")
    expect(directive(csp, 'connect-src')).toBe("connect-src 'self' https://api.example.com https://*.r2.cloudflarestorage.com https://*.googleapis.com https://*.gstatic.com https://*.google.com")
    expect(directive(csp, 'img-src')).toBe("img-src 'self' data: blob: https://*.r2.cloudflarestorage.com https://*.googleapis.com https://*.gstatic.com https://*.google.com https://*.googleusercontent.com")
    expect(directive(csp, 'frame-src')).toBe('frame-src https://*.google.com')
    expect(directive(csp, 'style-src')).toBe("style-src 'self' 'unsafe-inline' https://fonts.googleapis.com")
    expect(directive(csp, 'font-src')).toBe("font-src 'self' https://fonts.gstatic.com")
    expect(directive(csp, 'worker-src')).toBe("worker-src 'self' blob:")
    expect(csp).not.toMatch(/unsafe-eval|the-key/)
  })

  it("opens Google's sign-in (script, frame, requests, styles: its /gsi/ paths only) only when a Google client id is set", () => {
    const off = securityHeaders({ VITE_API_URL: 'https://api.example.com' })['Content-Security-Policy']
    expect(off).not.toContain('accounts.google.com')
    expect(directive(off, 'frame-src')).toBe("frame-src 'none'")
    const on = securityHeaders({ VITE_API_URL: 'https://api.example.com', VITE_GOOGLE_CLIENT_ID: 'x.apps.googleusercontent.com' })['Content-Security-Policy']
    expect(directive(on, 'script-src')).toBe("script-src 'self' https://accounts.google.com/gsi/client")
    expect(directive(on, 'frame-src')).toBe('frame-src https://accounts.google.com/gsi/')
    expect(directive(on, 'connect-src')).toContain('https://accounts.google.com/gsi/')
    expect(directive(on, 'style-src')).toBe("style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style")
    const both = securityHeaders({ VITE_TURNSTILE_SITE_KEY: 'k', VITE_GOOGLE_CLIENT_ID: 'x' })['Content-Security-Policy']
    expect(directive(both, 'frame-src')).toBe('frame-src https://challenges.cloudflare.com https://accounts.google.com/gsi/')
  })
})
