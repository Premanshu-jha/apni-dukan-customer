import type { Page } from '@playwright/test'
import { expect, signedIn, test } from './helpers'
import { addDays, istInstant, todayIst } from './mockApi'

/** What the first walk through the app against the real backend found (docs/scenarios.md, "The first real walk"). */

const box = (page: Page) => page.getByRole('searchbox', { name: 'Search salons' })
const top = async (what: ReturnType<Page['getByText']>) => (await what.boundingBox())!.y

/** A phone's screen, with someone who has been before: the tips, "Want to book again?" and a saved salon on Home. */
async function beenBefore(page: Page, context: Parameters<typeof signedIn>[0], api: Parameters<typeof signedIn>[1]) {
  await page.setViewportSize({ width: 360, height: 740 })
  await signedIn(context, api)
  api.completedVisit('b9')
  await page.goto('/')
  await expect(page.getByText('Want to book again?')).toBeVisible()
}

test('typing a service: the results come right under the search, the cards above step aside and come back', async ({ page, context, api }) => {
  await beenBefore(page, context, api)
  await box(page).pressSequentially('hair', { delay: 30 })
  await expect(page.getByText(/salons? matching ‘hair’ within 2 km/)).toBeVisible()
  await expect(page.getByText('Want to book again?')).toBeHidden()
  await expect(page.getByTestId('home-banners')).toBeHidden()
  await expect(box(page)).toBeFocused()   // still typing
  await expect(box(page)).toHaveValue('hair')
  // The first salon's name is well inside the screen, also above a phone's keyboard
  expect(await top(page.locator('a[data-index="0"]').getByText('Shine Unisex Salon'))).toBeLessThan(420)
  // Cleared: everything is back, and the box stays about where it was under the thumb (not pushed off the screen)
  const before = await top(box(page))
  await page.getByRole('button', { name: 'Clear search' }).click()
  await expect(page.getByText('Want to book again?')).toBeAttached()
  await expect(page.getByText(/salons within 2 km, nearest first/)).toBeAttached()
  expect(Math.abs((await top(box(page))) - before)).toBeLessThan(40)
})

test('a chip nobody offers: the words are in sight, about the service and not about a name or spelling', async ({ page, context, api }) => {
  api.cityName = 'Hyderabad'
  api.salons.forEach((s) => { s.searchServices = [{ name: 'Haircut', icon: 'HAIRCUT' }] })
  await beenBefore(page, context, api)
  await page.getByRole('group', { name: 'Services people look for most' }).getByRole('button', { name: 'Threading' }).click()
  const none = page.getByText('No salon within 2 km offers ‘Threading’ yet')
  await expect(none).toBeVisible()
  expect(await top(none)).toBeLessThan(500)
  await expect(page.getByText(/No salon named/)).toHaveCount(0)
  await expect(page.getByText(/spelling/)).toHaveCount(0)
  // Typed: a service's word too. A name still gets the words for names
  await box(page).fill('pedicure')
  await expect(page.getByText('No salon within 2 km offers ‘pedicure’ yet')).toBeVisible()
  await box(page).fill('Zenith')
  await expect(page.getByText('No salon named ‘Zenith’ in Hyderabad')).toBeVisible()
})

test('a filter on: the cards above step aside too, until it is taken off', async ({ page, context, api }) => {
  await beenBefore(page, context, api)
  await page.getByRole('button', { name: 'Filter', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Unisex' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /^Show / }).click()
  await expect(page.getByText('Want to book again?')).toBeHidden()
  await page.getByRole('button', { name: 'Remove Unisex' }).click()
  await expect(page.getByText('Want to book again?')).toBeVisible()
})

test('a salon opened without internet: said, with Try again, and it loads once the internet is back', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/')
  const card = page.getByRole('link', { name: /Shine Unisex Salon/ }).first()
  await expect(card).toBeVisible()
  // Its screen's code is on the phone already (as after a first visit), this salon isn't
  await page.getByRole('link', { name: /Royal Cuts/ }).click()
  await expect(page).toHaveURL(/\/salons\/s2$/)
  await expect(page.getByRole('main')).toContainText(/\w/)
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(card).toBeVisible()
  await context.setOffline(true)
  await card.click()
  await expect(page.getByText("You're offline or the server can't be reached. Try again.")).toBeVisible()
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
  await context.setOffline(false)
  await expect(page.getByRole('heading', { name: 'Shine Unisex Salon' })).toBeVisible()
})

test('a salon closed today: Pick a time says closed, not full', async ({ page, context, api }) => {
  await signedIn(context, api)
  const today = todayIst()
  api.closedDates = [today]
  api.noTimesOn = new Set([today])
  await page.goto('/salons/s1')
  await page.getByLabel(/Haircut/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await expect(page.getByText('Closed today: showing Tomorrow, the first day with free times.')).toBeVisible()
  await page.getByRole('group', { name: 'Day' }).getByRole('button').first().click()
  await expect(page.getByText('Closed today', { exact: true })).toBeVisible()
  await expect(page.getByText(/fully booked/)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Try Tomorrow' })).toBeVisible()
})

/** The first quarter hour at least this many minutes from now, as the time buttons name it. */
function soonTime(minutes: number) {
  const at = Math.ceil((Date.now() + minutes * 60_000) / 900_000) * 900_000
  const ist = new Date(at + 5.5 * 3600_000).toISOString()
  return { date: ist.slice(0, 10), time: ist.slice(11, 16), at: new Date(at).toISOString() }
}

test('Confirm for a time within the hour says only the rule that holds for it', async ({ page, context, api }) => {
  await signedIn(context, api)
  const soon = soonTime(20)
  api.extraTimes.push({ date: soon.date, time: soon.time })
  await page.goto('/salons/s1')
  await page.getByLabel(/Haircut/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  if (soon.date !== todayIst()) await page.getByRole('button', { name: 'Tomorrow' }).click()
  const [h, m] = soon.time.split(':').map(Number)
  await page.getByRole('button', { name: new RegExp(`^${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'} to `) }).click()
  await page.getByRole('button', { name: /Continue with/ }).click()
  await expect(page.getByText(/can't be moved\. Cancelling more than 10 minutes/)).toBeVisible()
  await expect(page.getByText(/You can cancel or move it/)).toHaveCount(0)
  await expect(page.getByText(/Free to cancel until/)).toHaveCount(0)
  await expect(page.getByText(/3 missed or late-cancelled bookings in 60 days/)).toBeVisible()
  // Booked: "Move or cancel it here" isn't promised either
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page.getByText('What happens next')).toBeVisible()
  await expect(page.getByText(/Move or cancel it here/)).toHaveCount(0)
})

test('Confirm for a later time keeps the usual rules', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/salons/s1')
  await page.getByLabel(/Haircut/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  await page.getByRole('button', { name: /^1:00 PM to / }).click()
  await page.getByRole('button', { name: /Continue with/ }).click()
  await expect(page.getByText(/You can cancel or move it from My bookings/)).toBeVisible()
  await expect(page.getByText(/Free to cancel until 1 hour before/)).toBeVisible()
})

test('12 minutes after the start: no "go as soon as you can", but call the salon or book again', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salonPhone = '+919848012345'
  api.bookings.push({ ...api.makeBooking('b1', ['v1'], new Date(Date.now() - 12 * 60_000).toISOString()), canMove: false })
  await page.goto('/bookings/b1')
  await expect(page.getByText(/The salon kept this until \d+:\d\d (AM|PM)\./)).toBeVisible()
  await expect(page.getByText(/Go as soon as you can/)).toHaveCount(0)
  await expect(page.getByText(/^Arrive by/)).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Call the salon' })).toHaveAttribute('href', 'tel:+919848012345')
  await page.getByRole('link', { name: 'Book another time' }).click()
  await expect(page).toHaveURL(/\/salons\/s1$/)
})

test('two bookings already: said on the salon page before anything is picked, with the way to them', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(addDays(todayIst(), 1), '10:00')))
  api.bookings.push(api.makeBooking('b2', ['v2'], istInstant(addDays(todayIst(), 2), '10:00')))
  await page.goto('/salons/s1')
  await expect(page.getByText('You already have 2 upcoming bookings. Cancel one to book another.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pick a time' })).toHaveCount(0)
  await page.getByRole('link', { name: 'See my bookings' }).click()
  await expect(page).toHaveURL(/\/bookings$/)
})

test('a booking that is over doesn\'t say "Pay at the salon"; one in the chair keeps directions quiet', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.completedVisit('b9')
  api.bookings.push({ ...api.makeBooking('b1', ['v1'], new Date(Date.now() - 5 * 60_000).toISOString()), status: 'IN_SERVICE', startCode: null, canMove: false, canChange: false })
  await page.goto('/bookings/b9')
  await expect(page.getByText('Done')).toBeVisible()
  await expect(page.getByText('Pay at the salon.')).toHaveCount(0)
  await page.goto('/bookings/b1')
  await expect(page.getByText('Pay at the salon.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Get directions' })).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
})

test('the count of visits says what they get for it', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.loyaltyRule = { every: 6, percent: 50, count: 0, countedSince: '2026-12-24' }
  await page.goto('/salons/s1')
  await page.getByLabel(/Haircut/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await expect(page.getByText('0 of 6 visits, counted since 24 Dec', { exact: true })).toBeVisible()
  await expect(page.getByText('Every 6th visit: 50% off', { exact: true })).toBeVisible()
})

test('"Find me again" says it looked, also at the same place; the card names the area first', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/')
  await expect(page.locator('a[data-index="0"]')).toContainText(/Kondapur, Shop 12, /)
  await page.getByRole('button', { name: 'Find me again' }).click()
  await expect(page.getByText('Showing salons near your current location')).toBeVisible()
})

test('the first tip on a salon page isn\'t under its photo', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salonPhoto = '/icon.svg'
  await page.goto('/salons/s1')
  const tip = page.getByRole('note').filter({ hasText: 'Pick a time' })
  await expect(tip).toBeVisible()
  const t = (await tip.boundingBox())!
  const photo = (await page.getByRole('img', { name: 'Shine Unisex Salon' }).boundingBox())!
  expect(photo.y).toBeGreaterThan(t.y + t.height)
})

for (const lang of ['en', 'hi', 'te', 'mr', 'ta', 'kn'] as const) for (const size of ['100%', '130%']) {
  test(`${lang}, text at ${size}: "Call us" and "WhatsApp us" keep their words inside their own buttons at 360 px`, async ({ page, context, api }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await signedIn(context, api)
    await context.addInitScript(([l, s]) => {
      localStorage.setItem('language', l)
      document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = s })
    }, [lang, size] as const)
    for (const path of ['/profile', '/contact']) {
      await page.goto(path)
      const call = page.locator('a[href^="tel:"].rounded-xl').first()
      await expect(call).toBeVisible()
      const fits = await call.evaluate((el) => [el, el.nextElementSibling!].map((b) => ({ over: b.scrollWidth - b.clientWidth, right: b.getBoundingClientRect().right })))
      for (const f of fits) {
        expect(f.over, path).toBeLessThanOrEqual(0)
        expect(f.right, path).toBeLessThanOrEqual(360)
      }
    }
  })
}

for (const state of ['on', 'off'] as const) for (const lang of ['en', 'hi', 'te', 'mr', 'ta', 'kn'] as const) {
  test(`${lang}, address search ${state}: the place bar is one line at 360 px`, async ({ page, context, api }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await signedIn(context, api)
    await context.addInitScript((l) => localStorage.setItem('language', l), lang)
    api.reverseAnswer = { ...api.reverseAnswer, addressLine: 'Shop 12, First Floor, Lake View Apartments, Main Road' }
    if (state === 'off') api.geocodeError = { status: 503, code: 'GEOCODING_OFF' }
    await page.goto('/')
    await expect(page.locator('a[data-index="0"]')).toBeVisible()
    if (state === 'on') await expect(page.getByText(/Lake View Apartments/)).toBeVisible()
    const change = page.locator('main a[href="/places"]').first()
    const bar = change.locator('xpath=ancestor::div[contains(@class, "rounded-xl")][1]')
    // One row of 44 px buttons inside the bar, everything on the same line and inside it
    expect((await bar.boundingBox())!.height).toBeLessThan(60)
    const place = bar.getByRole('button').first()
    const tops = await Promise.all([place, bar.getByRole('button').nth(1), change].map(async (x) => { const b = (await x.boundingBox())!; return { y: Math.round(b.y + b.height / 2), right: b.x + b.width } }))
    for (const x of tops) {
      expect(Math.abs(x.y - tops[0].y)).toBeLessThanOrEqual(2)
      expect(x.right).toBeLessThanOrEqual(344)
    }
    // Cut short on the line; a tap shows it whole
    await place.click()
    await expect(place).toHaveAttribute('aria-expanded', 'true')
    expect(await place.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
  })
}
