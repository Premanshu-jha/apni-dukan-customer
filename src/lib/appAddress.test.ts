import { describe, expect, it } from 'vitest'
import config from '../../capacitor.config'
import { BUSINESS } from './business'
import { linkTarget } from './appEvents'

// The Play Store app's own address (capacitor.config.ts server.hostname): what the backend's CORS list, Turnstile and
// the R2 bucket's CORS see. It must be ours (under clozest.in, so nobody else can ever own it) and must not be the
// website's, which is a separate static page.
describe("the app's own address", () => {
  it('is app.clozest.in, ours and not the website', () => {
    expect(config.server?.hostname).toBe('app.clozest.in')
    expect(config.server?.androidScheme).toBe('https')
    expect(config.server?.hostname).not.toBe(new URL(BUSINESS.website).host)
  })

  it('leaves shared links to the website opening in the app', () => {
    const website = new URL(BUSINESS.website).host
    expect(linkTarget('https://clozest.in/salons/abc?x=1#top', website)).toBe('/salons/abc?x=1#top')
    // The app's own address is never a link anyone shares
    expect(linkTarget('https://app.clozest.in/salons/abc', website)).toBeNull()
  })
})
