import { CLOCK_OFFSET_MS, pinClock } from './clock'   // the fixed clock first, before anything reads the time
import { test as base, expect, type BrowserContext, type Page } from '@playwright/test'
import { MockApi } from './mockApi'

/**
 * Every test gets its own fake backend, attached to the browser context, and fails if the page's
 * Content-Security-Policy blocked anything (`vite preview` sends the production headers, so the tests run under it).
 */
export const test = base.extend<{ api: MockApi; cspClean: void; orangePlacement: void }>({
  // A sheet takes no tap in its first half second (ui.tsx Scrim). A person hasn't found the button by then; Playwright has: it waits
  page: async ({ page }, use) => {
    await page.addLocatorHandler(page.locator('[data-opening]'), async () => {})
    await use(page)
  },
  api: async ({ context }, use) => {
    // The page's clock is the test's: 11 am India time on the fixed day (clock.ts)
    await context.addInitScript(pinClock, CLOCK_OFFSET_MS)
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
  // Where each orange goes (design-spec "Where each orange goes"), checked on the screen every test ends on; specs call
  // expectOrangePlacement(page) on the screens the rules name
  orangePlacement: [
    async ({ context }, use) => {
      await use()
      for (const page of context.pages()) await expectOrangePlacement(page, { soft: true })
    },
    { auto: true },
  ],
})
export { expect }

/**
 * Where each orange goes (design-spec "Where each orange goes"), on the screen as it is now: at most one element filled
 * with the main orange (action #f58a07) on top, the light orange (accent #ffbe7b) never filling anything bigger than an
 * 18 px badge, and only navy text on it. `soft`: report and carry on (the end-of-test check).
 */
export async function expectOrangePlacement(page: Page, { soft = false }: { soft?: boolean } = {}) {
  if (page.isClosed() || !page.url().startsWith('http')) return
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
      // A pair of equal choices marked data-orange-pair (the kirana counter's Cash and UPI) is one action
      // (only marked pairs are merged: two unmarked buttons with the same words still count twice)
      const fills = all.filter((el) => getComputedStyle(el).backgroundColor === 'rgb(245, 138, 7)' && onTop(el))
      const pairs = new Set(fills.filter((el) => el.hasAttribute('data-orange-pair')).map((el) => `the pair "${el.getAttribute('data-orange-pair')}"`))
      const main = [...fills.filter((el) => !el.hasAttribute('data-orange-pair')).map(label), ...pairs]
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
  if (!found) return
  const check = soft ? expect.soft : expect
  check(found.main.length, `more than one main-orange fill on ${page.url()}: ${found.main.join(' | ')}`).toBeLessThanOrEqual(1)
  check(found.bigLight, `light orange used as a large fill on ${page.url()}`).toEqual([])
  check(found.lightOnPeach, `light text on the light orange on ${page.url()}`).toEqual([])
}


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

/** A phone whose own clock is wrong by so many ms (ahead: positive); the fake server's stays right. Before the page opens. */
export async function phoneClock(context: BrowserContext, api: MockApi, aheadBy: number) {
  api.phoneAheadBy = aheadBy
  await context.addInitScript(pinClock, aheadBy)
}

/** A language already chosen on this phone (English): what a returning person sees, so sign-in opens straight away. */
export async function languageKept(context: BrowserContext) {
  await context.addInitScript(() => {
    if (!localStorage.getItem('language')) localStorage.setItem('language', 'en')
  })
}

/** "11:20 AM": so many minutes after this start, in India, worked out here and not taken from an answer. */
export const minutesAfter = (startsAt: unknown, minutes: number): string => {
  const ist = new Date(Date.parse(String(startsAt)) + (330 + minutes) * 60_000)
  return `${ist.getUTCHours() % 12 || 12}:${String(ist.getUTCMinutes()).padStart(2, '0')} ${ist.getUTCHours() < 12 ? 'AM' : 'PM'}`
}
