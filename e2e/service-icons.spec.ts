import type { Locator, Page } from '@playwright/test'
import { addDays, istInstant, SERVICES, todayIst } from './mockApi'
import { expect, signedIn, test } from './helpers'

/** How a service's row is drawn, as on the salon's web page: its circle, name, the line under it, and its price. */
async function look(row: Locator, price: string) {
  const css = (l: Locator, ...props: string[]) => l.evaluate((e, p) => p.map((x) => getComputedStyle(e).getPropertyValue(x)), props)
  const circle = row.locator('span:has(> svg[data-icon])')
  expect(await css(circle, 'width', 'height', 'background-color', 'color')).toEqual(['40px', '40px', 'rgb(255, 226, 194)', 'rgb(10, 31, 68)'])
  expect(parseFloat((await css(circle, 'border-top-left-radius'))[0])).toBeGreaterThanOrEqual(20)
  await expect(circle.locator('svg')).toHaveAttribute('width', '22')
  const text = circle.locator('xpath=following::span[1]')
  expect(await css(text.locator('> span').nth(0), 'font-weight', 'color')).toEqual(['600', 'rgb(238, 243, 255)'])
  expect(await css(text.locator('> span').nth(1), 'font-weight', 'font-size', 'color')).toEqual(['400', '13px', 'rgb(169, 185, 218)'])
  expect(await css(row.getByText(price, { exact: true }).first(), 'font-weight', 'color')).toEqual(['700', 'rgb(238, 243, 255)'])
}

/** Every word of the service names on one line, and nothing wider than the phone. */
async function wordsWhole(page: Page, spacing = '0') {
  // Wider letters stand for a phone with a wider font
  await page.evaluate((s) => { document.body.style.letterSpacing = s }, spacing)
  const broken = await page.locator('span:has(> svg[data-icon]) + span > span:first-child').evaluateAll((names) =>
    names.flatMap((n) => {
      const text = n.firstChild as Text
      return [...text.data.matchAll(/\S+/g)].filter((m) => {
        const r = document.createRange()
        r.setStart(text, m.index)
        r.setEnd(text, m.index + m[0].length)
        return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1
      }).map((m) => m[0])
    }))
  expect(broken).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
}

test('every service shows its picture, on the salon page and when confirming', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/salons/s1')
  const row = (name: string) => page.locator('label', { hasText: name })
  await expect(row('Haircut').locator('svg[data-icon="HAIRCUT"]')).toBeVisible()   // the owner's choice
  await expect(row('Beard trim').locator('svg[data-icon="BEARD"]')).toBeVisible()   // none saved: the one its name fits
  await expect(row('Hair colour').locator('svg[data-icon="HAIR_COLOUR"]')).toBeVisible()
  await expect(row('Haircut').locator('svg')).toHaveAttribute('aria-hidden', 'true')   // the name says it

  await page.getByLabel(/Haircut/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  await page.getByRole('button', { name: /^11:30 AM to / }).click()
  await page.getByRole('button', { name: /Continue with/ }).click()
  await expect(page.locator('li', { hasText: 'Haircut' }).locator('svg[data-icon="HAIRCUT"]')).toBeVisible()
})

test('the second set: a picture the owner picked from it is drawn (a trim is a clipper, not the beard)', async ({ page, context, api }) => {
  const trim = SERVICES.find((s) => s.id === 'v2') as { icon?: string | null }
  trim.icon = 'TRIM'
  try {
    await signedIn(context, api)
    await page.goto('/salons/s1')
    await expect(page.locator('label', { hasText: 'Beard trim' }).locator('svg[data-icon="TRIM"]')).toBeVisible()
  } finally {
    trim.icon = undefined
  }
})

test("a service looks as on the salon's web page: a navy picture on a round cream background, a bold name, minutes under it, a bold price", async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/salons/s1')
  const row = (name: string) => page.locator('label', { hasText: name })
  await look(row('Haircut'), '₹200')
  // Picked: the row changes (its edge and fill), its picture and words don't
  await page.getByLabel(/Beard trim/).check()
  await look(row('Beard trim'), '₹100')
  await expect(row('Beard trim')).toHaveClass(/border-brand/)
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  await page.getByRole('button', { name: /^11:30 AM to / }).click()
  await page.getByRole('button', { name: /Continue with/ }).click()
  await look(page.locator('li', { hasText: 'Beard trim' }), '₹100')
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(addDays(todayIst(), 2), '10:00')))
  await page.goto('/bookings/b1')
  await look(page.locator('li', { hasText: 'Haircut' }), '₹200')
})

test("an offer's price on its line is the light orange and bold, the old one struck and quiet", async ({ page, context, api }) => {
  await signedIn(context, api)
  const day = addDays(todayIst(), 1)
  api.offers = [{ id: 'of1', percentOff: 25, allServices: false, serviceIds: ['v1'], startsOn: day, endsOn: day, from: '13:00', until: '16:00' }]
  api.lowest = { v1: { paise: 18000 } }
  await page.goto('/salons/s1')
  const now = page.locator('label', { hasText: 'Haircut' }).getByText('₹150', { exact: true })
  await expect(now).toHaveCSS('color', 'rgb(255, 190, 123)')
  await expect(now).toHaveCSS('font-weight', '700')
  await expect(page.locator('label', { hasText: 'Haircut' }).locator('s')).toHaveCSS('color', 'rgb(169, 185, 218)')
})

for (const lang of ['en', 'te', 'ta'])
  test(`a long service name with a "from" price at 360 px: no word broken, nothing off the screen (${lang})`, async ({ page, context, api }) => {
    ;(SERVICES as unknown[]).push({ id: 'v4', name: 'Hair straightening', durationMinutes: 150, pricePaise: 350000, priceIsFrom: true })
    try {
      await page.setViewportSize({ width: 360, height: 740 })
      await signedIn(context, api)
      await context.addInitScript((l) => localStorage.setItem('language', l), lang)
      await page.goto('/salons/s1')
      await expect(page.locator('label svg[data-icon]')).toHaveCount(4)
      await wordsWhole(page)
      await wordsWhole(page, '0.08em')
      api.bookings.push(api.makeBooking('b1', ['v1', 'v4'], istInstant(addDays(todayIst(), 2), '10:00')))
      await page.goto('/bookings/b1')
      await expect(page.locator('li svg[data-icon]')).toHaveCount(2)
      await wordsWhole(page)
      await wordsWhole(page, '0.08em')
    } finally {
      SERVICES.splice(3)
    }
  })

test('a service named with one very long word stays on the screen at 360 px, its price too', async ({ page, context, api }) => {
  ;(SERVICES as unknown[]).push({ id: 'v4', name: 'Straighteningandsmootheningtreatment', durationMinutes: 150, pricePaise: 350000, priceIsFrom: true })
  try {
    await page.setViewportSize({ width: 360, height: 740 })
    await signedIn(context, api)
    await page.goto('/salons/s1')
    const row = page.locator('label', { hasText: 'Straighteningand' })
    await expect(row.getByText('from ₹3,500')).toBeVisible()
    const inside = await row.evaluate((r) => [...r.querySelectorAll('span')].every((x) => x.getBoundingClientRect().right <= r.getBoundingClientRect().right))
    expect(inside).toBe(true)
  } finally {
    SERVICES.splice(3)
  }
})
