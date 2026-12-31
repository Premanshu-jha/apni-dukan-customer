import type { BrowserContext, Locator, Page } from '@playwright/test'
import { addDays, istInstant, MockApi, todayIst } from './mockApi'
import { expect, languageKept, signedIn, test } from './helpers'

/**
 * The ten premium movements, by what people will obviously try (Kabir's table; docs/scenarios.md PM10 to PM59). Every movement
 * the page starts is noted (`moved`), so that "nothing plays" can be told from "too quick to see". Real touches where a finger
 * matters. How smooth it is, and TalkBack, aren't tested here.
 */
interface Seen {
  what: string
  ms: number
}
declare global {
  interface Window {
    moved: Seen[]
    ticks: number
  }
}

/** Notes every movement: what it was on, and for how long. */
async function watch(context: BrowserContext) {
  await context.addInitScript(() => {
    window.moved = []
    const real = Element.prototype.animate
    Element.prototype.animate = function (...a) {
      const names: [string, string][] = [['[data-marker]', 'marker'], ['[data-photo-copy], [data-photo-copy] *', 'photo'], ['[data-slide]', 'slide'], ['[data-roll] *', 'roll'], ['[data-fill]', 'hold'], ['[data-loader]', 'loader'], ['[data-tick]', 'tick'], ['[data-filled], [aria-hidden]:has(> svg)', 'heart'], ['[data-screen]', 'screen'], ['[role=dialog], [data-leaving] *', 'panel'], ['main, main *', 'content']]
      window.moved.push({ what: names.find(([css]) => this.matches(css))?.[1] ?? this.tagName, ms: Number((a[1] as KeyframeAnimationOptions).duration) })
      return real.apply(this, a)
    }
  })
}
const moved = (page: Page, what?: string) => page.evaluate((w) => window.moved.filter((m) => !w || m.what === w).length, what)
const forget = (page: Page) => page.evaluate(() => void (window.moved = []))
/** Nothing moves any more (a spinner may turn). */
const quiet = (page: Page) => expect.poll(() => page.evaluate(() => document.getAnimations().filter((a) => !(a instanceof CSSAnimation) && a.playState === 'running').length)).toBe(0)
/** Nor is anything drawn for a movement left behind. */
async function atRest(page: Page) {
  await quiet(page)
  await expect(page.locator('[data-photo-copy], [data-leaving], [data-roll] > *, [data-behind]')).toHaveCount(0)
}
async function finger(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points })
  return { down: (x: number, y: number) => send('touchStart', [{ x, y }]), move: (x: number, y: number) => send('touchMove', [{ x, y }]), up: () => send('touchEnd', []) }
}
const middle = (b: { x: number; y: number; width: number; height: number } | null) => [b!.x + b!.width / 2, b!.y + b!.height / 2] as const

const pic = (n: number, w = 800, h = 600) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="hsl(${n * 50},40%,40%)"/><!--${n}--></svg>`)}`
/** Twelve salons with photos, in three price groups; s1's page has four photos. */
function city(api: MockApi, photo: string | null = pic(0)) {
  const one = api.salons[0]
  api.salons = Array.from({ length: 12 }, (_, i) => ({ ...one, id: i === 0 ? 's1' : `x${i}`, name: `Salon ${i}`, distanceKm: 0.8 + i / 10, distanceMetres: 800 + i * 100, photoUrl: photo, photoSmallUrl: photo, priceGroup: ['MID', 'POCKET', 'HIGHER'][i % 3] }))
  api.salonPhoto = pic(0)
  api.insidePhotos = [pic(1), pic(2), pic(3)]
}
const card = (page: Page, id = 's1') => page.locator(`a[data-salon="${id}"]`)
/** Its answer waits until it is let go. */
async function hold(context: BrowserContext, url: RegExp, method = 'GET') {
  let go!: () => void
  const waits = new Promise<void>((r) => (go = r))
  await context.route(url, async (route) => {
    if (route.request().method() === method) await waits
    await route.fallback()
  })
  return go
}
const cancels = (api: MockApi) => api.calls.filter((c) => c.method === 'POST' && c.path.endsWith('/cancel')).length
const largeText = (context: BrowserContext, lang: string, percent: number) => context.addInitScript(([l, p]) => {
  localStorage.setItem('language', l as string)
  document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${p}%` })
}, [lang, percent] as const)
/** Starts in half an hour, booked long enough ago: cancelling it is late. */
const lateSoon = (api: MockApi) => api.makeBooking('b1', ['v1'], new Date(Date.now() + 30 * 60_000).toISOString(), new Date(Date.now() - 20 * 60_000).toISOString())
async function openCancel(page: Page, api: MockApi, startsAt = istInstant(addDays(todayIst(), 1), '17:15')) {
  api.bookings.push(api.makeBooking('b1', ['v1'], startsAt, new Date(Date.now() - 20 * 60_000).toISOString()))
  await page.goto('/bookings/b1')
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
}
/**
 * While `act` runs, and half a second more, something is asked in every frame; answers how many said yes. `drawn`: asked after
 * what the page puts right between its layout and the drawing (a ResizeObserver: this one is younger, so it is told after the app's).
 */
async function everyFrame(page: Page, wrong: () => boolean, act: () => Promise<unknown>, { drawn = false } = {}) {
  await page.evaluate(([f, drawn]) => {
    const [ask, w] = [new Function(`return (${f})()`), window as unknown as { asked: number; wrong: number; ask: boolean }]
    Object.assign(w, { asked: 0, wrong: 0, ask: true })
    const now = () => {
      w.asked++
      if (ask()) w.wrong++
    }
    const probe = document.body.appendChild(document.createElement('i'))
    probe.style.cssText = 'position:fixed;visibility:hidden;width:1px;height:1px'
    if (drawn) new ResizeObserver(now).observe(probe)
    const look = () => {
      if (drawn) probe.style.width = probe.style.width === '1px' ? '2px' : '1px'
      else now()
      if (!w.ask) probe.remove()
      if (w.ask) requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  }, [wrong.toString(), drawn] as const)
  await act()
  await page.waitForTimeout(500)
  const { asked, wrong: n } = await page.evaluate(() => {
    const w = window as unknown as { asked: number; wrong: number; ask: boolean }
    w.ask = false
    return { asked: w.asked, wrong: w.wrong }
  })
  expect(asked).toBeGreaterThan(10)
  return n
}
/** A finger on "Hold to cancel" for so long; whether "Yes, cancel it" had its outline in any frame of the moment after. */
async function litAfter(page: Page, ms: number) {
  const f = await finger(page)
  await f.down(...middle(await page.getByRole('button', { name: 'Hold to cancel' }).boundingBox()))
  await page.waitForTimeout(ms)
  const seen = page.getByRole('button', { name: 'Yes, cancel it' }).evaluate(async (el) => {
    let lit = false
    for (const from = performance.now(); performance.now() - from < 700; ) {
      await new Promise(requestAnimationFrame)
      lit ||= getComputedStyle(el).outlineStyle === 'solid'
    }
    return lit
  })
  await f.up()
  return seen
}
const ready = (page: Page) => expect(page.locator('[data-opening]')).toHaveCount(0)

test.beforeEach(async ({ page, context, api }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await watch(context)
  await signedIn(context, api)
  await languageKept(context)
})

test('PM10, PM11 a first read: grey shapes, then both cross; a return, a refresh and a failure', async ({ page, context, api }) => {
  city(api)
  const go = await hold(context, /\/salons\/list\?/)
  await page.goto('/')
  await expect(page.getByText('Looking for salons')).toBeVisible()
  expect(await moved(page, 'content')).toBe(0)
  go()
  await expect(card(page)).toBeVisible()
  expect(await moved(page, 'content')).toBeGreaterThan(0)
  await atRest(page)
  await expect(page.getByText('Looking for salons')).toHaveCount(0)
  // Another tab and back: kept, nothing plays in the list
  await page.getByRole('link', { name: 'Bookings', exact: true }).click()
  await expect(page.getByText(/No upcoming/i).first()).toBeVisible()
  await atRest(page)
  await forget(page)
  await page.getByRole('link', { name: 'Home', exact: true }).click()
  await expect(card(page)).toBeVisible()
  await atRest(page)
  expect(await moved(page, 'content')).toBe(0)
  await forget(page)
  // A refresh on coming back to the app
  await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')) })
  await page.waitForTimeout(500)
  expect(await moved(page)).toBe(0)
})

test('PM12 a first read that fails: the error in the shapes’ place, and Try again', async ({ page, context, api }) => {
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(addDays(todayIst(), 1), '17:15')))
  let fail = true
  await context.route(/\/bookings\/b1$/, (r) => (fail && r.request().resourceType() !== 'document' ? r.fulfill({ status: 500, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"code":"INTERNAL_ERROR","message":"Something went wrong","details":{}}' }) : r.fallback()))
  await page.goto('/bookings/b1')
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible({ timeout: 15_000 })
  await atRest(page)
  await expect(page.locator('main .animate-pulse')).toHaveCount(0)
  fail = false
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('button', { name: 'Cancel booking' })).toBeVisible()
  await atRest(page)
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0)
})

test('PM13 Home, Bookings, You quickly: the line ends under the last one, exactly', async ({ page, api }) => {
  city(api)
  await page.goto('/')
  await expect(card(page)).toBeVisible()
  expect(await moved(page, 'marker')).toBe(0)
  for (const name of ['Bookings', 'You', 'Bookings', 'You']) await page.locator('nav').getByRole('link', { name, exact: true }).tap()
  await expect(page).toHaveURL(/\/profile$/)
  await atRest(page)
  const under = async () => {
    const [line, place] = await Promise.all([page.locator('nav [data-marker]').boundingBox(), page.locator('nav [data-mark="/profile"]').boundingBox()])
    return Math.max(Math.abs(line!.x - place!.x), Math.abs(line!.width - place!.width), Math.abs(line!.y - place!.y))
  }
  expect(await under()).toBeLessThan(0.6)
  // Larger text and a turned phone: put there again, without sliding
  await forget(page)
  await page.evaluate(() => { document.documentElement.style.fontSize = '130%' })
  await page.setViewportSize({ width: 640, height: 360 })
  await expect.poll(under).toBeLessThan(0.6)
  expect(await moved(page, 'marker')).toBe(0)
})

test('PM58 another tab opens at its top on a low phone, on the first visit and later; Back, a refresh, the open tab and the opened card keep their place', async ({ page, context, api }) => {
  // Low: three grey bookings are taller than it
  await page.setViewportSize({ width: 360, height: 560 })
  city(api)
  for (let i = 1; i < 13; i++) api.bookings.push(api.makeBooking(`b${i}`, ['v1'], istInstant(addDays(todayIst(), 1 + (i % 6)), '17:15'), new Date(Date.now() - 20 * 60_000).toISOString()))
  const nav = page.getByRole('navigation', { name: 'Main' })
  const tab = (name: string) => nav.getByRole('link', { name, exact: true })
  const title = (name: string) => page.getByRole('heading', { level: 1, name, exact: true })
  const at = () => page.evaluate(() => Math.round(scrollY))
  const down = async (to: number) => {
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeGreaterThan(to)
    await page.evaluate((y) => scrollTo(0, y), to)
    expect(await at()).toBe(to)
  }
  const go = await hold(context, /\/bookings\?/)
  await page.goto('/profile')
  await expect(title('You')).toBeVisible()
  await down(500)
  await tab('Bookings').tap()
  await expect(page.locator('main .animate-pulse').first()).toBeVisible()
  expect(await at()).toBe(0)
  go()
  await expect(page.locator('main .animate-pulse')).toHaveCount(0)
  await expect(title('My bookings')).toBeInViewport()
  expect(await at()).toBe(0)
  await page.goBack()
  await expect.poll(at).toBe(500)
  // Read before; the tab that is open, and a refresh, leave it there
  await tab('Bookings').tap()
  await expect(title('My bookings')).toBeInViewport()
  expect(await at()).toBe(0)
  await down(600)
  await tab('Bookings').tap()
  await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')) })
  await page.waitForTimeout(400)
  expect(await at()).toBe(600)
  // Home too, and its card stands where it was after the salon's page
  await tab('Home').tap()
  await expect(card(page)).toBeVisible()
  expect(await at()).toBe(0)
  const one = page.locator('a[data-salon]').nth(4)
  await one.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  expect(await at()).toBeGreaterThan(500)
  const stood = (await one.boundingBox())!.y
  await one.tap()
  await expect(page).toHaveURL(/\/salons\//)
  await atRest(page)
  await page.goBack()
  await expect.poll(async () => Math.abs((await one.boundingBox())!.y - stood)).toBeLessThan(2)
  // The same from the Home tab, when the salon's page led on to another tab (a link there)
  await one.tap()
  await expect(page).toHaveURL(/\/salons\//)
  await atRest(page)
  await page.evaluate(() => {
    history.pushState({ idx: 9, key: 'there' }, '', '/bookings')
    window.dispatchEvent(new PopStateEvent('popstate', { state: history.state }))
  })
  await expect(title('My bookings')).toBeVisible()
  await tab('Home').tap()
  await expect.poll(async () => Math.abs((await one.boundingBox())!.y - stood)).toBeLessThan(2)
})

test('PM59 Saved, Messages, "Past" and "Move to another time" open at their top on a low phone, from their grey shapes on; Back to Saved keeps its place', async ({ page, context, api }) => {
  await page.setViewportSize({ width: 360, height: 560 })
  city(api)
  for (let i = 1; i < 12; i++) api.saving.add(`x${i}`, { savedAt: '2026-12-01T06:00:00Z' })
  for (let i = 1; i < 13; i++) api.bookings.push(api.makeBooking(`b${i}`, ['v1'], istInstant(addDays(todayIst(), 1 + (i % 6)), '17:15'), new Date(Date.now() - 20 * 60_000).toISOString()))
  api.inbox = Array.from({ length: 12 }, (_, i) => ({ id: `n${i}`, type: 'BOOKING_CONFIRMED', title: `Booking confirmed ${i}`, body: 'Shine Unisex Salon', url: null, sentAt: new Date(Date.now() - i * 60_000).toISOString(), read: true }))
  const at = () => page.evaluate(() => Math.round(scrollY))
  const shapes = page.locator('main .animate-pulse')
  /** Tapped with the page scrolled as far as it is still in sight: at the top while it is read, and when it has come. */
  const opens = async (what: Locator, read: RegExp) => {
    await atRest(page)
    const go = await hold(context, read)
    await what.evaluate((el) => window.scrollBy(0, el.closest('header') ? 1000 : el.getBoundingClientRect().top - 80))
    expect(await at()).toBeGreaterThan(5)
    await what.tap()
    await expect(shapes.first()).toBeVisible()
    expect(await at()).toBe(0)
    go()
    await expect(shapes).toHaveCount(0)
    expect(await at()).toBe(0)
  }
  await page.goto('/')
  await expect(card(page)).toBeVisible()
  await opens(page.locator('main a[href="/saved"]').first(), /\/me\/saved-salons/)
  // Back to it from a salon: where it was left
  await page.evaluate(() => scrollTo(0, 600))
  await page.locator('a[data-salon]').nth(3).evaluate((el: HTMLElement) => el.click())
  await expect(page).toHaveURL(/\/salons\//)
  await page.goBack()
  await expect.poll(at).toBe(600)
  await page.goto('/bookings')
  await expect(page.locator('main a[href="/bookings/b1"]')).toBeVisible()
  await opens(page.getByRole('link', { name: /^Messages/ }), /\/me\/notifications\?app=customer$/)
  await page.goto('/bookings')
  await expect(page.locator('main a[href="/bookings/b1"]')).toBeVisible()
  await opens(page.getByRole('button', { name: 'Past', exact: true }), /\/bookings\/past|\/bookings\?.*[Pp]ast/)
  await page.goto('/bookings/b1')
  await opens(page.getByRole('link', { name: 'Move to another time' }).or(page.getByRole('button', { name: 'Move to another time' })), /\/slots/)
})

test('PM14 price tabs: line and row end at the open one', async ({ page, api }) => {
  city(api)
  await page.goto('/')
  const tabs = page.getByRole('tab')
  await expect(tabs).toHaveCount(4)
  await tabs.nth(3).tap()
  await tabs.nth(1).tap()
  await tabs.nth(3).tap()
  await atRest(page)
  await expect(tabs.nth(3)).toHaveAttribute('aria-selected', 'true')
  await expect(tabs.nth(3)).toBeInViewport({ ratio: 1 })
  const [line, tab] = [await page.getByRole('tablist').locator('[data-marker]').boundingBox(), await tabs.nth(3).locator('[data-mark]').boundingBox()]
  expect(Math.abs(line!.x - tab!.x)).toBeLessThan(0.6)
  expect(Math.abs(line!.width - tab!.width)).toBeLessThan(0.6)
})

test('PM15, PM16 the heart: a double tap saves once; without internet it empties and says so', async ({ page, context, api }) => {
  await page.goto('/salons/s1')
  const heart = page.getByRole('button', { name: 'Save this salon' })
  // The second tap of a double tap, while the first is on its way
  const answer = await hold(context, /\/saved-salons\/s1$/, 'PUT')
  const at = middle(await heart.boundingBox())
  await page.touchscreen.tap(...at)
  await page.waitForTimeout(120)
  await page.touchscreen.tap(...at)
  answer()
  await expect(page.getByText("Saved. It's on your Home now.")).toBeVisible()
  expect(api.calls.filter((c) => c.path.includes('/saved-salons/')).map((c) => c.method)).toEqual(['PUT'])
  expect(await moved(page, 'heart')).toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.locator('button[aria-pressed=false]').filter({ hasText: /^Save$/ })).toBeVisible()
  await atRest(page)
  await context.setOffline(true)
  await page.locator('button[aria-pressed=false]').filter({ hasText: /^Save$/ }).click()
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
  await expect(page.locator('button[aria-pressed=false]').filter({ hasText: /^Save$/ })).toBeVisible()
  await atRest(page)
  await expect(page.locator('[data-filled]')).toHaveCount(0)
})

test('PM15 two taps on Save in one moment, before it can be drawn as saving: sent once', async ({ page, api }) => {
  await page.goto('/salons/s1')
  await page.getByRole('button', { name: 'Save this salon' }).evaluate((b: HTMLButtonElement) => {
    b.click()
    b.click()
  })
  await expect(page.getByText("Saved. It's on your Home now.")).toBeVisible()
  expect(api.calls.filter((c) => c.path.includes('/saved-salons/')).map((c) => c.method)).toEqual(['PUT'])
})

test('PM18 the second half of a double tap falls on the page’s photo, already drawn: it opens no photo', async ({ page, api }) => {
  city(api)
  await page.goto('/')
  await expect.poll(() => card(page).locator('img').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true)
  // Read once, so that its photos are there from the page's first frame
  await card(page).click()
  await expect(page.locator('[data-photos]')).toBeVisible()
  await atRest(page)
  await page.goBack()
  await expect(card(page)).toBeVisible()
  // Its photo where the page's own comes: under the bar, 240 px high
  await card(page).evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - 100))
  const [x, y] = [180, (await card(page).boundingBox())!.y + 60]
  const second = await page.evaluate(async ([x, y]) => {
    document.elementFromPoint(x, y)!.closest('a')!.click()
    const from = performance.now()
    for (;;) {
      await new Promise(requestAnimationFrame)
      const photo = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-photos] button')
      if (photo) {
        photo.click()
        return performance.now() - from
      }
      if (performance.now() - from > 3000) return Infinity
    }
  }, [x, y])
  // It was on the photo, as soon as a double tap is
  expect(second).toBeLessThan(290)
  await atRest(page)
  await expect(page).toHaveURL(/\/salons\/s1$/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('PM17 the page left by a link while the photo is over it: the photo goes with it', async ({ page, context, api }) => {
  city(api)
  await page.goto('/')
  await expect.poll(() => card(page).locator('img').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true)
  const go = await hold(context, /\/api\/v1\/salons\/s1(\?|$)/)
  await card(page).click()
  await expect(page.locator('[data-photo-copy]')).toHaveCount(1)
  // Looked at in the new page's first frames: a second later a photo that no page took would be cleared away in any case
  const left = await page.getByRole('link', { name: 'Help' }).evaluate(async (a: HTMLElement) => {
    a.click()
    while (!location.pathname.startsWith('/help') || document.querySelector('[data-photo-place]')) await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    return document.querySelectorAll('[data-photo-copy]').length
  })
  expect(left).toBe(0)
  go()
})

test('PM17, PM18, PM19 the card’s photo: grows once, its double tap opens no photo, Back midway leaves nothing', async ({ page, context, api }) => {
  city(api)
  await page.goto('/')
  await expect.poll(() => card(page).locator('img').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true)
  await page.evaluate(() => window.scrollTo(0, 120))
  const at = (await card(page).boundingBox())!.y
  const go = await hold(context, /\/api\/v1\/salons\/s1(\?|$)/)
  const [x, y] = [180, (await card(page).boundingBox())!.y + 60]
  await page.touchscreen.tap(x, y)
  await expect(page.locator('[data-photo-copy]')).toHaveCount(1)
  // Back while it grows, or waits: gone at once, the list where it was
  await page.goBack()
  await expect(page.locator('[data-photo-copy]')).toHaveCount(0)
  await expect.poll(async () => Math.round((await card(page).boundingBox())!.y - at)).toBe(0)
  go()
  // Twice quickly, on the place where the page's photos come
  await page.touchscreen.tap(x, y)
  await page.touchscreen.tap(x, y)
  await expect(page.getByRole('heading', { level: 2, name: 'Shine Unisex Salon' })).toBeVisible()
  await atRest(page)
  await expect(page).toHaveURL(/\/salons\/s1$/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  // It opened at its top, the photos right under the bar
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  // After that first moment a tap on a photo opens it
  await page.waitForTimeout(320)
  await page.locator('[data-photos] button').first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('PM20 a card without a photo, or one not loaded yet: the page opens without growing', async ({ page, context, api }) => {
  city(api, 'http://api.test/pictures/slow')
  await context.route('http://api.test/pictures/**', () => {})
  await page.goto('/')
  await card(page).click()
  await expect(page.getByRole('heading', { level: 2, name: 'Shine Unisex Salon' })).toBeVisible()
  expect(await moved(page, 'photo')).toBe(0)
})

test('PM21, PM22 photos: a slow pull and back, past the last one, a swipe; at rest only one is drawn', async ({ page, api }) => {
  city(api)
  await page.goto('/salons/s1?photo=1')
  const big = page.getByRole('dialog')
  await expect(big.getByRole('heading', { name: 'Photo 1 of 4' })).toBeVisible()
  const f = await finger(page)
  const swipe = async (from: number, to: number, then?: number) => {
    await f.down(from, 320)
    for (let i = 1; i <= 8; i++) await f.move(from + ((to - from) * i) / 8, 320)
    if (then !== undefined) await f.move(then, 320)
    // The browser hands over the last move with its next frame
    const x = await big.locator('[data-slide=shown]').evaluate((el) => new Promise<number>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(new DOMMatrixReadOnly(getComputedStyle(el).transform).m41)))))
    await f.up()
    return x
  }
  // Far, then changed her mind
  await swipe(280, 180, 270)
  await expect(big.locator('[data-slide]')).toHaveCount(1)
  await expect(big.getByRole('heading', { name: 'Photo 1 of 4' })).toBeVisible()
  // Before the first: a short pull only
  expect(await swipe(60, 300)).toBeLessThanOrEqual(48)
  await expect(big.locator('[data-slide]')).toHaveCount(1)
  await expect(big.getByRole('heading', { name: 'Photo 1 of 4' })).toBeVisible()
  // The photo follows, and the next one comes
  expect(await swipe(280, 160)).toBeCloseTo(-110, 0)
  await expect(big.getByRole('heading', { name: 'Photo 2 of 4' })).toBeVisible()
  await expect(big.locator('[data-slide]')).toHaveCount(1)
  expect(await big.locator('[data-slide]').evaluate((el) => getComputedStyle(el).transform)).toBe('none')
})

test('PM22 swipes and arrows, both ways: no other photo ever lies over the one that is shown', async ({ page, api }) => {
  city(api)
  await page.goto('/salons/s1?photo=1')
  const big = page.getByRole('dialog')
  await expect(big.getByRole('heading', { name: 'Photo 1 of 4' })).toBeVisible()
  const f = await finger(page)
  const over = () => {
    const [shown, ...others] = Array.from(document.querySelectorAll('[data-slide]')).sort((a) => (a.getAttribute('data-slide') === 'shown' ? -1 : 1)).map((el) => el.getBoundingClientRect().left)
    return others.some((x) => Math.abs(x - shown) < 180)
  }
  for (const [to, how] of [[2, 'swipe'], [3, 'arrow'], [2, 'swipe'], [1, 'arrow']] as const) {
    const on = Number(/\d/.exec((await big.getByRole('heading').innerText()))![0]) < to
    expect(await everyFrame(page, over, async () => {
      if (how === 'arrow') return big.getByRole('button', { name: on ? 'Next photo' : 'Previous photo' }).tap()
      await f.down(on ? 280 : 80, 320)
      for (let i = 1; i <= 6; i++) await f.move((on ? 280 : 80) + (on ? -25 : 25) * i, 320)
      await f.up()
    }), `${how} to ${to}`).toBe(0)
    await expect(big.getByRole('heading', { name: `Photo ${to} of 4` })).toBeVisible()
    await expect(big.locator('[data-slide]')).toHaveCount(1)
  }
})

test('PM24 quick ticks and unticks: the total is right at rest; a price read again never rolls', async ({ page, context }) => {
  const read = page.waitForResponse(/\/salons\/s1\/services/).then((r) => r.json() as Promise<{ id: string; pricePaise: number }[]>)
  await page.goto('/salons/s1')
  const boxes = page.locator('input.tick')
  await boxes.nth(0).check()
  await expect(page.locator('[data-amount]')).toHaveText('₹200')
  expect(await moved(page, 'roll')).toBe(0)
  for (const [i, on] of [[1, true], [2, true], [2, false], [1, false], [1, true]] as const) await boxes.nth(i).setChecked(on)
  expect(await moved(page, 'roll')).toBeGreaterThan(0)
  await expect(page.getByText('2 services · ₹300', { exact: true })).toBeVisible()
  await atRest(page)
  await expect(page.getByText('2 services · ₹300', { exact: true })).toBeVisible()
  await forget(page)
  // The salon raised a price: read again when she comes back to the app two minutes later
  const dearer = [...(await read).map((x) => (x.id === 'v1' ? { ...x, pricePaise: 25_000 } : x))]
  await context.route(/\/salons\/s1\/services/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(dearer) }))
  await page.evaluate(() => {
    const now = Date.now.bind(Date)
    Date.now = () => now() + 120_000
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))
  })
  await expect(page.getByText('2 services · ₹350', { exact: true })).toBeVisible()
  expect(await moved(page, 'roll')).toBe(0)
})

test('PM25 a large total with "from" in Telugu at 360 px and 130% text: whole, on one line, nothing over it', async ({ page, context }) => {
  await context.addInitScript(() => {
    localStorage.setItem('language', 'te')
    document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '130%' })
  })
  await page.goto('/salons/s1')
  const boxes = page.locator('input.tick')
  await expect(boxes.first()).toBeVisible()
  await boxes.nth(0).check()
  await boxes.nth(2).check()
  await expect(page.locator('[data-amount]')).toHaveText('₹1,000 నుండి')
  await atRest(page)
  const amount = (await page.locator('[data-amount]').boundingBox())!
  const button = (await page.locator('[data-bar=bottom] button').last().boundingBox())!
  expect(amount.x + amount.width).toBeLessThanOrEqual(360)
  expect(amount.x + amount.width <= button.x || amount.y + amount.height <= button.y).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
})

test('PM26 picking a time, then another: the last one is picked (the light tick itself: unit SlotGrid)', async ({ page }) => {
  await page.goto('/salons/s1')
  await page.locator('input.tick').first().check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  const [one, two] = [page.getByRole('button', { name: /^1:00 PM to / }), page.getByRole('button', { name: /^3:45 PM to / })]
  await one.click()
  await expect(one).toHaveAttribute('aria-pressed', 'true')
  await two.click()
  await expect(two).toHaveAttribute('aria-pressed', 'true')
  await expect(one).toHaveAttribute('aria-pressed', 'false')
})

for (const where of ['in the middle', 'at the very bottom'] as const)
  test(`PM29 a panel ${where} of a long page: the scroll place never moves, and nothing is left on the page`, async ({ page, api }) => {
    city(api)
    await page.goto('/')
    await expect(card(page, 'x11')).toBeAttached()
    await page.evaluate((w) => window.scrollTo(0, w === 'in the middle' ? 900 : 1e6), where)
    await page.waitForTimeout(100)
    const y = await page.evaluate(() => window.scrollY)
    const places: number[] = []
    const look = async () => void places.push(await page.evaluate(() => window.scrollY))
    await page.getByRole('button', { name: /^Language/ }).tap()
    await look()
    await expect(page.getByRole('dialog')).toBeVisible()
    await expect(page.locator('[data-behind]')).toHaveCSS('transform', /matrix\(0\.92/)
    await look()
    await ready(page)
    await page.keyboard.press('Escape')
    // No dialog from the first moment: the phone's Back is the screen's own again, and the page takes taps
    expect(await page.evaluate(() => document.querySelector('[role="dialog"], [aria-modal]'))).toBeNull()
    await look()
    await atRest(page)
    await look()
    expect(places).toEqual([y, y, y, y])
    expect(await page.evaluate(() => [document.body.style.height, document.querySelector('[data-screen]')!.getAttribute('style') ?? '', document.querySelectorAll('[data-gap]').length])).toEqual(['', '', 0])
  })

/** The cut round the screen that stands back leaves nothing of it. */
const cutAway = () => {
  const el = document.querySelector<HTMLElement>('[data-screen]')
  const cut = /inset\(([\d.]+)px [\d.]+(?:px)? ([\d.]+)px/.exec(el?.style.clipPath ?? '')
  return el !== null && cut !== null && Number(cut[1]) + Number(cut[2]) >= el.offsetHeight
}

test('PM41 a filter makes a long list short while its panel closes: the page is seen in every frame', async ({ page, api }) => {
  city(api)
  api.salons = api.salons.flatMap((x, i) => [x, { ...x, id: `y${i}` }]).map((x, i) => ({ ...x, womenStaff: i === 3 }))
  await page.goto('/')
  await expect(card(page)).toBeVisible()
  await page.getByRole('button', { name: 'Filter' }).click()
  await ready(page)
  await page.getByRole('dialog').getByRole('button', { name: 'Women staff' }).click()
  const show = page.getByRole('dialog').getByRole('button', { name: 'Show 1 salon' })
  await expect(show).toBeVisible()
  const long = await page.evaluate(() => document.querySelector<HTMLElement>('[data-screen]')!.offsetHeight)
  expect(await everyFrame(page, cutAway, () => show.click(), { drawn: true })).toBe(0)
  await atRest(page)
  expect(await page.evaluate(() => document.querySelector<HTMLElement>('[data-screen]')!.offsetHeight)).toBeLessThan(long / 3)
})

test('PM42 the browser’s Back with a panel open: the shorter page behind it is seen', async ({ page, api }) => {
  city(api)
  await page.goto('/bookings')
  await expect(page.getByText(/No upcoming/i).first()).toBeVisible()
  await page.locator('nav').getByRole('link', { name: 'Home', exact: true }).click()
  await expect(card(page, 'x11')).toBeAttached()
  await page.getByRole('button', { name: /^Language/ }).click()
  await ready(page)
  expect(await everyFrame(page, cutAway, () => page.evaluate(() => window.history.back()), { drawn: true })).toBe(0)
  await expect(page).toHaveURL(/\/bookings$/)
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('PM43 "Book with Ravi" closes his panel and scrolls: the services stand right under the bar', async ({ page, api }) => {
  api.barbers = [{ id: 'r1', name: 'Ravi', photoUrl: null, bestAt: ['v1'] }, { id: 'r2', name: 'Lakshmi', photoUrl: null, bestAt: ['v1'], woman: true }]
  await page.goto('/salons/s1')
  await page.getByRole('group', { name: 'Who works here' }).getByRole('button', { name: /^Ravi/ }).click()
  await page.getByRole('button', { name: 'Book with Ravi' }).click()
  await atRest(page)
  // As with nothing moving: 5 rem from the top (scroll-mt-20)
  await expect.poll(() => page.locator('#services-title').evaluate((el) => Math.round(el.getBoundingClientRect().top))).toBe(80)
})

test('PM44 a panel closed, its button out of sight: the focus goes back to it, and the page stays where it is', async ({ page, api }) => {
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(addDays(todayIst(), 1), '17:15')))
  await page.goto('/bookings/b1')
  const open = page.getByRole('button', { name: 'Cancel booking' })
  await open.focus()
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(open).not.toBeInViewport()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await atRest(page)
  await expect(open).toBeFocused()
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})

test('PM27, PM28 a tap beside a panel that is still coming is held back; Back twice closes it, then leaves', async ({ page, api }) => {
  city(api)
  await page.goto('/')
  await page.getByRole('link', { name: 'Bookings', exact: true }).tap()
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(addDays(todayIst(), 1), '17:15')))
  await page.goto('/bookings/b1')
  const open = page.getByRole('button', { name: 'Cancel booking' })
  await open.scrollIntoViewIfNeeded()
  await atRest(page)
  await page.touchscreen.tap(...middle(await open.boundingBox()))
  await page.waitForTimeout(100)
  await page.touchscreen.tap(180, 40)
  // Read in the page: the tests' own patience (helpers.ts) would wait until the sign is over
  await page.waitForFunction(() => document.querySelector('[data-too-soon] [role=dialog]') !== null)
  await expect(page.getByRole('dialog')).toBeVisible()
  await ready(page)
  // As the Android bridge does it (NativeBridge.tsx): Escape while a dialog is open, else Back
  const back = () => page.evaluate(() => {
    if (document.querySelector('[role="dialog"][aria-modal="true"]')) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    else window.history.back()
  })
  await back()
  await back()
  await expect(page).not.toHaveURL(/\/bookings\/b1/)
  expect(cancels(api)).toBe(0)
})

test('PM30, PM31 hold to cancel: a tap says how, 0.9 s keeps the booking, a full hold cancels once', async ({ page, api }) => {
  await openCancel(page, api)
  await ready(page)
  await quiet(page)
  const button = page.getByRole('button', { name: 'Hold to cancel' })
  const yes = page.getByRole('button', { name: 'Yes, cancel it' })
  // The ordinary way is there from the start, first, as large and filled; how to hold is said before anybody tries
  const all = page.getByRole('dialog').getByRole('button')
  await expect(all).toHaveText(['Yes, cancel it', 'Hold to cancel', 'Keep it'])
  await expect(button).toHaveAccessibleDescription('Keep holding for 1 second, or tap "Yes, cancel it".')
  await expect(page.getByText('Keep holding for 1 second, or tap "Yes, cancel it".')).toBeVisible()
  await expect(button).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(yes).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  const places = async () => Promise.all([0, 1, 2].map((i) => all.nth(i).boundingBox()))
  const stood = await places()
  const [o, h] = [stood[0]!, stood[1]!]
  expect([o.width, o.height]).toEqual([h.width, h.height])
  // A short tap lights the ordinary way up, in blue from its first frame, and nothing moves
  await expect(yes).toHaveCSS('outline-color', 'rgb(61, 155, 255)')
  await forget(page)
  await page.touchscreen.tap(...middle(h))
  await expect(yes).toHaveCSS('outline-style', 'solid')
  await expect(yes).toHaveCSS('outline-color', 'rgb(61, 155, 255)')
  expect(await moved(page, 'panel')).toBe(0)
  await quiet(page)
  expect(await places()).toEqual(stood)
  const f = await finger(page)
  const [x, y] = middle(await button.boundingBox())
  await f.down(x, y)
  await page.waitForTimeout(850)
  await f.up()
  await page.waitForTimeout(400)
  expect(cancels(api)).toBe(0)
  // Slid off, to nowhere
  await f.down(x, y)
  await f.move(x, y - 60)
  await page.waitForTimeout(1200)
  await f.up()
  expect(cancels(api)).toBe(0)
  await f.down(x, y)
  await expect(page.getByText('Cancelled.', { exact: true })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  // The finger lifts over the page behind: nothing there is tapped
  const url = page.url()
  await f.up()
  await page.waitForTimeout(300)
  expect(page.url()).toBe(url)
  expect(cancels(api)).toBe(1)
})

test('PM30 "Hold to cancel" let go: a tap of 80 ms lights "Yes, cancel it" up', async ({ page, api }) => {
  await openCancel(page, api)
  await ready(page)
  await quiet(page)
  expect(await litAfter(page, 80)).toBe(true)
  expect(cancels(api)).toBe(0)
})

for (const ms of [500, 800])
  test(`PM30 "Hold to cancel" let go after ${ms} ms, a changed mind: the fill goes back, nothing lights up, nothing is sent`, async ({ page, api }) => {
    await openCancel(page, api)
    await ready(page)
    await quiet(page)
    expect(await litAfter(page, ms)).toBe(false)
    await quiet(page)
    expect(await page.locator('.m-hold [data-fill]').evaluate((el) => el.getBoundingClientRect().width)).toBe(0)
    await expect(page.getByRole('dialog')).toBeVisible()
    expect(cancels(api)).toBe(0)
  })

test('PM32 it becomes late during a hold: it stops, and the late words show first', async ({ page, api }) => {
  await openCancel(page, api)
  await ready(page)
  const f = await finger(page)
  await f.down(...middle(await page.getByRole('button', { name: 'Hold to cancel' }).boundingBox()))
  await page.waitForTimeout(200)
  // The salon's side changed when it counts as late: read again while the finger is down
  Object.assign(api.bookings[0], { lateCancelFrom: new Date(Date.now() - 60_000).toISOString() })
  await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByText(/so this counts as a late cancel/)).toBeVisible()
  await page.waitForTimeout(1200)
  await f.up()
  expect(cancels(api)).toBe(0)
})

test('PM33 a full hold with no internet: today’s words, the booking kept, both ways work again', async ({ page, context, api }) => {
  await openCancel(page, api)
  await ready(page)
  await context.setOffline(true)
  const f = await finger(page)
  const button = page.getByRole('button', { name: 'Hold to cancel' })
  await f.down(...middle(await button.boundingBox()))
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  await f.up()
  await expect(page.getByText('Cancelled.', { exact: true })).toHaveCount(0)
  for (const name of ['Hold to cancel', 'Yes, cancel it', 'Keep it']) await expect(page.getByRole('button', { name })).toBeEnabled()
  await context.setOffline(false)
  await page.getByRole('button', { name: 'Yes, cancel it' }).click()
  await expect(page.getByText('Cancelled.', { exact: true })).toBeVisible()
  expect(cancels(api)).toBe(1)
})

test('PM31 "Yes, cancel it" tapped twice at once: sent once', async ({ page, api }) => {
  await openCancel(page, api)
  await ready(page)
  await page.getByRole('button', { name: 'Yes, cancel it' }).evaluate((b: HTMLButtonElement) => {
    b.click()
    b.click()
  })
  await expect(page.getByText('Cancelled.', { exact: true })).toBeVisible()
  expect(cancels(api)).toBe(1)
})

test('PM34 a finger put on "Hold to cancel" in the panel’s first half second, and left there: nothing is cancelled', async ({ page, api }) => {
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(addDays(todayIst(), 1), '17:15')))
  await page.goto('/bookings/b1')
  const open = page.getByRole('button', { name: 'Cancel booking' })
  await open.focus()
  await page.evaluate(() => {
    window.addEventListener('pointerdown', (e) => {
      const el = e.target as Element
      Object.assign(window, { hit: [el.closest('button')?.textContent, el.closest('[data-opening]') !== null] })
    }, true)
  })
  const f = await finger(page)
  let hit: unknown
  // On a slow computer the finger can come after the half second: that try says nothing, so once more
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Enter')
    // The panel stands still, and its half second isn't over
    const [x, y] = await page.evaluate(async () => {
      for (;;) {
        await new Promise(requestAnimationFrame)
        const panel = document.querySelector('[role=dialog]')
        if (panel?.getAnimations().every((a) => a.playState !== 'running')) break
      }
      const r = document.querySelector('.m-hold')!.getBoundingClientRect()
      return [r.x + r.width / 2, r.y + r.height / 2]
    })
    await f.down(x, y)
    hit = await page.evaluate(() => (window as unknown as { hit: unknown }).hit)
    if (JSON.stringify(hit) === '["Hold to cancel",true]') break
    await f.up()
    await page.keyboard.press('Escape')
    await atRest(page)
  }
  expect(hit).toEqual(['Hold to cancel', true])
  await page.waitForTimeout(2200)
  await f.up()
  await page.waitForTimeout(200)
  expect(cancels(api)).toBe(0)
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('PM45 the panel left while the cancel is on its way: the page says so, and a second one can’t go out', async ({ page, context, api }) => {
  const go = await hold(context, /\/bookings\/b1\/cancel$/, 'POST')
  let sent = 0
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/cancel')) sent++ })
  await openCancel(page, api)
  await ready(page)
  await page.getByRole('button', { name: 'Yes, cancel it' }).click()
  // "Keep it" wouldn't keep it now; Back and the dark part still lead out
  await expect(page.getByRole('button', { name: 'Keep it' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await atRest(page)
  const open = page.getByRole('button', { name: 'Cancel booking' })
  await expect(open).toHaveAttribute('aria-busy', 'true')
  await expect(open).toBeFocused()
  await expect(open.locator('[data-loader]')).toBeVisible()
  await page.touchscreen.tap(...middle(await open.boundingBox()))
  await page.keyboard.press('Enter')
  await page.waitForTimeout(300)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  go()
  await expect(page.getByText('Cancelled.', { exact: true })).toBeVisible()
  expect([sent, cancels(api)]).toEqual([1, 1])
})

test('PM46 the panel left, and the cancel fails: the page says it, and it can be asked again', async ({ page, context, api }) => {
  let go!: () => void
  const waits = new Promise<void>((r) => (go = r))
  let fail = true
  await context.route(/\/bookings\/b1\/cancel$/, async (r) => {
    if (r.request().method() !== 'POST' || !fail) return r.fallback()
    await waits
    await r.fulfill({ status: 503, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"code":"SERVICE_BUSY","message":"We are very busy right now.","details":{}}' })
  })
  await openCancel(page, api)
  await ready(page)
  // Left in the very moment of the tap, before anything is drawn as busy
  await page.getByRole('button', { name: 'Yes, cancel it' }).evaluate((b: HTMLButtonElement) => {
    b.click()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  })
  await expect(page.getByRole('dialog')).toHaveCount(0)
  go()
  await expect(page.getByRole('alert')).toContainText('busy')
  fail = false
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  await ready(page)
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByRole('button', { name: 'Yes, cancel it' }).click()
  await expect(page.getByText('Cancelled.', { exact: true })).toBeVisible()
  expect(cancels(api)).toBe(1)
})

/** The cancel of b1 waits until it is let go, then is refused (503) for as long as `fails`. */
async function failingCancel(context: BrowserContext, meanwhile?: () => void) {
  let go!: () => void
  const waits = new Promise<void>((r) => (go = r))
  const state = { go: () => go(), fails: true, sent: 0 }
  await context.route(/\/bookings\/b1\/cancel$/, async (r) => {
    if (r.request().method() !== 'POST') return r.fallback()
    state.sent++
    if (!state.fails) return r.fallback()
    await waits
    meanwhile?.()
    await r.fulfill({ status: 503, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"code":"SERVICE_BUSY","message":"We are very busy right now.","details":{}}' })
  })
  return state
}
/** Yes, and out of the panel while it is on its way. */
async function cancelAndLeavePanel(page: Page) {
  await ready(page)
  await page.getByRole('button', { name: 'Yes, cancel it' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await atRest(page)
}

test('PM49 the panel left and scrolled to the top, then the cancel fails: its words come into view, in focus, said once', async ({ page, context, api }) => {
  const cancel = await failingCancel(context)
  await openCancel(page, api)
  await cancelAndLeavePanel(page)
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(page.getByRole('button', { name: 'Cancel booking' })).not.toBeInViewport()
  cancel.go()
  const said = page.getByRole('alert')
  await expect(said).toContainText('busy')
  await expect(said).toBeInViewport({ ratio: 1 })
  await expect(said).toBeFocused()
  // Not under the bar at the top, and a refresh doesn't pull her back to it
  expect((await said.boundingBox())!.y).toBeGreaterThan(56)
  await page.evaluate(() => { window.scrollTo(0, 0); window.dispatchEvent(new Event('visibilitychange')) })
  await page.waitForTimeout(500)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  await expect(said).toHaveCount(1)
})

test('PM50 the same, and the booking can’t be changed any more by then: the words are still there, in view', async ({ page, context, api }) => {
  const cancel = await failingCancel(context, () => Object.assign(api.bookings[0], { canChange: false, canMove: false }))
  await openCancel(page, api)
  await cancelAndLeavePanel(page)
  cancel.go()
  await expect(page.getByRole('button', { name: 'Cancel booking' })).toHaveCount(0)
  const said = page.getByRole('alert')
  await expect(said).toContainText('busy')
  await expect(said).toBeInViewport({ ratio: 1 })
  await expect(said).toBeFocused()
})

/** Back to My bookings, and into b1 again when `then` is done. */
async function awayAndBack(page: Page, then: () => unknown = () => {}) {
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page).toHaveURL(/\/bookings$/)
  await then()
  await page.locator('a[href="/bookings/b1"]').first().click()
  await expect(page).toHaveURL(/\/bookings\/b1$/)
}

test('PM51 the page left while the cancel is on its way, and opened again: it still says so, no second one goes out, then "Cancelled."', async ({ page, context, api }) => {
  const go = await hold(context, /\/bookings\/b1\/cancel$/, 'POST')
  let sent = 0
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/cancel')) sent++ })
  await openCancel(page, api)
  await cancelAndLeavePanel(page)
  await awayAndBack(page)
  const open = page.getByRole('button', { name: 'Cancel booking' })
  await expect(open).toHaveAttribute('aria-busy', 'true')
  await open.focus()
  await page.keyboard.press('Enter')
  await page.waitForTimeout(300)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  go()
  const said = page.getByRole('status').filter({ hasText: /^Cancelled\.$/ })
  await expect(said).toBeInViewport({ ratio: 1 })
  await expect(said).toBeFocused()
  expect([sent, cancels(api)]).toEqual([1, 1])
})

test('PM52 the cancel fails while she is on another page: the booking says it when she comes back, once, and it can be asked again', async ({ page, context, api }) => {
  const cancel = await failingCancel(context)
  await openCancel(page, api)
  await cancelAndLeavePanel(page)
  await awayAndBack(page, async () => {
    const answer = page.waitForResponse(/\/bookings\/b1\/cancel$/)
    cancel.go()
    await (await answer).finished()
    await page.waitForTimeout(200)
  })
  const said = page.getByRole('alert')
  await expect(said).toContainText('busy')
  await expect(said).toBeInViewport({ ratio: 1 })
  await expect(said).toBeFocused()
  // Read: not again the next time
  await awayAndBack(page)
  const open = page.getByRole('button', { name: 'Cancel booking' })
  await expect(open).toBeVisible()
  await expect(said).toHaveCount(0)
  cancel.fails = false
  await open.click()
  await ready(page)
  await expect(said).toHaveCount(0)
  await page.getByRole('button', { name: 'Yes, cancel it' }).click()
  await expect(page.getByText('Cancelled.', { exact: true })).toBeVisible()
  expect([cancel.sent, cancels(api)]).toEqual([2, 1])
})

test('PM53 it is cancelled while she is on another page: "Cancelled." when she comes back, once', async ({ page, context, api }) => {
  const go = await hold(context, /\/bookings\/b1\/cancel$/, 'POST')
  await openCancel(page, api)
  await cancelAndLeavePanel(page)
  await page.getByRole('link', { name: 'Help' }).click()
  await expect(page).toHaveURL(/\/help/)
  const answer = page.waitForResponse(/\/bookings\/b1\/cancel$/)
  go()
  await (await answer).finished()
  await page.waitForTimeout(200)
  await page.goBack()
  const said = page.getByRole('status').filter({ hasText: /^Cancelled\.$/ })
  await expect(said).toBeInViewport({ ratio: 1 })
  await expect(said).toBeFocused()
  await page.goForward()
  await expect(page).toHaveURL(/\/help/)
  await page.goBack()
  await expect(page.getByRole('link', { name: 'Book another time' })).toBeVisible()
  await expect(said).toHaveCount(0)
})

for (const way of ['Yes, cancel it', 'Hold to cancel'] as const)
  test(`PM54 "Loading" is said in one place while a cancel is on its way: the panel, and the page once that is left (${way})`, async ({ page, context, api }) => {
    const go = await hold(context, /\/bookings\/b1\/cancel$/, 'POST')
    await openCancel(page, api)
    await ready(page)
    const button = page.getByRole('button', { name: way })
    await button.focus()
    await page.keyboard.press('Enter')
    const loading = page.locator('[role=status]').filter({ hasText: /^Loading$/ })
    await expect(page.getByRole('dialog').locator('[role=status]').filter({ hasText: /^Loading$/ })).toHaveCount(1)
    await expect(loading).toHaveCount(1)
    await page.keyboard.press('Escape')
    await atRest(page)
    await expect(page.locator('main [role=status]').filter({ hasText: /^Loading$/ })).toHaveCount(1)
    await expect(loading).toHaveCount(1)
    go()
    await expect(page.getByText('Cancelled.', { exact: true })).toBeVisible()
    await expect(loading).toHaveCount(0)
  })

for (const from of ['the bell, which knows of them', 'a link, before the bell has asked'] as const)
  test(`PM55 Messages with unread ones, opened from ${from}: the shapes don't move while they fade`, async ({ page, context, api }) => {
    api.inbox = [1, 2, 3].map((i) => ({ id: `n${i}`, type: 'BOOKING_CONFIRMED', title: `Booking confirmed ${i}`, body: 'Shine Unisex Salon', url: null, sentAt: new Date(Date.now() - i * 60_000).toISOString(), read: i === 3 }))
    const go = await hold(context, /\/me\/notifications\?app=customer$/)
    const bell = from.startsWith('the bell')
    if (bell) {
      await page.goto('/')
      await page.getByRole('link', { name: 'Messages, 2 unread' }).click()
    } else await page.goto('/notifications')
    await expect(page.locator('main [aria-hidden] > .rounded-2xl.border.bg-surface').first()).toBeVisible()
    const stood = await page.evaluate(() => {
      const at = document.querySelector('main [aria-hidden] > .rounded-2xl.border.bg-surface')!.getBoundingClientRect().top
      Object.assign(window, { stood: at })
      return at
    })
    expect(await everyFrame(page, () => {
      const el = document.querySelector('main [aria-hidden] > .rounded-2xl.border.bg-surface')
      return el !== null && Math.abs(el.getBoundingClientRect().top - (window as unknown as { stood: number }).stood) > 0.6
    }, async () => {
      go()
      await expect(page.getByText('2 unread')).toBeVisible()
    }, { drawn: true })).toBe(0)
    await atRest(page)
    // The first message is where its shape was
    if (bell) expect(Math.abs((await page.locator('main li').first().boundingBox())!.y - stood)).toBeLessThan(0.6)
  })

test('PM47 a booking just made, then cancelled: said in one live region, and no reminders are offered for it', async ({ page, api }) => {
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(addDays(todayIst(), 1), '17:15')))
  await page.goto('/bookings/b1?new=1')
  await expect(page.getByText('Get reminders for this booking?')).toBeVisible()
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  await ready(page)
  await page.getByRole('button', { name: 'Yes, cancel it' }).click()
  await expect(page.getByRole('status').filter({ hasText: /^Cancelled\.$/ })).toHaveCount(1)
  await expect(page.getByText('Get reminders for this booking?')).toHaveCount(0)
})

test('PM35, PM36 Book now twice on a slow network: one booking, the button keeps its size, the words come back; a reload says nothing twice', async ({ page, context, api }) => {
  const go = await hold(context, /\/bookings$/, 'POST')
  await page.goto('/salons/s1')
  await page.locator('input.tick').first().check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  await page.getByRole('button', { name: /^1:00 PM to / }).click()
  await page.getByRole('button', { name: /Continue with/ }).click()
  const book = page.getByRole('button', { name: /Book now/ })
  await expect(book).toBeVisible()
  await atRest(page)
  const before = await book.boundingBox()
  await book.dblclick()
  await expect(book).toHaveAttribute('aria-busy', 'true')
  const words = book.locator('span', { hasText: /^Book now$/ }).last()
  await expect(words).toHaveCSS('opacity', '0')
  expect(await book.boundingBox()).toEqual(before)
  await page.waitForTimeout(2300)
  await expect(words).toHaveCSS('opacity', '1')
  expect(await book.boundingBox()).toEqual(before)
  go()
  await expect(page.getByText("You're booked!")).toBeVisible()
  expect(api.bookings).toHaveLength(1)
  await expect(page.locator('.m-tick')).toHaveCount(1)
  await page.reload()
  await expect(page.getByRole('heading', { name: /Booking/ }).first()).toBeVisible()
  await expect(page.getByText("You're booked!")).toHaveCount(0)
  await expect(page.locator('.m-tick')).toHaveCount(0)
})

test('PM37 "Remove animations", switched on while the app is open: all of it works, and nothing moves', async ({ page, api }) => {
  city(api)
  await page.goto('/')
  await expect(card(page)).toBeVisible()
  await atRest(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await forget(page)
  await page.getByRole('tab').nth(2).tap()
  await page.getByRole('tab').nth(0).tap()
  await page.getByRole('button', { name: /^Language/ }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.locator('[data-behind]')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await card(page).click()
  await page.locator('button[aria-pressed]').filter({ hasText: /^Save/ }).click()
  await expect(page.locator('button[aria-pressed=true]').filter({ hasText: /^Saved$/ })).toBeVisible()
  await page.locator('input.tick').nth(0).check()
  await page.locator('input.tick').nth(1).check()
  await expect(page.locator('[data-amount]')).toHaveText('₹300')
  await page.evaluate(() => window.scrollTo(0, 0))
  // Not in the page's first 0.3 s, when a tap may be the second half of the one on the card (PM18)
  await page.waitForTimeout(320)
  await page.locator('[data-photos] button').first().click()
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Photo 1 of 4' })).toBeVisible()
  const f = await finger(page)
  await f.down(280, 320)
  await f.move(150, 320)
  await expect(page.locator('[data-slide]')).toHaveCount(1)
  await f.up()
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Photo 2 of 4' })).toBeVisible()
  await page.keyboard.press('Escape')
  expect(await moved(page)).toBe(0)
  await openCancel(page, api)
  await expect(page.getByRole('button', { name: 'Hold to cancel' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Yes, cancel it' }).click()
  await expect(page.getByText('Cancelled.', { exact: true })).toBeVisible()
  expect(await moved(page)).toBe(0)
})

for (const lang of ['en', 'hi', 'te', 'ta', 'kn', 'mr'] as const)
  test(`PM39 ${lang}, 130% text at 360 x 640, a late cancel: the late words and every button are seen without scrolling`, async ({ page, context, api }) => {
    await largeText(context, lang, 130)
    api.bookings.push(lateSoon(api))
    await page.goto('/bookings/b1')
    await page.locator('main button.text-bad').last().click()
    await ready(page)
    await quiet(page)
    const buttons = page.getByRole('dialog').getByRole('button')
    // Where the late words leave no room for the hold and its line (Tamil; how large letters are depends on the phone's font), the
    // panel is as it was before. There is no room indeed: they need 62 px and a line, at the least
    const three = (await buttons.count()) === 3
    if (lang === 'en') expect(three).toBe(true)
    if (!three) {
      await expect(buttons).toHaveCount(2)
      expect((await page.getByRole('dialog').boundingBox())!.y).toBeLessThan(180)
    }
    if (three) {
      await expect(buttons.nth(1)).toHaveAccessibleDescription(/1/)
      await page.touchscreen.tap(...middle(await buttons.nth(1).boundingBox()))
      await quiet(page)
    }
    for (let i = 0; i < (three ? 3 : 2); i++) {
      await expect(buttons.nth(i)).toBeInViewport({ ratio: 1 })
      const b = (await buttons.nth(i).boundingBox())!
      expect(b.height).toBeGreaterThanOrEqual(48)
      expect(b.x + b.width).toBeLessThanOrEqual(360)
    }
    expect(await page.getByRole('dialog').evaluate((d) => [d.scrollHeight - d.clientHeight, d.scrollWidth - d.clientWidth])).toEqual([0, 0])
    expect(cancels(api)).toBe(0)
    await buttons.nth(0).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(cancels(api)).toBe(1)
  })

test('PM48 the largest text: no hold, "Yes, cancel it" whole on the screen; smaller again, the hold is back', async ({ page, context, api }) => {
  await largeText(context, 'en', 200)
  await openCancel(page, api)
  await ready(page)
  await quiet(page)
  const buttons = page.getByRole('dialog').getByRole('button')
  await expect(buttons).toHaveText(['Yes, cancel it', 'Keep it'])
  await expect(page.getByText(/Keep holding/)).toHaveCount(0)
  await expect(buttons.nth(0)).toBeInViewport({ ratio: 1 })
  await page.evaluate(() => {
    document.documentElement.style.fontSize = ''
    window.dispatchEvent(new Event('resize'))
  })
  await expect(buttons).toHaveText(['Yes, cancel it', 'Hold to cancel', 'Keep it'])
})
