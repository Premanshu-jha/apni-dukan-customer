import { describe, expect, it } from 'vitest'
import { securityHeaders } from '../security-headers'

const directive = (csp: string, name: string) => csp.split(';').map((d) => d.trim()).find((d) => d.startsWith(`${name} `)) ?? ''

describe('the security headers and the map tiles', () => {
  it("allows OpenStreetMap's tiles by default, and only images from there (no scripts or calls)", () => {
    const csp = securityHeaders({ VITE_API_URL: 'https://api.example.com' })['Content-Security-Policy']
    expect(directive(csp, 'img-src')).toBe("img-src 'self' data: blob: https://*.r2.cloudflarestorage.com https://tile.openstreetmap.org")
    expect(directive(csp, 'connect-src')).toBe("connect-src 'self' https://api.example.com https://*.r2.cloudflarestorage.com")
    expect(directive(csp, 'media-src')).toBe("media-src 'self' blob: https://*.r2.cloudflarestorage.com")
  })

  it('a tile server with sub-domains ({s}) is allowed on any of them', () => {
    const csp = securityHeaders({ VITE_MAP_TILES: 'https://{s}.tiles.example.org/{z}/{x}/{y}.png' })['Content-Security-Policy']
    expect(directive(csp, 'img-src')).toContain('https://*.tiles.example.org')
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
