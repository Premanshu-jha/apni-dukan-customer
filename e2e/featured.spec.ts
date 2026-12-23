/*
 * Ads of salons nearby: "Featured nearby" on Home, "See all", the ad opened, "Don't show me this ad" and "Tell us".
 */
import { expect, signedIn, test } from './helpers'
import { ad, adSalon } from './featuredMock'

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

test('"Don’t show me this ad" takes it off at once and another may come; Undo brings it back', async ({ page, context, api }) => {
  api.featured.ads = [ad(), another]
  await signedIn(context, api)
  await home(page)
  await card(page, 'a1').click()
  await page.getByRole('button', { name: 'Tell us' }).click()
  await page.getByRole('button', { name: "Don't show me this ad" }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText(/You won't see ads from .+ again\./)).toBeVisible()
  await expect(card(page, 'a1')).toHaveCount(0)
  await expect(card(page, 'a2')).toBeVisible()
  expect([...api.featured.hidden]).toEqual(['s7'])
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(card(page, 'a1')).toBeVisible()
  expect([...api.featured.hidden]).toEqual([])
})

test('a picture that isn’t right to show is gone for her at once; a wrong price is told and stays', async ({ page, context, api }) => {
  api.featured.ads = [ad()]
  await signedIn(context, api)
  await home(page)
  await card(page, 'a1').click()
  await page.getByRole('button', { name: 'Tell us' }).click()
  await page.getByRole('button', { name: /isn't as shown/ }).click()
  await expect(page.getByText('Thank you. We got it.')).toBeVisible()
  await page.getByRole('button', { name: 'Back to the card' }).click()
  // He may be told again, also with another reason
  await page.getByRole('button', { name: 'Tell us more' }).click()
  await page.getByRole('button', { name: 'Something else' }).click()
  await expect(page.getByText('Thank you. We got it.')).toBeVisible()
  expect(api.featured.reports).toEqual([{ id: 'a1', reason: 'NOT_AS_SHOWN' }, { id: 'a1', reason: 'SOMETHING_ELSE' }])

  api.featured.reports = []
  api.featured.reported.clear()
  await page.reload()
  await page.getByRole('button', { name: 'Tell us' }).click()
  await page.getByRole('button', { name: /isn't right to show/ }).click()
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
