/*
 * Ads of salons nearby: "Featured nearby" on Home, "See all", the ad opened, "Don't show me this ad" and "Tell us".
 */
import type { Page } from '@playwright/test'
import { expect, signedIn, test } from './helpers'
import { ad, adSalon } from './featuredMock'

/** A tall photo, 9 by 16, as a phone's camera makes it. */
const PHOTO = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1600"><rect width="900" height="1600" fill="#469"/></svg>')}`

const another = ad({ id: 'a2', design: 20, line: 'NEW_HERE', prices: null, salon: adSalon({ id: 's8', name: 'Green Leaf Unisex Salon', category: 'UNISEX_SALON', rating: { count: 0, average: null, tags: [] } }), salonKind: 'UNISEX' })

const home = async (page: import('@playwright/test').Page) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Featured nearby/ })).toBeVisible()
}
const card = (page: import('@playwright/test').Page, id: string) => page.locator(`button[data-ad="${id}"]`)

test('one ad on Home, under search and filters and above the list, always saying "Ad"', async ({ page, context, api }) => {
  api.featured.ads = [ad()]
  await signedIn(context, api)
  await home(page)
  await expect(card(page, 'a1')).toContainText('Sri Sai Hair Salon')
  await expect(card(page, 'a1')).toContainText('Our prices')
  await expect(card(page, 'a1')).toContainText('0.8 km away')
  await expect(card(page, 'a1').getByText('Ad', { exact: true })).toHaveCount(1)
  // One ad only: no "See all"
  await expect(page.getByRole('link', { name: 'See all ads nearby' })).toHaveCount(0)
  const [box, search, list] = await Promise.all([
    card(page, 'a1').boundingBox(),
    page.getByRole('searchbox').boundingBox(),
    page.getByRole('region', { name: 'Salons near you' }).boundingBox(),
  ])
  expect(box!.y).toBeGreaterThan(search!.y)
  expect(box!.y).toBeLessThan(list!.y)
  // Gone while she types in the search box
  await page.getByRole('searchbox').fill('beard')
  await expect(card(page, 'a1')).toHaveCount(0)
})

test('no ad, or a server from before ads: nothing about ads, and the list as before', async ({ page, context, api }) => {
  api.featured.missing = true
  await signedIn(context, api)
  await page.goto('/')
  await expect(page.getByRole('region', { name: 'Salons near you' })).toBeVisible()
  await expect(page.getByText('Featured nearby')).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('shown is counted only after half the picture has been on the screen for 3 seconds; opened at once', async ({ page, context, api }) => {
  api.featured.ads = [ad()]
  await page.clock.install()
  await signedIn(context, api)
  await home(page)
  await page.clock.runFor(2500)
  expect(api.featured.seen).toEqual([])
  await page.clock.runFor(4000)
  await expect.poll(() => api.featured.seen).toEqual([{ id: 'a1', what: 'SHOWN' }])
  await card(page, 'a1').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.clock.runFor(4000)
  await expect.poll(() => api.featured.seen).toContainEqual({ id: 'a1', what: 'OPENED' })
})

test('the ad opened: who it is from and why, Book to the salon and Back to the same place', async ({ page, context, api }) => {
  api.featured.ads = [ad()]
  api.featured.link = { site: 'YOUTUBE', page: 'VIDEO', url: 'https://youtu.be/k3XvR8mNq2s' }
  api.featured.phone = '+919876500000'
  await signedIn(context, api)
  await home(page)
  await card(page, 'a1').click()
  const opened = page.getByRole('dialog')
  await expect(opened.getByRole('heading')).toContainText('from Sri Sai Hair Salon')
  await expect(opened).toContainText('and you haven’t booked it on Clozest.'.replace('’', "'"))
  await expect(opened.getByRole('img', { name: /Our prices: Haircut ₹200/ })).toBeVisible()
  await expect(opened.getByRole('link', { name: /Watch the video/ })).toBeVisible()
  await expect(opened.getByRole('link', { name: 'Call the salon' })).toHaveAttribute('href', 'tel:+919876500000')
  await opened.getByRole('button', { name: 'Book' }).click()
  await expect(page).toHaveURL(/\/salons\/s7$/)
  await page.goBack()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(card(page, 'a1')).toBeVisible()
})

test('"Don’t show me this ad": no other ad takes its place that day, only the way to the list; Undo brings it back', async ({ page, context, api }) => {
  api.featured.ads = [ad(), another]
  await signedIn(context, api)
  await home(page)
  await card(page, 'a1').click()
  await hideIt(page)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText(/You won't see ads from .+ again\./)).toBeVisible()
  // The keyboard and TalkBack are on "Undo", and on the ad again after it
  await expect(page.getByRole('button', { name: 'Undo' })).toBeFocused()
  await expect(page.getByRole('link', { name: 'See all ads nearby' })).toBeVisible()
  await expect(page.locator('button[data-ad]')).toHaveCount(0)
  expect([...api.featured.hidden]).toEqual(['s7'])
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(card(page, 'a1')).toBeVisible()
  await expect(card(page, 'a1')).toBeFocused()
  expect([...api.featured.hidden]).toEqual([])
})

const hideIt = async (page: Page) => {
  await page.getByRole('button', { name: 'Hide or report' }).click()
  await page.getByRole('button', { name: "Don't show me this ad" }).click()
  // Closing the ad is a step Back in history: done before anything else (a reload during it is refused)
  await expect(page).not.toHaveURL(/[?&]ad=/)
}

test('after hiding one there is no other ad for the rest of that day; the next day there is', async ({ page, context, api }) => {
  api.featured.ads = [ad(), another]
  await page.clock.install({ time: new Date('2026-12-24T06:00:00Z') })
  await signedIn(context, api)
  await home(page)
  await card(page, 'a1').click()
  await hideIt(page)
  await page.reload()
  await expect(page.getByRole('link', { name: 'See all ads nearby' })).toBeVisible()
  await expect(page.locator('button[data-ad]')).toHaveCount(0)
  await page.clock.setSystemTime(new Date('2026-12-25T06:00:00Z'))
  await page.reload()
  await expect(card(page, 'a2')).toBeVisible()
})

test('an app left open: on another day in India the ad is read again, and seeing it is counted again', async ({ page, context, api }) => {
  api.featured.ads = [ad()]
  // 11:59 at night in India
  await page.clock.install({ time: new Date('2026-12-24T18:29:00Z') })
  await signedIn(context, api)
  await home(page)
  // The clock is stepped while we wait: the 3 seconds start only once the card is drawn
  const told = async () => {
    await page.clock.runFor(1000)
    return api.featured.seen.length
  }
  await expect.poll(told).toBe(1)
  const before = api.featured.asked.filter((a) => a.startsWith('GET /featured?')).length
  await page.clock.fastForward('02:00')
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect.poll(() => api.featured.asked.filter((a) => a.startsWith('GET /featured?')).length).toBeGreaterThan(before)
  // Off the screen and back: the next 3 seconds count for the new day
  await page.getByRole('searchbox').fill('beard')
  await expect(card(page, 'a1')).toHaveCount(0)
  await page.getByRole('searchbox').fill('')
  await expect(card(page, 'a1')).toBeVisible()
  await expect.poll(told).toBe(2)
})

test('not counted as shown: taken off before 3 seconds, never scrolled to, under an opened ad, or in the background', async ({ page, context, api }) => {
  api.featured.ads = [ad()]
  await page.clock.install()
  await signedIn(context, api)
  await home(page)
  await page.clock.runFor(2000)
  await page.getByRole('searchbox').fill('beard')
  await page.clock.runFor(8000)
  expect(api.featured.seen).toEqual([])
  // Under the opened ad
  await page.getByRole('searchbox').fill('')
  await page.clock.runFor(1000)
  await card(page, 'a1').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.clock.runFor(8000)
  await expect.poll(() => api.featured.seen).toEqual([{ id: 'a1', what: 'OPENED' }])
  // In the background
  await page.getByRole('button', { name: 'Close' }).click()
  const visibility = (state: 'visible' | 'hidden') =>
    page.evaluate((state) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
      document.dispatchEvent(new Event('visibilitychange'))
    }, state)
  await visibility('hidden')
  // Stepped past the 3 seconds on screen and the 3 the counter gathers for, so that a wrong count would have arrived
  for (let i = 0; i < 12; i++) await page.clock.runFor(1000)
  expect(api.featured.seen).toEqual([{ id: 'a1', what: 'OPENED' }])
  // In front again the same card is counted: it was on the screen all along
  await visibility('visible')
  await expect
    .poll(async () => {
      await page.clock.runFor(1000)
      return api.featured.seen.map((x) => x.what)
    })
    .toEqual(['OPENED', 'SHOWN'])
  // A card far down "See all"
  api.featured.seen.length = 0
  api.featured.ads = Array.from({ length: 12 }, (_, i) => ad({ id: `b${i}`, salon: adSalon({ id: `s${200 + i}`, name: `Salon ${i}` }) }))
  await page.goto('/featured')
  await expect(card(page, 'b11')).toHaveCount(1)
  await page.clock.runFor(8000)
  await expect.poll(() => api.featured.seen.map((x) => x.id)).toContain('b0')
  expect(api.featured.seen.map((x) => x.id)).not.toContain('b11')
})

test('"Ad" is written in the title on Home and in the opened ad; a picture made with AI says so', async ({ page, context, api }) => {
  api.featured.ads = [ad({ design: 0, line: 'BOOK_FIRST', prices: null, photoUrl: PHOTO, madeWithAi: true })]
  await signedIn(context, api)
  await home(page)
  await expect(page.getByRole('heading', { name: /Featured nearby/ }).getByText('Ad', { exact: true })).toBeVisible()
  await expect(card(page, 'a1').getByText('AI', { exact: true })).toBeVisible()
  await card(page, 'a1').click()
  const opened = page.getByRole('dialog')
  await expect(opened.getByRole('heading').getByText('Ad', { exact: true })).toBeVisible()
  await expect(opened.getByText('Made with AI')).toBeVisible()
  // The ready line under his own photo, as on Home
  await expect(opened.getByText('Book your time before you come.')).toBeVisible()
})

test('a tall own photo leaves the ad no taller than the others', async ({ page, context, api }) => {
  api.featured.ads = [ad()]
  await signedIn(context, api)
  await home(page)
  await expect(card(page, 'a1').locator('svg[data-face], svg').first()).toBeVisible()
  const usual = (await card(page, 'a1').boundingBox())!.height
  api.featured.ads = [ad({ design: 0, prices: null, photoUrl: PHOTO })]
  await page.reload()
  await expect(card(page, 'a1').locator('img')).toBeVisible()
  await expect.poll(async () => (await card(page, 'a1').boundingBox())!.height).toBeLessThanOrEqual(usual + 2)
})

test('no crossed-out price is drawn alone, the usual one stands; a closed salon says so; Call is counted', async ({ page, context, api }) => {
  api.featured.ads = [ad({
    salon: adSalon({ closedToday: true }),
    prices: [{ id: 'p1', name: 'Haircut', icon: 'HAIRCUT', durationMinutes: 30, pricePaise: 20000, priceIsFrom: false, offer: { offerPricePaise: 16000, lowestPricePaise: 18000 } }],
  })]
  api.featured.phone = '+919876500000'
  await signedIn(context, api)
  await home(page)
  await expect(card(page, 'a1')).toContainText('Closed today.')
  await card(page, 'a1').click()
  const drawn = page.getByRole('dialog').getByRole('img', { name: /Haircut/ })
  await expect(drawn).toHaveAccessibleName(/Haircut ₹200/)
  await expect(drawn).not.toHaveAccessibleName(/160/)
  await page.getByRole('link', { name: 'Call the salon' }).evaluate((a) => a.addEventListener('click', (e) => e.preventDefault()))
  await page.getByRole('link', { name: 'Call the salon' }).click()
  await expect.poll(() => api.featured.seen).toContainEqual({ id: 'a1', what: 'CALL' })
})

test('"Share" sends the salon’s own page, with nothing about the ad', async ({ page, context, api }) => {
  api.featured.ads = [ad()]
  await page.addInitScript(() => {
    const sent: unknown[] = []
    Object.assign(window, { sent })
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true })
    Object.defineProperty(navigator, 'share', { configurable: true, value: async (d: ShareData) => void sent.push({ text: d.text, title: d.title, files: d.files?.length }) })
  })
  await signedIn(context, api)
  await home(page)
  await card(page, 'a1').click()
  await page.getByRole('button', { name: 'Share' }).click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { sent: unknown[] }).sent.length)).toBe(1)
  const [sent] = await page.evaluate(() => (window as unknown as { sent: { text: string; files: number }[] }).sent)
  expect(sent.files).toBe(1)
  expect(sent.text).toContain('https://clozest.in/salons/s7')
  expect(sent.text).not.toContain('a1')
})

test('"Book" on an ad goes to the services; after she books, the opened ad no longer says she hasn’t', async ({ page, context, api }) => {
  api.featured.ads = [ad({ salon: adSalon({ id: 's1', name: 'Shine Unisex Salon' }) })]
  await signedIn(context, api)
  await home(page)
  await card(page, 'a1').click()
  await expect(page.getByRole('dialog')).toContainText("haven't booked it")
  await page.getByRole('dialog').getByRole('button', { name: 'Book', exact: true }).click()
  await expect(page.locator('#services-title')).toBeFocused()
  const homes = () => api.featured.asked.filter((a) => a.startsWith('GET /featured?')).length
  const asked = homes()
  await page.getByLabel(/Haircut/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  await page.getByRole('button', { name: /^11:30 AM to / }).click()
  await page.getByRole('button', { name: /Continue with/ }).click()
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page).toHaveURL(/\/bookings\/b1/)
  // Back through the app, without a reload, to Home: the ads are read again
  // Each Back waits for the step in history to be taken: two entries here are the salon's page, with the same address
  const step = () => page.evaluate(() => (history.state as { idx: number }).idx)
  for (let i = 0; i < 6 && !(await page.evaluate(() => location.search.includes('ad=a1'))); i++) {
    const was = await step()
    await page.goBack()
    await expect.poll(step).toBeLessThan(was)
  }
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect.poll(homes).toBeGreaterThan(asked)
  await expect(page.getByRole('dialog').getByRole('img', { name: /Haircut/ })).toBeVisible()
  await expect(page.getByRole('dialog')).not.toContainText("haven't booked it")
})

test('"See all" without internet says so, with "Try again"', async ({ page, context, api }) => {
  api.featured.ads = [ad(), another]
  await signedIn(context, api)
  await home(page)
  await page.getByRole('link', { name: 'See all ads nearby' }).click()
  await expect(page.locator('button[data-ad]')).toHaveCount(2)
  await page.goBack()
  await page.route('**/api/v1/featured/all**', (route) => route.abort('internetdisconnected'))
  await context.setOffline(true)
  await page.clock.install({ time: new Date(Date.now() + 26 * 3600_000) })
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await page.getByRole('link', { name: 'See all ads nearby' }).click()
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
})

test('"See all" read more than a day ago starts again from the top', async ({ page, context, api }) => {
  api.featured.ads = Array.from({ length: 23 }, (_, i) => ad({ id: `a${i}`, salon: adSalon({ id: `s${100 + i}`, name: `Salon ${i}` }) }))
  await signedIn(context, api)
  await page.goto('/featured')
  await expect(page.locator('button[data-ad]')).toHaveCount(20)
  api.featured.staleOnce = true
  const first = () => api.featured.asked.filter((a) => a.includes('/featured/all') && !a.includes('after=')).length
  const before = first()
  await page.getByRole('button', { name: 'Show more salons' }).click()
  await expect.poll(first).toBeGreaterThan(before)
  await expect(page.locator('button[data-ad]')).toHaveCount(20)
})

test('an ad that answers after the list is not pushed in', async ({ page, context, api }) => {
  api.featured.ads = [ad()]
  await signedIn(context, api)
  await page.route('**/api/v1/featured?**', async (route) => {
    await new Promise((done) => setTimeout(done, 1500))
    await route.fallback()
  })
  await page.goto('/')
  await expect(page.getByRole('region', { name: 'Salons near you' })).toBeVisible()
  await expect.poll(() => api.featured.asked.length).toBeGreaterThan(0)
  await page.waitForTimeout(500)
  await expect(page.locator('button[data-ad]')).toHaveCount(0)
})

test('a picture that isn’t right to show is gone for her at once; a wrong price is told and stays', async ({ page, context, api }) => {
  api.featured.ads = [ad()]
  await signedIn(context, api)
  await home(page)
  await card(page, 'a1').click()
  await page.getByRole('button', { name: 'Hide or report' }).click()
  await page.getByRole('button', { name: /isn't as shown/ }).click()
  await expect(page.getByText('Thank you. We got it.')).toBeVisible()
  await page.getByRole('button', { name: 'Back to the card' }).click()
  // He may be told again, also with another reason
  await page.getByRole('button', { name: 'Hide or report' }).click()
  await page.getByRole('button', { name: 'Something else' }).click()
  await expect(page.getByText('Thank you. We got it.')).toBeVisible()
  expect(api.featured.reports).toEqual([{ id: 'a1', reason: 'NOT_AS_SHOWN' }, { id: 'a1', reason: 'SOMETHING_ELSE' }])

  api.featured.reports = []
  api.featured.reported.clear()
  const homes = () => api.featured.asked.filter((a) => a.startsWith('GET /featured?')).length
  const beforeReload = homes()
  await page.reload()
  // Home's own reading after the reload comes first, so that only the one after the report is counted
  await expect.poll(homes).toBeGreaterThan(beforeReload)
  await expect(page.getByRole('dialog').getByRole('img', { name: /Haircut/ })).toBeVisible()
  const asked = homes()
  await page.getByRole('button', { name: 'Hide or report' }).click()
  await page.getByRole('button', { name: /isn't right to show/ }).click()
  // Read again: the ads under it change at once
  await expect.poll(homes).toBeGreaterThan(asked)
  await page.getByRole('button', { name: 'See the salon' }).click()
  await expect(page).toHaveURL(/\/salons\/s7$/)
})

test('an ad changed or stopped meanwhile says so and offers the salon', async ({ page, context, api }) => {
  api.featured.ads = [ad()]
  api.featured.unavailable.add('a1')
  await signedIn(context, api)
  await home(page)
  await card(page, 'a1').click()
  await expect(page.getByText("This card isn't available now.")).toBeVisible()
  await expect(page.getByRole('button', { name: 'See the salon' })).toBeVisible()
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Book', exact: true })).toHaveCount(0)
})

test('See all: 20 a page, the unseen first under their heading, the rest with Show more', async ({ page, context, api }) => {
  api.featured.ads = Array.from({ length: 23 }, (_, i) => ad({ id: `a${i}`, seen: i >= 2 && i < 8, salon: adSalon({ id: `s${100 + i}`, name: `Salon ${i}` }) }))
  await signedIn(context, api)
  await home(page)
  await page.getByRole('link', { name: 'See all ads nearby' }).click()
  await expect(page.getByRole('heading', { name: 'Ads nearby' })).toBeVisible()
  await expect(page.getByText("It isn't a rating or an award.")).toBeVisible()
  await expect(page.locator('button[data-ad]')).toHaveCount(20)
  await expect(page.getByRole('heading', { name: 'New to you' })).toBeVisible()
  await page.getByRole('button', { name: 'Show more salons' }).click()
  await expect(page.locator('button[data-ad]')).toHaveCount(23)
  await expect(page.getByRole('heading', { name: "You've seen these" })).toBeVisible()
  expect(api.featured.asked.filter((a) => a.includes('/featured/all')).at(-1)).toContain('&after=')
  // Each card says "Ad" before the name
  await expect(card(page, 'a0')).toContainText('AdSalon 0')
  // An opened ad closes back to where she was in the list
  await card(page, 'a22').scrollIntoViewIfNeeded()
  const at = await page.evaluate(() => window.scrollY)
  await card(page, 'a22').click()
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await page.evaluate(() => window.scrollY)).toBeCloseTo(at, -2)
})

test('See all with nothing left says so', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/featured')
  await expect(page.getByText(/No salons are featured near/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'See all salons' })).toBeVisible()
})

test('every salon near full: only the way to all ads, no box and nothing marked "Ad"', async ({ page, context, api }) => {
  api.featured.ads = [ad()]
  api.featured.allFull = true
  await signedIn(context, api)
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'See all ads nearby' })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Featured nearby/ })).toHaveCount(0)
  await expect(page.getByText('Ad', { exact: true })).toHaveCount(0)
})
