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
