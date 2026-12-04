import { afterEach, describe, expect, it, vi } from 'vitest'

const platform = vi.hoisted(() => ({ app: false }))
vi.mock('../lib/platform', async (original) => ({
  ...(await original<typeof import('../lib/platform')>()),
  isApp: () => platform.app,
}))

import { firstVisitNext } from './guards'

// A first-time visitor, after the language: the website shows About; the Play Store app goes straight to Sign in.
describe('where a first-time visitor goes', () => {
  afterEach(() => {
    platform.app = false
  })

  it('is About on the website', () => {
    expect(firstVisitNext()).toBe('/about')
  })

  it('is Sign in in the Play Store app', () => {
    platform.app = true
    expect(firstVisitNext()).toBe('/signin')
  })
})
