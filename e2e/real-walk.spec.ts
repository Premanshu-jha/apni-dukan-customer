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
  await expect(page.locator('#salon-list a[data-salon="s1"]')).toBeVisible()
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
  await expect(page.getByText(/salons you can book right now in Hyderabad/)).toBeAttached()
  expect(Math.abs((await top(box(page))) - before)).toBeLessThan(40)
})

test('a chip nobody offers: the words are in sight, about the service and not about a name or spelling', async ({ page, context, api }) => {
  api.salons.forEach((s) => { s.searchServices = [{ name: 'Haircut', icon: 'HAIRCUT' }] })
  await beenBefore(page, context, api)
  await page.getByRole('button', { name: 'Threading', exact: true }).click()
  const none = page.getByText('No salon you can book right now in Hyderabad offers ‘Threading’.')
  await expect(none).toBeVisible()
  expect(await top(none)).toBeLessThan(500)
  await expect(page.getByText(/No salon named/)).toHaveCount(0)
  await expect(page.getByText(/spelling/)).toHaveCount(0)
  // Typed: a service's word too. A name still gets the words for names
  await box(page).fill('pedicure')
  await expect(page.getByText('No salon you can book right now in Hyderabad offers ‘pedicure’.')).toBeVisible()
  await box(page).fill('Zenith')
  await expect(page.getByText(/No salon .*‘Zenith’/)).toBeVisible()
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
  const card = page.locator('#salon-list a[data-salon="s1"]')
  await expect(card).toBeVisible()
  // Its screen's code is on the phone already (as after a first visit), this salon isn't
  await page.locator('#salon-list a[data-salon="s2"]').click()
  await expect(page).toHaveURL(/\/salons\/s2$/)
  await expect(page.getByRole('main')).toContainText(/\w/)
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(card).toBeVisible()
  await context.setOffline(true)
  await card.click()
  await expect(page.getByText("You're offline or the server can't be reached. Try again.")).toBeVisible()
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
  await context.setOffline(false)
  await expect(page.getByRole('heading', { level: 1, name: 'Shine Unisex Salon' })).toBeVisible()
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
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page.getByText("You're booked!")).toBeVisible()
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

test('12 minutes after the start: no "go as soon as you can", but where to ask, and booking again', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salonPhone = '9848012345'
  api.bookings.push({ ...api.makeBooking('b1', ['v1'], new Date(Date.now() - 12 * 60_000).toISOString()), canMove: false })
  await page.goto('/bookings/b1')
  await expect(page.getByText(/The salon kept this until \d+:\d\d\s(AM|PM)\./)).toBeVisible()
  await expect(page.getByText(/Go as soon as you can/)).toHaveCount(0)
  await expect(page.getByText(/^Arrive by/)).toHaveCount(0)
  await expect(page.locator('a[href^="tel:"]')).toHaveCount(0)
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

test('"Find my location again" says it looked, also at the same place', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/')
  await page.getByRole('link', { name: /Change where to find salons/ }).click()
  await page.getByRole('button', { name: 'Find my location again' }).click()
  await expect(page.getByText('Showing salons near your current location')).toBeVisible()
})

for (const state of ['on', 'off'] as const) for (const lang of ['en', 'hi', 'te', 'mr', 'ta', 'kn'] as const) {
  test(`${lang}, address search ${state}: the place and Change are one line at 360 px`, async ({ page, context, api }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await signedIn(context, api)
    await context.addInitScript((l) => localStorage.setItem('language', l), lang)
    api.reverseAnswer = { ...api.reverseAnswer, addressLine: 'Shop 12, First Floor, Lake View Apartments, Main Road' }
    if (state === 'off') api.geocodeError = { status: 503, code: 'GEOCODING_OFF' }
    await page.goto('/')
    await expect(page.locator('a[data-index="0"]')).toBeVisible()
    if (state === 'on') await expect(page.getByText(/Lake View Apartments/)).toBeVisible()
    const place = page.locator('main a[href="/places"]').first()
    const box = (await place.boundingBox())!
    expect(box.height).toBeLessThan(60)
    expect(box.x + box.width).toBeLessThanOrEqual(352)
    // "Change" is whole, whatever the place's length; the place is cut with dots, and read out in full
    const change = place.locator('span').last()
    expect(await change.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0)
    if (state === 'on') await expect(place).toHaveAccessibleName(/Shop 12, First Floor, Lake View Apartments, Main Road/)
  })
}
