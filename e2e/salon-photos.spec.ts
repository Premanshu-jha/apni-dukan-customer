import type { Page } from '@playwright/test'
import { istInstant, todayIst } from './mockApi'
import { expect, signedIn, test } from './helpers'

/** The photos on a salon's page (all at once, a tap opens one large), its kind beside the rating, its brand. */

/** A drawn photo of this shape; the number makes each its own address. */
const pic = (n: number, w = 400, h = 300, fill = `hsl(${n * 50},40%,40%)`) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${fill}"/><!--${n}--></svg>`)}`
const block = (page: Page) => page.getByRole('group', { name: 'Photos of Shine Unisex Salon' })
const sizes = async (page: Page) => {
  const all = await block(page).getByRole('button').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => [r.width, r.height]))
  return all.map(([w, h]) => [Math.round(w), Math.round(h)])
}

test('all the photos at once, the outside one first; a tap opens that one large; X, Back and Escape close it, not the salon', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salonPhoto = pic(0)
  api.insidePhotos = [pic(1), pic(2), pic(3)]
  api.salonLevel = 'PREMIUM'
  api.salonCategory = 'BEAUTY_PARLOUR'
  await page.goto('/salons/s1')
  await expect(page.getByText('Premium')).toHaveCount(0)   // the field team's level isn't shown any more
  await expect(page.getByText('Beauty')).toBeVisible()
  await expect(block(page).getByRole('button')).toHaveCount(4)
  for (const name of ['Photo 1 of 4, outside', 'Photo 2 of 4, inside', 'Photo 3 of 4, inside', 'Photo 4 of 4, inside']) {
    await expect(block(page).getByRole('button', { name })).toBeInViewport({ ratio: 1 })
  }
  await expect(block(page)).toHaveText('')   // no "1 / 4", no "+2"
  await page.evaluate(() => window.scrollTo(0, 60))
  const third = block(page).getByRole('button', { name: 'Photo 3 of 4, inside' })
  await third.click()
  const big = page.getByRole('dialog')
  await expect(big.getByRole('heading', { name: 'Photo 3 of 4' })).toHaveText('3 of 4')
  await big.getByRole('button', { name: 'Next photo' }).click()
  await expect(big.getByRole('heading', { name: 'Photo 4 of 4' })).toBeVisible()
  // The last one: no arrow further, and the focus is on the other
  await expect(big.getByRole('button', { name: 'Next photo' })).toHaveCount(0)
  await expect(big.getByRole('button', { name: 'Previous photo' })).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(big.getByRole('heading', { name: 'Photo 4 of 4' })).toBeVisible()
  await page.goBack()   // the phone's Back
  await expect(big).toHaveCount(0)
  await expect(page).toHaveURL(/\/salons\/s1$/)
  await expect(third).toBeFocused()
  expect(await page.evaluate(() => window.scrollY)).toBe(60)
  await block(page).getByRole('button', { name: 'Photo 1 of 4, outside' }).click()
  await expect(big.getByRole('button', { name: 'Previous photo' })).toHaveCount(0)
  await big.getByRole('button', { name: 'Close' }).click()
  await expect(big).toHaveCount(0)
  await expect(page).toHaveURL(/\/salons\/s1$/)
  // A link to a photo opens it, Escape closes it
  await page.goto('/salons/s1?photo=2')
  await expect(big.getByRole('heading', { name: 'Photo 2 of 4' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(big).toHaveCount(0)
})

test('more inside photos than customers see: the first three, and the large view counts four, not all', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salonPhoto = pic(0)
  api.insidePhotos = [pic(1), pic(2), pic(3), pic(4), pic(5), pic(6)]
  await page.goto('/salons/s1')
  await expect(block(page).getByRole('button')).toHaveCount(4)
  await block(page).getByRole('button').last().click()
  const big = page.getByRole('dialog')
  await expect(big.getByRole('heading')).toHaveText('4 of 4')
  await expect(big.getByRole('button', { name: 'Next photo' })).toHaveCount(0)
})

for (const [width, want] of [
  [360, { 1: [[360, 240]], 2: [[239, 240], [119, 240]], 3: [[239, 240], [119, 119], [119, 119]], 4: [[360, 150], [119, 88], [119, 88], [119, 88]] }],
  [390, { 1: [[390, 240]], 2: [[259, 240], [129, 240]], 3: [[259, 240], [129, 119], [129, 119]], 4: [[390, 150], [129, 88], [129, 88], [129, 88]] }],
] as const) {
  test(`none to seven photos at ${width} px: one block, always 240 px high, every tile as drawn, at 130% text too`, async ({ page, context, api }) => {
    await page.setViewportSize({ width, height: 720 })
    await signedIn(context, api)
    const near = (got: number[][], wanted: readonly (readonly number[])[]) => {
      expect(got).toHaveLength(wanted.length)
      got.forEach((g, i) => g.forEach((n, j) => expect(Math.abs(n - wanted[i][j]), `${got}`).toBeLessThanOrEqual(1)))
    }
    for (const n of [0, 1, 2, 3, 4, 5, 7]) {
      api.salonPhoto = n ? pic(0) : null
      api.insidePhotos = Array.from({ length: Math.max(0, n - 1) }, (_, i) => pic(i + 1))
      await page.goto('/salons/s1')
      await expect(page.locator('#services-title')).toBeVisible()
      if (n === 0) {
        await expect(block(page)).toHaveCount(0)
        await expect(page.locator('[data-no-photo]')).toHaveText('SU')
        continue
      }
      near(await sizes(page), want[Math.min(n, 4) as 1 | 2 | 3 | 4])
      expect(Math.round((await block(page).boundingBox())!.height)).toBe(240)
      await page.evaluate(() => { document.documentElement.style.fontSize = '130%' })
      near(await sizes(page), want[Math.min(n, 4) as 1 | 2 | 3 | 4])
    }
    // Only inside photos: the first takes the large place, and is called inside
    api.salonPhoto = null
    api.insidePhotos = [pic(1), pic(2)]
    await page.goto('/salons/s1')
    await expect(block(page).getByRole('button').first()).toHaveAccessibleName('Photo 1 of 2, inside')
  })
}

test('the crop keeps the name board: a wide outside photo from its top, a tall one a little lower, the inside from the middle', async ({ page, context, api }) => {
  await signedIn(context, api)
  const at = (i: number) => block(page).locator('img').nth(i).evaluate((el) => getComputedStyle(el).objectPosition)
  api.salonPhoto = pic(0, 800, 500)
  api.insidePhotos = [pic(1, 300, 600)]
  await page.goto('/salons/s1')
  await expect.poll(() => at(0)).toBe('50% 10%')
  await expect.poll(() => at(1)).toBe('50% 50%')
  api.salonPhoto = pic(0, 500, 800)
  await page.reload()
  await expect.poll(() => at(0)).toBe('50% 30%')
})

test('small copies in the block, the big one only when a photo is opened; no neighbour’s big one ahead', async ({ page, context, api }) => {
  await signedIn(context, api)
  const asked: string[] = []
  await context.route('http://api.test/pictures/**', (route) => {
    asked.push(new URL(route.request().url()).pathname.split('/').pop()!)
    return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="40" height="30" fill="#456"/></svg>' })
  })
  const url = (n: string) => `http://api.test/pictures/${n}`
  api.salonPhoto = url('big0')
  api.salonPhotoSmall = url('small0')
  api.insidePhotos = [url('big1'), url('big2')]
  api.insidePhotosSmall = [url('small1'), null]   // no copy of the second yet: its big one
  await page.goto('/salons/s1')
  await expect.poll(() => [...asked].sort()).toEqual(['big2', 'small0', 'small1'])
  await block(page).getByRole('button').nth(1).click()
  await expect.poll(() => asked).toContain('big1')
  expect(asked).not.toContain('big0')
})

test('photos that don’t load: their places stay; opened large it says so, and Try again reads the salon again', async ({ page, context, api }) => {
  await signedIn(context, api)
  let broken = true
  await context.route('http://api.test/pictures/**', (route) => (broken ? route.abort() : route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="40" height="30" fill="#456"/></svg>' })))
  api.salonPhoto = 'http://api.test/pictures/a'
  api.insidePhotos = ['http://api.test/pictures/b', 'http://api.test/pictures/c']
  await page.setViewportSize({ width: 360, height: 720 })
  await page.goto('/salons/s1')
  await expect(block(page).locator('[data-no-photo]')).toHaveText('SU')
  await expect(block(page).locator('img')).toHaveCount(0)
  expect(await sizes(page)).toEqual([[239, 240], [119, 119], [119, 119]])
  await block(page).getByRole('button').nth(1).click()
  const big = page.getByRole('dialog')
  await expect(big.getByText("Couldn't load this photo.")).toBeVisible()
  const reads = () => api.calls.filter((c) => c.path === '/api/v1/salons/s1').length
  const before = reads()
  broken = false
  await big.getByRole('button', { name: 'Try again' }).click()
  await expect(big.locator('img')).toBeVisible()
  expect(reads()).toBeGreaterThan(before)
})

test('the large view: X and arrows 48 and 56 px, never on the photo, on a light and a dark one; a swipe moves one and stops at the end', async ({ page, context, api }) => {
  await page.setViewportSize({ width: 360, height: 720 })
  await signedIn(context, api)
  api.salonPhoto = pic(0, 400, 900, '#ffffff')
  api.insidePhotos = [pic(1, 400, 900, '#000000')]
  await page.goto('/salons/s1?photo=1')
  const big = page.getByRole('dialog')
  const title = big.getByRole('heading')
  const swipe = (dx: number) => big.locator('img').first().evaluate((el, d) => {
    const at = (x: number) => new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 })
    el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [at(180)], changedTouches: [at(180)] }))
    el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [at(180 + d)] }))
  }, dx)
  for (const [n, arrow] of [[1, 'Next photo'], [2, 'Previous photo']] as const) {
    await expect(title).toHaveText(`${n} of 2`)
    const photo = (await big.locator('img').first().boundingBox())!
    const x = (await big.getByRole('button', { name: 'Close' }).boundingBox())!
    const go = (await big.getByRole('button', { name: arrow }).boundingBox())!
    expect([Math.round(x.width), Math.round(x.height), Math.round(go.width), Math.round(go.height)]).toEqual([48, 48, 56, 56])
    expect(x.y + x.height).toBeLessThanOrEqual(photo.y + 1)
    expect(go.y).toBeGreaterThanOrEqual(photo.y + photo.height - 1)
    expect(await big.getByRole('button', { name: arrow }).evaluate((el) => getComputedStyle(el).borderColor)).toBe('rgb(90, 123, 181)')
    await swipe(-39)
    await expect(title).toHaveText(`${n} of 2`)
    await swipe(-60)
    await expect(title).toHaveText('2 of 2')
  }
  await swipe(60)
  await expect(title).toHaveText('1 of 2')
  // One photo alone: no arrows, no count
  api.insidePhotos = []
  await page.goto('/salons/s1?photo=1')
  await expect(big.getByRole('button')).toHaveCount(1)
  await expect(title).toHaveText('')
})

for (const lang of ['en', 'hi', 'te', 'ta', 'kn', 'mr']) {
  test(`${lang}: the first price shows without scrolling at 360 x 720, with four photos and the "Women staff" line`, async ({ page, context, api }) => {
    await page.setViewportSize({ width: 360, height: 720 })
    await context.addInitScript((l) => localStorage.setItem('language', l), lang)
    await signedIn(context, api)
    api.salonPhoto = pic(0)
    api.insidePhotos = [pic(1), pic(2), pic(3)]
    api.salons[0].priceGroup = 'MID'
    api.salons[0].load = { date: todayIst(), level: 'MANY', nextFree: istInstant(todayIst(), '17:00'), nextFreeTime: '17:00' }
    api.barbers = [{ id: 'r1', name: 'Lakshmi', photoUrl: null, woman: true }]
    await page.goto('/salons/s1')
    await expect(page.locator('html')).toHaveAttribute('lang', lang)
    const look = async () => {
      const floor = (await page.locator('.sticky.bottom-0').boundingBox())!.y
      const row = page.locator('main li label')
      const price = (await row.first().getByText('₹').last().boundingBox())!
      const second = (await row.nth(1).boundingBox())!
      return { price: Math.round(price.y + price.height), second: [Math.round(second.y), Math.round(second.y + second.height)], floor: Math.round(floor) }
    }
    const usual = await look()
    expect(usual.price).toBeLessThanOrEqual(usual.floor)
    // With large text the prices are further down: the footer then leads to them
    await page.evaluate(() => { document.documentElement.style.fontSize = '130%' })
    await page.waitForTimeout(200)
    const large = await look()
    if (large.price > large.floor) await expect(page.locator('.sticky.bottom-0 button')).toBeInViewport({ ratio: 1 })
    if (process.env.MEASURE) console.log(lang, JSON.stringify({ usual, large }))
  })
}

test('the brand and its branches show under the rating', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salonLevel = 'CITY_BRAND'
  api.salonBrand = { name: 'Naturals', branchName: 'Kondapur', branches: 12 }
  await page.goto('/salons/s1')
  await expect(page.getByText('Naturals · Kondapur · 12 branches')).toBeVisible()
  await expect(page.getByText('City Brand')).toHaveCount(0)
})
