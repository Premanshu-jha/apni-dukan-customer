import { expect, signedIn, test } from './helpers'
import { addDays, istInstant, todayIst } from './mockApi'
import type { Page } from '@playwright/test'

/**
 * Loyalty has ended at a salon (its owner switched it off, or the plan ended: never said which): an earned reward has a last day, and
 * visits don't count (backend feat/loyalty-switch-2026-12). Today is 23 December 2026 (clock.ts). Scenarios LS1 to LS12.
 */
const tomorrow = () => addDays(todayIst(), 1)
const LAST = '2027-01-26'
const NAMED = /26 Jan/

async function toTimes(page: Page) {
  await page.goto('/salons/s1')
  await page.getByLabel(/Haircut/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  await expect(page.getByRole('button', { name: /^10:00 AM/ })).toBeVisible()
}
const offerBeatsIt = () => [{ id: 'of1', percentOff: 60, allServices: false, serviceIds: ['v1'], startsOn: tomorrow(), endsOn: tomorrow(), from: '13:00', until: '16:00' }]

test('the salon page says the reward with its last day, all of that day and not after', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.loyaltyReward = 50
  api.loyaltyLastDay = LAST
  await page.goto('/salons/s1')
  await expect(page.getByText('You have 50% off here. Book in the app by 26 Jan.', { exact: true })).toBeVisible()
  await expect(page.getByText(/your next booking here/)).toHaveCount(0)
  api.loyaltyLastDay = todayIst()
  await page.reload()
  await expect(page.getByText('You have 50% off here. Book in the app by 23 Dec.', { exact: true })).toBeVisible()
  // (A page kept from before midnight)
  api.loyaltyLastDay = addDays(todayIst(), -1)
  await page.reload()
  await expect(page.getByLabel(/Haircut/)).toBeVisible()
  await expect(page.getByText(/You have 50% off/)).toHaveCount(0)
})

test('a salon that takes no bookings by the last day: the reward isn’t promised', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.loyaltyReward = 50
  api.loyaltyLastDay = addDays(todayIst(), 2)
  api.salonPausedUntil = istInstant(addDays(todayIst(), 5), '10:00')
  await page.goto('/salons/s1')
  await expect(page.getByText(/isn't taking bookings until/).first()).toBeVisible()
  await expect(page.getByText(/You have 50% off/)).toHaveCount(0)
  // Takes no bookings at all, for who knows how long
  api.salonPausedUntil = null
  api.notTakingBookings = true
  await page.reload()
  await expect(page.getByText('Not taking online bookings right now')).toBeVisible()
  await expect(page.getByText(/You have 50% off/)).toHaveCount(0)
  api.notTakingBookings = false
  // Open again before it: said
  api.salonPausedUntil = istInstant(tomorrow(), '10:00')
  await page.reload()
  await expect(page.getByText('You have 50% off here. Book in the app by 25 Dec.', { exact: true })).toBeVisible()
})

test('Confirm: where the reward lowers nothing, until when it can still be used', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.loyaltyReward = 50
  api.loyaltyLastDay = LAST
  api.offers = offerBeatsIt()
  await toTimes(page)
  await page.getByRole('button', { name: /^1:00 PM to / }).click()
  await page.getByRole('button', { name: 'Continue with 1:00 PM' }).click()
  await expect(page.getByText("Your loyalty reward (50% off) doesn't lower the price at the time you picked. You can still use it: book by 26 Jan.", { exact: true })).toBeVisible()
  await expect(page.getByText(/stays for a later booking/)).toHaveCount(0)
  // The screen left open past the last day: nothing is offered that has ended
  api.loyaltyLastDay = addDays(todayIst(), -1)
  await page.reload()
  await expect(page.getByRole('button', { name: /^Book/ })).toBeVisible()
  await expect(page.getByText(/loyalty reward/)).toHaveCount(0)
})

test('at the times: visits don’t count any more; or the reward that ended, with its day; nothing while a booking is moved', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.loyaltyEnded = { rewardPercent: null, rewardLastDay: null }
  await toTimes(page)
  await expect(page.getByText("Loyalty at Shine Unisex Salon has ended. Visits don't count any more, also ones already booked.", { exact: true })).toBeVisible()
  await expect(page.getByText(/of \d+ visits/)).toHaveCount(0)
  api.loyaltyEnded = { rewardPercent: 50, rewardLastDay: '2026-12-22' }
  await toTimes(page)
  await expect(page.getByText('Your 50% reward at Shine Unisex Salon ended on 22 Dec.', { exact: true })).toBeVisible()
  await expect(page.getByText(/don't count any more/)).toHaveCount(0)
  // The day left out: nothing is said, not half a sentence
  api.loyaltyEnded = { rewardPercent: 50, rewardLastDay: null }
  await toTimes(page)
  await expect(page.getByText(/reward at Shine|has ended/)).toHaveCount(0)
  // Moving a booking: the server says null, whatever ended
  api.loyaltyEnded = { rewardPercent: null, rewardLastDay: null }
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '17:00')))
  await page.goto('/bookings/b1/move')
  await expect(page.getByRole('button', { name: /^5:15 PM/ })).toBeVisible()
  await expect(page.getByText(/has ended/)).toHaveCount(0)
})

test('the cancel question: a reward still good comes back until its last day; over, it doesn’t', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.loyaltyLastDay = LAST
  const b = api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '10:00'), undefined, 50)
  expect(b).toMatchObject({ rewardEnds: '2027-01-26T18:30:00.000Z', rewardLastDay: LAST })
  api.bookings.push(b)
  await page.goto('/bookings/b1')
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  const sheet = page.getByRole('dialog', { name: 'Cancel this booking?' })
  await expect(sheet.getByText('If you cancel, you can use your 50% reward again until 26 Jan.', { exact: true })).toBeVisible()
  Object.assign(b, { rewardEnds: istInstant(todayIst(), '00:00'), rewardLastDay: '2026-12-22' })
  await page.reload()
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  await expect(sheet.getByText("If you cancel, your 50% reward doesn't come back: it has ended.")).toBeVisible()
  await expect(sheet.getByText(/again until/)).toHaveCount(0)
})

for (const older of [true, false]) {
  test(`${older ? 'today’s live server (none of the new fields)' : 'no last day (loyalty is on, or the day isn’t said)'}: today’s words, and no day anywhere`, async ({ page, context, api }) => {
    await signedIn(context, api)
    api.beforeLoyaltySwitch = older
    if (older) api.loyaltyLastDay = LAST   // the old server knows the end, and tells it as rewardEnds only
    api.loyaltyReward = 50
    api.offers = offerBeatsIt()
    await page.goto('/salons/s1')
    await expect(page.getByText('You have 50% off your next booking here', { exact: true })).toBeVisible()
    await toTimes(page)
    await expect(page.getByText(/has ended|ended on/)).toHaveCount(0)
    await page.getByRole('button', { name: /^1:00 PM to / }).click()
    await page.getByRole('button', { name: 'Continue with 1:00 PM' }).click()
    await expect(page.getByText(/^Your loyalty reward \(50% off\) stays for a later booking/)).toBeVisible()
    await expect(page.getByText(NAMED)).toHaveCount(0)
    api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '10:00'), undefined, 50))
    await page.goto('/bookings/b1')
    await page.getByRole('button', { name: 'Cancel booking' }).click()
    await expect(page.getByRole('dialog', { name: 'Cancel this booking?' })).toBeVisible()
    await expect(page.getByText(/again until|doesn't come back/)).toHaveCount(0)
  })
}

test('the message "Your 50% off ends on …": its own sign in the list, and it opens the salon with the reward', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.loyaltyReward = 50
  api.loyaltyLastDay = LAST
  // LoyaltyEndsJob and notices/en.properties
  api.inbox.push({ id: 'n1', type: 'BOOKING_LOYALTY_ENDS', title: 'Your 50% off ends on 26 January', body: 'Loyalty at Shine Unisex Salon has ended. Your reward is still good: book in the app by 26 January.', url: '/salons/s1', sentAt: new Date().toISOString(), read: false })
  await page.goto('/notifications')
  const message = page.getByRole('button', { name: /Your 50% off ends on 26 January/ })
  await expect(message.locator('[aria-hidden]').first()).toHaveText('%')
  await message.click()
  await expect(page).toHaveURL(/\/salons\/s1$/)
  await expect(page.getByText('You have 50% off here. Book in the app by 26 Jan.', { exact: true })).toBeVisible()
})
