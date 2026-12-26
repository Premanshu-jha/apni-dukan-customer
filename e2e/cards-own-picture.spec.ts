import { birthdayCard, visitCard } from './cardsMock'
import { expect, signedIn, test } from './helpers'

/* A salon's own picture (design 0): shown whole, its words under it, "Made with AI" where it applies. */

const TALL = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="450" height="800"><rect width="450" height="800" fill="#e8d8b0"/><rect x="100" y="200" width="250" height="400" fill="#7a2430"/></svg>')}`

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 })
})

test('the picture whole, the words under it and the AI mark, with Book on the screen', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.cards.cards.push(visitCard({ design: 0, photoUrl: TALL, line: null, words: 'New chairs, come and see', madeWithAi: true, link: null }))
  await page.goto('/salons/s1?card=c1')
  await page.getByRole('button', { name: /^Card from the salon/ }).click()
  const card = page.getByRole('dialog').first()
  await expect(card.getByRole('heading', { name: 'Time for your next visit' })).toBeVisible()
  await expect(card.getByText('New chairs, come and see')).toBeVisible()
  await expect(card.getByText('Made with AI')).toBeVisible()
  const picture = card.locator('[data-card="own"] img')
  await expect(picture).toBeVisible()
  expect(await picture.evaluate((i: HTMLImageElement) => [getComputedStyle(i).objectFit, i.naturalWidth, i.naturalHeight])).toEqual(['contain', 450, 800])
  await expect(card.getByRole('button', { name: 'Book', exact: true })).toBeInViewport()
})

test('a birthday picture with no words; no picture to show gives the drawn card', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.cards.cards.push(birthdayCard({ design: 0, photoUrl: TALL, line: null }))
  await page.goto('/salons/s1?card=c2')
  const card = page.getByRole('dialog').first()
  await expect(card.locator('[data-card="own"] img')).toBeVisible()
  await expect(card.getByText('Made with AI')).toHaveCount(0)
  api.cards.cards[0].photoUrl = null
  await page.reload()
  await expect(card.locator('[data-card="marigold"]')).toBeVisible()
})

/* The screen review of 23 Dec (M6, M7, L1, L4, L11). */

const fitsBox = (box: { y: number; height: number }, outer: { y: number; height: number }) => box.y >= outer.y - 1 && box.y + box.height <= outer.y + outer.height + 1

test('a tall picture is whole on the salon page too', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.cards.cards.push(visitCard({ design: 0, photoUrl: TALL, line: null, madeWithAi: true }))
  await page.goto('/salons/s1?card=c1')
  const slide = page.getByRole('button', { name: /^Card from the salon/ })
  await expect(slide.getByText('Made with AI')).toBeVisible()
  const outer = (await slide.boundingBox())!
  expect(fitsBox((await slide.locator('[data-card="own"] img').boundingBox())!, outer)).toBe(true)
  expect(fitsBox((await slide.getByText('Made with AI').boundingBox())!, outer)).toBe(true)
})

test('the focus is on what is shown after Tell us and Stop messages; Book brings the services', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.visitedS1 = true
  api.cards.cards.push(visitCard())
  await page.goto('/salons/s1?card=c1&view=1')
  const card = page.getByRole('dialog').first()
  // Opened by itself or by a tap, the title has no box around it
  const title = card.getByRole('heading', { name: 'Your chair is waiting.' })
  await expect(title).toBeFocused()
  expect(await title.evaluate((e) => getComputedStyle(e).outlineStyle)).toBe('none')
  await card.getByRole('button', { name: 'Tell us' }).click()
  await page.getByRole('button', { name: 'Something else' }).click()
  await expect(card.getByRole('heading', { name: 'Tell us' })).toBeFocused()
  await card.getByRole('button', { name: 'Back to the card' }).click()
  await expect(title).toBeFocused()
  await card.getByRole('button', { name: 'Book', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Services' })).toBeFocused()
  await expect(page.getByRole('heading', { name: 'Services' })).toBeInViewport()
})

test("a card's own link and number are never shown: nothing leaves the app", async ({ page, context, api }) => {
  await signedIn(context, api)
  api.cards.cards.push(visitCard({ link: { site: 'INSTAGRAM', page: 'PAGE', url: 'https://www.instagram.com/newlook/' } }))
  await page.goto('/salons/s1?card=c1')
  await page.getByRole('button', { name: /^Card from the salon/ }).click()
  await expect(page.getByRole('dialog').first().getByRole('heading', { name: 'Your chair is waiting.' })).toBeVisible()
  await expect(page.locator('a[href*="youtu"], a[href*="instagram"], a[href^="tel:"]')).toHaveCount(0)
})

test('a salon with photos, the card answering after it: the page opens on the card', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salonPhoto = TALL
  api.insidePhotos = [`${TALL}#2`, `${TALL}#3`]
  api.cards.cards.push(visitCard({ link: null }))
  await page.route('**/me/cards/c1', async (route) => {
    await new Promise((r) => setTimeout(r, 300))
    await route.fallback()
  })
  await page.goto('/salons/s1?card=c1')
  await expect(page.getByRole('button', { name: /^Card from the salon/ })).toBeInViewport()
  // The card has the top alone; the salon's own photos stand together after the services
  const photos = page.getByRole('group', { name: 'Photos of Shine Unisex Salon' })
  await expect(photos.getByRole('button')).toHaveCount(3)
  expect((await photos.boundingBox())!.y).toBeGreaterThan((await page.locator('#services-title').boundingBox())!.y)
})
