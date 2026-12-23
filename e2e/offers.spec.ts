import { addDays, istInstant, SERVICES, todayIst } from './mockApi'
import { expect, signedIn, test } from './helpers'

const tomorrow = () => addDays(todayIst(), 1)

/** The list's offer as the backend sends it since part A. */
const card = (price: number, lower: boolean, percentShown: number | null = null) => ({
  percentOff: 25, startsOn: tomorrow(), endsOn: tomorrow(), id: 'of1', from: '13:00', until: '16:00', percentShown, lower, moreServices: 0,
  service: lower ? { name: 'Haircut', price: { serviceId: 'v1', offerId: 'of1', offerPricePaise: price, priceIsFrom: false, lowestPricePaise: 20000, lowestPriceIsFrom: false, lowestPeriod: 'LAST_30_DAYS' as const, lower } } : null,
})
const haircutOffer = () => ({ id: 'of1', percentOff: 25, allServices: false, serviceIds: ['v1'], startsOn: tomorrow(), endsOn: tomorrow(), from: '13:00', until: '16:00' })

test("a salon's offer: the badge, the page, Pick a time, Confirm and the booking", async ({ page, context, api }) => {
  await signedIn(context, api)
  // 25% off the haircut tomorrow, 13:00 to 16:00; its lowest of the 30 days before was ₹180, not the ₹200 it is now
  api.offers = [haircutOffer()]
  api.lowest = { v1: { paise: 18000 } }
  api.salons[0].offer = card(15000, true)
  await page.goto('/')
  const salon = page.getByRole('link', { name: /Shine Unisex Salon/ })
  await expect(salon.getByText(/^Haircut ₹150 on \d+ \w{3}, 1:00 PM to 4:00 PM$/)).toBeVisible()
  // The usual haircut price is left off that card
  await expect(salon).not.toContainText('Haircut ₹200')
  await expect(salon).toContainText('Beard trim ₹100')

  await salon.click()
  const offers = page.getByRole('region', { name: 'Offers' })
  await expect(offers).toContainText('Haircut ₹150')
  await expect(offers).toContainText('1:00 PM to 4:00 PM')
  await expect(offers).not.toContainText('% off')
  const haircut = page.getByRole('listitem').filter({ hasText: 'Haircut' })
  await expect(haircut.locator('s')).toHaveText('₹180')   // the 30-day lowest, never the ₹200 it is now
  await expect(haircut).toContainText('Was ₹180, now ₹150')
  await expect(haircut).toContainText('Lowest in the 30 days before this offer: ₹180')

  await page.getByLabel(/Haircut/).check()
  await expect(page.getByText('1 service · from ₹150')).toBeVisible()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  await expect(page.getByText('1:00 PM to 4:00 PM: ₹150.')).toBeVisible()
  await expect(page.locator('s')).toHaveCount(0)
  await page.getByRole('button', { name: /^3:45 PM to / }).click()
  await page.getByRole('button', { name: 'Continue with 3:45 PM · ₹150' }).click()
  await expect(page.getByText("The salon's offer price at this time.")).toBeVisible()
  await expect(page.getByText('Lowest in the 30 days before this offer: ₹180')).toBeVisible()
  await expect(page.locator('s', { hasText: '₹180' })).toHaveCount(2)   // the line and the total
  await expect(page.locator('s', { hasText: '₹200' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Book now' }).click()

  // Her booking: what she pays, nothing crossed out
  await expect(page.getByText('Total · about 30 min')).toBeVisible()
  await expect(page.locator('s')).toHaveCount(0)
  expect(api.bookings[0].totalPricePaise).toBe(15000)
})

test('a price that is not below the last 30 days: no badge, nothing crossed out, "Different price at some times"', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.offers = [haircutOffer()]
  api.lowest = { v1: { paise: 15000 } }
  api.salons[0].offer = card(15000, false)
  await page.goto('/')
  await expect(page.getByRole('link', { name: /Shine Unisex Salon/ })).not.toContainText('₹150')
  await page.goto('/salons/s1')
  await expect(page.getByRole('region', { name: 'Different price at some times' })).toContainText('Haircut ₹150')
  await expect(page.getByRole('heading', { name: 'Offers' })).toHaveCount(0)
  await expect(page.locator('s')).toHaveCount(0)
  await page.getByLabel(/Haircut/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  await page.getByRole('button', { name: /^3:45 PM to / }).click()
  await page.getByRole('button', { name: 'Continue with 3:45 PM · ₹150' }).click()
  await expect(page.getByText("The salon's price at this time.")).toBeVisible()
  await expect(page.locator('s')).toHaveCount(0)
})

test('"% off" only from percentShown; only the really cheaper service is named at Confirm and on the booking', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.offers = [{ id: 'of1', percentOff: 20, allServices: true, serviceIds: [], startsOn: tomorrow(), endsOn: tomorrow(), from: null, until: null }]
  await page.goto('/salons/s1')
  await expect(page.getByRole('region', { name: 'Offers' })).toContainText('20% off')
  // Beard trim was already ₹80 this month: it is not cheaper, so no "% off" for the offer either
  api.lowest = { v2: { paise: 8000 } }
  await page.reload()
  await expect(page.getByRole('region', { name: 'Offers' })).not.toContainText('% off')
  await page.getByLabel(/Haircut/).check()
  await page.getByLabel(/Beard trim/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  await page.getByRole('button', { name: /^3:45 PM to / }).click()
  await page.getByRole('button', { name: /^Continue with 3:45 PM · ₹240$/ }).click()
  await expect(page.getByText('Haircut is ₹160 at this time.')).toBeVisible()
  await expect(page.locator('s', { hasText: '₹280' })).toBeVisible()   // ₹200 lowest + the ₹80 paid for the beard
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page.getByText('Haircut is ₹160 at this time.')).toBeVisible()
  await expect(page.locator('s')).toHaveCount(0)
})

test('a backend from before part A: the prices alone, nothing crossed out and no "% off"', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.beforePartA = true
  api.offers = [{ id: 'of1', percentOff: 25, allServices: true, serviceIds: [], startsOn: tomorrow(), endsOn: tomorrow(), from: null, until: null }]
  api.salons[0].offer = { percentOff: 25, startsOn: tomorrow(), endsOn: tomorrow() }
  await page.goto('/')
  await expect(page.getByRole('link', { name: /Shine Unisex Salon/ })).not.toContainText('% off')
  await page.goto('/salons/s1')
  await expect(page.getByLabel(/Haircut/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Offers' })).toHaveCount(0)
  await page.getByLabel(/Haircut/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  await page.getByRole('button', { name: /^3:45 PM to / }).click()
  await page.getByRole('button', { name: 'Continue with 3:45 PM · ₹150' }).click()
  await expect(page.getByText('Total · about 30 min')).toBeVisible()
  await expect(page.locator('s')).toHaveCount(0)
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page.getByText('Total · about 30 min')).toBeVisible()
  await expect(page.locator('s')).toHaveCount(0)
})

test("the salon page ends with how to complain, how salons are ordered and the business registration line", async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/salons/s1')
  const about = page.getByRole('region', { name: 'Questions or a complaint about this salon?' })
  await expect(about.getByRole('link', { name: '+91 63016 47629' })).toHaveAttribute('href', 'tel:+916301647629')
  await expect(about.getByRole('link', { name: /@/ })).toHaveAttribute('href', /^mailto:/)
  await expect(about).toContainText('Clozest lists salons nearest first. No salon can pay to move up the list.')
  await expect(about).toContainText("Business registration: the salon hasn't told us yet")
})

test("the offer message's link picks the services the offer covers", async ({ page, context, api }) => {
  await signedIn(context, api)
  api.offers = [{ id: 'of1', percentOff: 20, allServices: false, serviceIds: ['v1', 'v2', 'gone'], startsOn: todayIst(), endsOn: tomorrow(), from: null, until: null }]
  await page.goto('/salons/s1?offer=of1')
  await expect(page.getByLabel(/Haircut/)).toBeChecked()
  await expect(page.getByLabel(/Beard trim/)).toBeChecked()
  await expect(page).toHaveURL(/\/salons\/s1$/)
})

test('offer messages: stopped for one salon on its page, or for every salon on the profile', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.visitedS1 = true
  await page.goto('/salons/s1')
  const one = page.getByRole('switch', { name: /Offer messages from this salon/ })
  await expect(one).toHaveAttribute('aria-checked', 'true')
  await one.click()
  await expect(one).toHaveAttribute('aria-checked', 'false')
  await expect.poll(() => api.mutedS1).toBe(true)

  await page.goto('/profile')
  const all = page.getByRole('switch', { name: /Offers from salons I've visited/ })
  const comeBack = page.getByRole('switch', { name: /Come-back reminders/ })
  await expect(all).toHaveAttribute('aria-checked', 'true')
  await all.click()
  await expect(all).toHaveAttribute('aria-checked', 'false')
  // Only this switch was sent: the come-back reminders stay as they were
  await expect.poll(() => api.salonOffers).toBe(false)
  expect(api.comeBackReminders).toBe(true)
  await expect(comeBack).toHaveAttribute('aria-checked', 'true')
  const sent = api.calls.filter((c) => c.method === 'PUT' && c.path === '/api/v1/me/salon-preferences').at(-1)!
  expect(sent.body).toEqual({ salonOffers: false })
})

test('Confirm shows the price as it is now: an offer ended after the time was picked shows the normal price', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.offers = [{ id: 'of1', percentOff: 25, allServices: true, serviceIds: [], startsOn: tomorrow(), endsOn: tomorrow(), from: null, until: null }]
  await page.goto('/salons/s1')
  await page.getByLabel(/Haircut/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  await page.getByRole('button', { name: /^3:45 PM to / }).click()
  api.offers = []   // the owner ends it now
  await page.getByRole('button', { name: 'Continue with 3:45 PM' }).click()
  await expect(page.getByText("The salon's offer price at this time.")).toHaveCount(0)
  await expect(page.getByText('Total · about 30 min')).toBeVisible()
  await expect(page.locator('s', { hasText: '₹200' })).toHaveCount(0)
})

test('moving into a cheaper time: the total and each cheaper service with its 30-day lowest', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.offers = [{ id: 'of1', percentOff: 25, allServices: true, serviceIds: [], startsOn: tomorrow(), endsOn: tomorrow(), from: '13:00', until: '16:00' }]
  api.bookings.push(api.makeBooking('b1', ['v1'], new Date(Date.parse(`${tomorrow()}T17:15:00+05:30`)).toISOString()))
  await page.goto('/bookings/b1/move')
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  await page.getByRole('button', { name: /^1:00 PM to / }).click()
  const said = page.getByRole('status')
  await expect(said).toContainText('Was ₹200, now ₹150')
  await expect(said).toContainText('Lowest in the 30 days before this offer: ₹200')
})

test('moving a booking is priced again: out of the offer the normal price, said before moving', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.offers = [{ id: 'of1', percentOff: 25, allServices: true, serviceIds: [], startsOn: tomorrow(), endsOn: tomorrow(), from: '13:00', until: '16:00' }]
  const b = api.makeBooking('b1', ['v1'], new Date(Date.parse(`${tomorrow()}T13:00:00+05:30`)).toISOString())
  api.bookings.push(b)
  expect(b.totalPricePaise).toBe(15000)
  await page.goto('/bookings/b1/move')
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  await page.getByRole('button', { name: /^5:15 PM to / }).click()
  await expect(page.getByRole('status')).toContainText("₹200 (you pay ₹150 today). The salon's offer doesn't cover that time.")
  await page.getByRole('button', { name: 'Move to 5:15 PM' }).click()
  await expect(page).toHaveURL(/\/bookings\/b1$/)
  expect(api.bookings[0].totalPricePaise).toBe(20000)
})

test('an offer link for an offer that has ended says so; a backend without offers shows no offers switch', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/salons/s1?offer=gone')
  await expect(page.getByText("That offer has ended. The prices below are the salon's own.")).toBeVisible()
  // An older backend: its preferences have no salonOffers, and it would refuse one
  await page.route('**/api/v1/me/salon-preferences', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ comeBackReminders: true }) }))
  await page.goto('/profile')
  await expect(page.getByRole('switch', { name: /Come-back reminders/ })).toBeVisible()
  await expect(page.getByRole('switch', { name: /Offers from salons I've visited/ })).toHaveCount(0)
})

test('Confirm says when the picked time was taken meanwhile, instead of a price for it', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/salons/s1')
  await page.getByLabel(/Haircut/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  await page.getByRole('button', { name: /^3:45 PM to / }).click()
  api.gone.add(new Date(Date.parse(`${tomorrow()}T15:45:00+05:30`)).toISOString())
  await page.getByRole('button', { name: 'Continue with 3:45 PM' }).click()
  await expect(page.getByText("That time isn't free any more.")).toBeVisible()
  await page.getByRole('button', { name: 'Pick another time' }).click()
  await expect(page).toHaveURL(/\/salons\/s1\/book$/)
})

test('moving: a price changed just now moves nothing, shows the new price and asks again', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(addDays(todayIst(), 1), '10:00')))
  await page.goto('/bookings/b1')
  await page.getByRole('button', { name: 'Move to another time' }).click()
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  await page.getByRole('button', { name: /^5:15 PM to / }).click()
  // The salon publishes 25% off the haircut while the screen is open
  api.offers = [{ id: 'of1', percentOff: 25, allServices: false, serviceIds: ['v1'], startsOn: addDays(todayIst(), 1), endsOn: addDays(todayIst(), 1), from: null, until: null }]
  await page.getByRole('button', { name: 'Move to 5:15 PM' }).click()
  await expect(page.getByText('The price changed just now. It is now ₹150. Check it, then tap Move again.')).toBeVisible()
  expect(api.bookings[0].totalPricePaise).toBe(20000)
  await expect(page.getByRole('status').filter({ hasText: 'At 5:15 PM' })).toContainText('₹150')
  await page.getByRole('button', { name: 'Move to 5:15 PM' }).click()
  await expect(page).toHaveURL(/\/bookings\/b1$/)
  expect(api.bookings[0].totalPricePaise).toBe(15000)
})

test('one service cheaper and one not: "Offers" lists the cheaper one; a row keeps today\'s price with the offer under it', async ({ page, context, api }) => {
  await signedIn(context, api)
  // The beard trim was already ₹60 this month: its ₹75 is not cheaper
  api.offers = [{ id: 'of1', percentOff: 25, allServices: false, serviceIds: ['v1', 'v2'], startsOn: tomorrow(), endsOn: tomorrow(), from: null, until: null }]
  api.lowest = { v2: { paise: 6000 } }
  await page.goto('/salons/s1')
  const cheaper = page.getByRole('region', { name: 'Offers' }).locator('p', { hasText: 'Haircut' })
  await expect(cheaper).not.toContainText('Beard trim')
  await expect(page.getByRole('region', { name: 'Offers' }).getByRole('heading', { name: 'Different price at some times' })).toBeVisible()
  const haircut = page.getByRole('listitem').filter({ hasText: 'Haircut' })
  await expect(haircut).toContainText("Today's price ₹200")
  await expect(haircut.locator('s')).toHaveText('₹200')
  await expect(haircut).toContainText('Was ₹200, now ₹150')
  // Not cheaper: the lowest is still said beside the two prices, with nothing crossed out
  const beard = page.getByRole('listitem').filter({ hasText: 'Beard trim' })
  await expect(beard).toContainText("Today's price ₹100")
  await expect(beard).toContainText('Lowest in the 30 days before this offer: ₹60')
  await expect(beard.locator('s')).toHaveCount(0)
})

test('a service too new for 30 days says "Lowest price before this offer"; a licensed salon keeps the registration line', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.offers = [haircutOffer()]
  api.lowest = { v1: { paise: 18000, period: 'BEFORE_OFFER' } }
  api.licensedUntil = addDays(todayIst(), 100)
  await page.goto('/salons/s1')
  await expect(page.getByRole('listitem').filter({ hasText: 'Haircut' })).toContainText('Lowest price before this offer: ₹180')
  await expect(page.getByRole('region', { name: 'Questions or a complaint about this salon?' })).toContainText("Business registration: the salon hasn't told us yet")
})

test('a price is crossed out on the salon page only with its 30-day line: none when the offer is not in the answer', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.offers = [haircutOffer()]
  api.lowest = { v1: { paise: 18000 } }
  api.offersLeftOffPage = true
  await page.goto('/salons/s1')
  await expect(page.getByRole('listitem').filter({ hasText: 'Haircut' })).toContainText('₹200')
  await expect(page.locator('s')).toHaveCount(0)
})

test('more than two cheaper services are not named again at Confirm and on the booking', async ({ page, context, api }) => {
  SERVICES.push({ id: 'v4', name: 'Head massage', durationMinutes: 15, pricePaise: 10000, priceIsFrom: false })
  try {
    await signedIn(context, api)
    api.offers = [{ id: 'of1', percentOff: 20, allServices: true, serviceIds: [], startsOn: tomorrow(), endsOn: tomorrow(), from: null, until: null }]
    api.lowest = { v4: { paise: 8000 } }
    await page.goto('/salons/s1')
    for (const name of [/Haircut/, /Beard trim/, /Hair colour/, /Head massage/]) await page.getByLabel(name).check()
    await page.getByRole('button', { name: 'Pick a time' }).click()
    await page.getByRole('button', { name: 'Tomorrow' }).click()
    await page.getByRole('button', { name: /^3:45 PM to / }).click()
    await page.getByRole('button', { name: /^Continue with 3:45 PM · / }).click()
    await expect(page.getByText(/Total · about/)).toBeVisible()
    await expect(page.getByText(/ at this time\.$/)).toHaveCount(0)
    await page.getByRole('button', { name: 'Book now' }).click()
    await expect(page.getByText(/Total · about/)).toBeVisible()
    await expect(page.getByText(/ at this time\.$/)).toHaveCount(0)
  } finally {
    SERVICES.pop()
  }
})
