import { test as base, expect, type BrowserContext } from '@playwright/test'
import { MockApi } from './mockApi'

/**
 * Every test gets its own fake backend, attached to the browser context, and fails if the page's
 * Content-Security-Policy blocked anything (`vite preview` sends the production headers, so the tests run under it).
 */
export const test = base.extend<{ api: MockApi; cspClean: void; orangePlacement: void }>({
  api: async ({ context }, use) => {
    const api = new MockApi()
    await api.attach(context)
    await use(api)
  },
  cspClean: [
    async ({ context }, use) => {
      const blocked: string[] = []
      context.on('console', (m) => {
        if (/Content Security Policy/i.test(m.text())) blocked.push(m.text())
      })
      await use()
      expect(blocked, 'blocked by the Content-Security-Policy').toEqual([])
    },
    { auto: true },
  ],
  // Where each orange goes (design-spec "Where each orange goes"), checked on the screen every test ends on: at most one
  // element filled with the main orange (action #f58a07) on top, and the light orange (accent #ffbe7b) never filling
  // anything bigger than an 18 px badge
  orangePlacement: [
    async ({ context }, use) => {
      await use()
      for (const page of context.pages()) {
        if (page.isClosed() || !page.url().startsWith('http')) continue
        const found = await page
          .evaluate(() => {
            const onTop = (el: Element) => {
              const r = el.getBoundingClientRect()
              if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false
              const x = Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1)
              const y = Math.min(Math.max(r.top + r.height / 2, 0), innerHeight - 1)
              const hit = document.elementFromPoint(x, y)
              return hit !== null && (hit === el || el.contains(hit))
            }
            const all = Array.from(document.querySelectorAll('body *'))
            const label = (el: Element) => (el.textContent ?? '').trim().slice(0, 40) || el.tagName
            const main = all.filter((el) => getComputedStyle(el).backgroundColor === 'rgb(245, 138, 7)' && onTop(el)).map(label)
            const bigLight = all
              .filter((el) => {
                const r = el.getBoundingClientRect()
                return getComputedStyle(el).backgroundColor === 'rgb(255, 190, 123)' && (r.width > 40 || r.height > 18) && onTop(el)
              })
              .map(label)
            // Peach is never behind white or light text: anything on it is navy (rgb 10, 31, 68)
            const lightOnPeach = all
              // (a dot under 12 px carries only screen-reader text, never visible letters)
              .filter((el) => getComputedStyle(el).backgroundColor === 'rgb(255, 190, 123)' && el.getBoundingClientRect().height >= 12 && (el.textContent ?? '').trim() !== '' && getComputedStyle(el).color !== 'rgb(10, 31, 68)')
              .map(label)
            return { main, bigLight, lightOnPeach }
          })
          .catch(() => null)
        if (!found) continue
        expect.soft(found.main.length, `more than one main-orange fill on ${page.url()}: ${found.main.join(' | ')}`).toBeLessThanOrEqual(1)
        expect.soft(found.bigLight, `light orange used as a large fill on ${page.url()}`).toEqual([])
        expect.soft(found.lightOnPeach, `light text on the light orange on ${page.url()}`).toEqual([])
      }
    },
    { auto: true },
  ],
})
export { expect }

/** Starts the test already signed in with a complete profile (and, unless told otherwise, a saved location). */
export async function signedIn(context: BrowserContext, api: MockApi, opts: { location?: boolean } = {}) {
  api.user = MockApi.completeUser()
  const session = api.savedSession()
  const withLocation = opts.location !== false
  await context.addInitScript(
    ([s, loc]) => {
      // Once per test (shared by all its tabs), so a reload or a second tab doesn't put the old token back.
      if (localStorage.getItem('e2e.seeded')) return
      localStorage.setItem('e2e.seeded', '1')
      localStorage.setItem('ad.session', s)
      if (loc) localStorage.setItem('ad.location', JSON.stringify({ lat: 28.627, lng: 77.372, accuracy: 30, at: Date.now() }))
    },
    [session, withLocation] as const,
  )
}

/** A language already chosen on this phone (English): what a returning person sees, so sign-in opens straight away. */
export async function languageKept(context: BrowserContext) {
  await context.addInitScript(() => {
    if (!localStorage.getItem('language')) localStorage.setItem('language', 'en')
  })
}
