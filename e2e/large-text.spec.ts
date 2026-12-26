import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { BrowserContext } from '@playwright/test'
import { addDays, istInstant, todayIst } from './mockApi'
import { expect, signedIn, test } from './helpers'

/** Kabir's look of 26 December 2026: large text (130%) on a small phone, and what stands first on a screen. */

const words = (lang: string, area: string) => JSON.parse(readFileSync(join(process.cwd(), 'src/i18n', lang, `${area}.json`), 'utf8')) as Record<string, string>
const LANGS = ['en', 'hi', 'te', 'mr', 'ta', 'kn'] as const
async function large(context: BrowserContext, lang: string) {
  await context.addInitScript((l) => {
    localStorage.setItem('language', l)
    document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '130%' })
  }, lang)
}

for (const lang of LANGS) {
  test(`${lang} at 130%, 360 px: "Pick a time" stays on the screen, and Pick a time and Confirm open at their top`, async ({ page, context, api }) => {
    await page.setViewportSize({ width: 360, height: 640 })
    await signedIn(context, api)
    await large(context, lang)
    await page.goto('/salons/s1')
    await page.getByRole('checkbox').nth(0).check()
    await page.getByRole('checkbox').nth(1).check()
    const pick = page.getByRole('button', { name: words(lang, 'salon').pickTime, exact: true })
    const at = (await pick.boundingBox())!
    expect(at.x).toBeGreaterThanOrEqual(0)
    expect(at.x + at.width).toBeLessThanOrEqual(360)
    await page.evaluate(() => window.scrollTo(0, 400))
    await pick.click()
    const time = page.getByRole('button', { name: /^6:30 PM/ })
    await expect(time).toBeVisible()
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    await time.click()
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await page.locator('.sticky.bottom-0 button').click()
    await expect(page).toHaveURL(/\/confirm$/)
    await expect(page.getByText('Shine Unisex Salon').first()).toBeInViewport()
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  })

  test(`${lang} at 130%, 360 px: a booking's number is whole in the title, and Help is still there and read as "Help"`, async ({ page, context, api }) => {
    await page.setViewportSize({ width: 360, height: 640 })
    await signedIn(context, api)
    await large(context, lang)
    api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(addDays(todayIst(), 1), '11:30')))
    await page.goto('/bookings/b1')
    const title = page.getByRole('heading', { level: 1 })
    await expect(title).toContainText('K7M2QX')
    await expect.poll(() => title.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
    await expect(title).toHaveAccessibleName(words(lang, 'bookings').bookingNo.replace('{no}', 'K7M2QX'))
    const help = (await page.getByRole('link', { name: words(lang, 'ui').help, exact: true }).boundingBox())!
    expect(Math.min(help.width, help.height)).toBeGreaterThanOrEqual(44)
    expect(help.x + help.width).toBeLessThanOrEqual(360)
  })
}

test('at the usual text size the booking’s title and the word "Help" are both whole', async ({ page, context, api }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(addDays(todayIst(), 1), '11:30')))
  await page.goto('/bookings/b1')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Booking K7M2QX')
  await expect(page.getByRole('link', { name: 'Help', exact: true })).toHaveText('Help')
  expect((await page.getByRole('link', { name: 'Help', exact: true }).boundingBox())!.width).toBeGreaterThan(60)
})

test('a first-time hint at 130%: "Got it" stands under the words, which keep the whole row', async ({ page, context, api }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await signedIn(context, api)
  await large(context, 'ta')
  await page.goto('/salons/s1?services=v1')
  await page.getByRole('button', { name: words('ta', 'salon').pickTime, exact: true }).click()
  const note = page.getByRole('note')
  const text = (await note.getByRole('paragraph').boundingBox())!
  const got = (await note.getByRole('button').boundingBox())!
  expect(got.y).toBeGreaterThanOrEqual(text.y + text.height - 1)
  expect(text.width).toBeGreaterThan(230)
})

test('Home with a visit ahead: the booking stands first, and "At home right now?" isn’t asked', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(addDays(todayIst(), 3), '11:30')))
  api.user = { ...api.user, email: null, emailVerified: false }
  const session = api.savedSession()
  await context.addInitScript((s) => localStorage.setItem('ad.session', s), session)
  await page.goto('/')
  const booking = page.getByRole('region', { name: 'Your booking' })
  await expect(booking).toBeVisible()
  const verify = page.getByRole('link', { name: 'Verify now' })
  await expect(verify).toBeVisible()
  expect((await booking.boundingBox())!.y).toBeLessThan((await verify.boundingBox())!.y)
  await expect(page.getByRole('region', { name: 'At home right now?' })).toHaveCount(0)
})
