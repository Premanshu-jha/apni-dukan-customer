import { expect, signedIn, test } from './helpers'

/** Round 2026-12: the photos on a salon's page, its kind beside the rating, its brand. */

const pic = (n: number) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="hsl(${n * 50},40%,40%)"/></svg>`)}`

test('the page shows the front and inside photos; a tap opens one large; Back closes the photo, not the salon', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salonPhoto = pic(0)
  api.insidePhotos = [pic(1), pic(2), pic(3)]
  api.salonLevel = 'PREMIUM'
  api.salonCategory = 'BEAUTY_PARLOUR'
  await page.goto('/salons/s1')
  await expect(page.getByText('Premium')).toHaveCount(0)   // the field team's level isn't shown any more
  await expect(page.getByText('Beauty')).toBeVisible()
  await expect(page.getByText('1 / 4')).toBeVisible()
  // Swiped to the third: the counter follows, and that one opens large
  await page.getByRole('button', { name: /^Photo 3 of 4\. See all 4 photos$/ }).scrollIntoViewIfNeeded()
  await expect(page.getByText('3 / 4')).toBeVisible()
  await page.getByRole('button', { name: /^Photo 3 of 4\. See all 4 photos$/ }).click()
  const big = page.getByRole('dialog')
  await expect(big.getByRole('heading', { name: 'Photo 3 of 4' })).toBeVisible()
  await big.getByRole('button', { name: 'Next photo' }).click()
  await expect(big.getByRole('heading', { name: 'Photo 4 of 4' })).toBeVisible()
  // The last photo: Next dims but keeps the focus it had (a disabled button drops it to the page's top), and does nothing
  const next = big.getByRole('button', { name: 'Next photo' })
  await expect(next).toHaveAttribute('aria-disabled', 'true')
  await expect(next).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(big.getByRole('heading', { name: 'Photo 4 of 4' })).toBeVisible()
  await page.goBack()   // the phone's Back
  await expect(big).toHaveCount(0)
  await expect(page).toHaveURL(/\/salons\/s1$/)
  // The X closes it too, and the salon stays
  await page.getByRole('button', { name: /^Photo 1 of 4\. See all 4 photos$/ }).click()
  await expect(big).toBeVisible()
  await big.getByRole('button', { name: 'Close' }).click()
  await expect(big).toHaveCount(0)
  await expect(page).toHaveURL(/\/salons\/s1$/)
  // A link to a photo opens it, Escape closes it
  await page.goto('/salons/s1?photo=2')
  await expect(big.getByRole('heading', { name: 'Photo 2 of 4' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(big).toHaveCount(0)
})

test('a salon with only its front photo shows no counter and no small photos; none at all shows the plain picture', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salonPhoto = pic(0)
  await page.goto('/salons/s1')
  await expect(page.getByText(/ \/ \d/)).toHaveCount(0)
  // One photo: "Photo 1 of 1", never "See all 1 photos"
  await expect(page.getByRole('button', { name: 'Photo 1 of 1', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /See all/ })).toHaveCount(0)
  api.salonPhoto = null
  await page.reload()
  await expect(page.getByRole('button', { name: /^Photo 1 of/ })).toHaveCount(0)
})

test('the brand and its branches show under the rating', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salonLevel = 'CITY_BRAND'
  api.salonBrand = { name: 'Naturals', branchName: 'Kondapur', branches: 12 }
  await page.goto('/salons/s1')
  await expect(page.getByText('Naturals · Kondapur · 12 branches')).toBeVisible()
  await expect(page.getByText('City Brand')).toHaveCount(0)
})
