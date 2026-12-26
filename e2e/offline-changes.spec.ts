import type { Page } from '@playwright/test'
import { addDays, istInstant, todayIst, type MockApi } from './mockApi'
import { expect, signedIn, test } from './helpers'

/**
 * Tapped without internet: it fails at once and says that nothing was sent; nothing is sent later. An answer lost on the way is
 * another thing: the app looks, and says it doesn't know when it can't. (Ananya's M1, 26 December 2026.)
 */
const NOTHING = "You're offline. Nothing was sent. Try again."
const UNKNOWN = "No answer came back, so we don't know if it went through. Try again."
const changes = (api: MockApi) => api.calls.filter((c) => c.method !== 'GET' && !c.path.startsWith('/api/v1/auth/') && !/push|seen/.test(c.path))
/** Back online, and everything that would go out by itself has had its time. */
async function backOnline(page: Page) {
  await page.context().setOffline(false)
  await page.evaluate(() => { window.dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange', { bubbles: true })) })
  await page.waitForTimeout(700)
}
const tomorrow = () => addDays(todayIst(), 1)

test('cancel offline: said at once; "Keep it" keeps it, also when the internet is back', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '11:30')))
  await page.goto('/bookings/b1')
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Yes, cancel it' }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveText(NOTHING, { timeout: 1500 })
  await page.getByRole('button', { name: 'Keep it' }).click()
  await backOnline(page)
  expect(changes(api)).toEqual([])
  expect(api.bookings[0].status).toBe('CONFIRMED')
  await expect(page.getByRole('button', { name: 'Cancel booking' })).toBeVisible()
  // Asked again, the old words are gone; now it works
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveCount(0)
  await page.getByRole('button', { name: 'Yes, cancel it' }).click()
  await expect(page.getByText('Cancelled.', { exact: true })).toBeVisible()
})

test('book offline: nothing booked, and another time chosen meanwhile is the only booking', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/salons/s1')
  await page.getByLabel(/Haircut/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('button', { name: /^6:30 PM/ }).click()
  await page.getByRole('button', { name: /Continue with 6:30 PM/ }).click()
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page.getByRole('alert')).toContainText("You're offline. Nothing was booked.", { timeout: 1500 })
  await expect(page.getByRole('alert')).toContainText('Try again')
  await page.getByRole('button', { name: 'Back' }).click()
  // The times read before are still there
  await page.getByRole('button', { name: /^5:15 PM/ }).click()
  await backOnline(page)
  expect(api.bookings).toHaveLength(0)
  await page.getByRole('button', { name: /Continue with 5:15 PM/ }).click()
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page.getByText("You're booked!")).toBeVisible()
  expect(api.bookings.map((b) => b.startsAt)).toEqual([new Date(istInstant(todayIst(), '17:15')).toISOString()])
})

test('move offline, then Back: it stays where it was', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '11:30')))
  await page.goto('/bookings/b1/move')
  await page.getByRole('button', { name: /^6:30 PM/ }).click()
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Move to 6:30 PM' }).click()
  await expect(page.getByText(NOTHING)).toBeVisible({ timeout: 1500 })
  await page.getByRole('button', { name: 'Back' }).click()
  await backOnline(page)
  expect(changes(api)).toEqual([])
  expect(api.bookings[0].startsAt).toBe(new Date(istInstant(tomorrow(), '11:30')).toISOString())
})

test('rating, "Keep it with", earlier-time switch, You’s switches: each says so at once and sends nothing later', async ({ page, context, api }) => {
  await signedIn(context, api)
  const said = async () => expect(page.getByText(NOTHING).first()).toBeVisible({ timeout: 1500 })
  const done = api.completedVisit()
  await page.goto(`/bookings/${done.id}`)
  await page.getByRole('radio', { name: '4 stars' }).click()
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Send rating' }).click()
  await said()
  await expect(page.getByRole('radio', { name: '4 stars' })).toBeChecked()
  await backOnline(page)
  expect(changes(api)).toEqual([])

  const ravi = { id: 'x1', name: 'Ravi', photoUrl: null }
  api.bookings.push({ ...api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '11:30')), barber: { id: 'x2', name: 'Kiran', photoUrl: null }, requestedBarber: ravi, barberChanged: true })
  await page.goto('/bookings/b1')
  await expect(page.getByRole('switch')).toBeVisible()
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Keep it with Kiran' }).click()
  await said()
  await page.getByRole('switch').click()
  await expect(page.getByText(NOTHING)).toHaveCount(2)
  await backOnline(page)
  expect(changes(api)).toEqual([])
  expect(api.bookings.at(-1)!.barberChanged).toBe(true)

  await page.goto('/profile')
  const reminders = page.getByRole('switch', { name: /reminder/i })
  await expect(reminders).toBeChecked()
  await context.setOffline(true)
  await reminders.click()
  await said()
  // Put back: it wasn't saved
  await expect(reminders).toBeChecked()
  await backOnline(page)
  expect(changes(api)).toEqual([])
})

test('the answer of a cancel is lost: the booking is looked at, and it is said as it is', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '11:30')))
  await page.goto('/bookings/b1')
  api.loseAnswers = /cancel/
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  await page.getByRole('button', { name: 'Yes, cancel it' }).click()
  await expect(page.getByText('Cancelled.', { exact: true })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('the answer is lost and the booking can’t be read: we say we don’t know, and find out with the internet', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '11:30')))
  await page.goto('/bookings/b1/move')
  await page.getByRole('button', { name: /^6:30 PM/ }).click()
  api.loseAnswers = /reschedule/
  const unread = /\/api\/v1\/bookings\/b1$/
  await context.route(unread, (r) => r.abort())
  await page.getByRole('button', { name: 'Move to 6:30 PM' }).click()
  await expect(page.getByText(UNKNOWN)).toBeVisible()
  await context.unroute(unread)
  await backOnline(page)
  await expect(page.getByText(/^Moved to .*6:30\sPM/)).toBeVisible()

  await context.route(unread, (r) => r.abort())
  api.loseAnswers = /cancel/
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  await page.getByRole('button', { name: 'Yes, cancel it' }).click()
  await expect(page.getByText(UNKNOWN)).toBeVisible()
  await context.unroute(unread)
  await backOnline(page)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('Cancelled.', { exact: true })).toBeVisible()
})

test('the answer of a booking is lost: we say we don’t know; Try again finds the same one, another time never makes a second', async ({ page, context, api }) => {
  await signedIn(context, api)
  const toConfirm = async (time: string) => {
    await page.getByRole('button', { name: new RegExp(`^${time}`) }).click()
    await page.getByRole('button', { name: new RegExp(`Continue with ${time}`) }).click()
  }
  await page.goto('/salons/s1')
  await page.getByLabel(/Haircut/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await toConfirm('6:30 PM')
  api.loseAnswers = /POST .*\/bookings$/
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page.getByRole('alert')).toContainText("No answer came back, so we don't know if you're booked. Trying again can't book you twice.")
  expect(api.bookings).toHaveLength(1)
  api.loseAnswers = null
  // They go back and choose another time: the same attempt, so no second booking
  await page.getByRole('button', { name: 'Back' }).click()
  await toConfirm('5:15 PM')
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page.getByRole('alert')).toContainText('See my bookings')
  expect(api.bookings).toHaveLength(1)
})

test('the answer of a booking is lost, then Try again: booked once', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/salons/s1')
  await page.getByLabel(/Haircut/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('button', { name: /^6:30 PM/ }).click()
  await page.getByRole('button', { name: /Continue with 6:30 PM/ }).click()
  api.loseAnswers = /POST .*\/bookings$/
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page.getByRole('alert')).toContainText("we don't know if you're booked")
  api.loseAnswers = null
  await page.getByRole('alert').getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText("You're booked!")).toBeVisible()
  expect(api.bookings).toHaveLength(1)
})

test('Home offline: the booking, saved salons and "Book again" stay when the app is opened again', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '11:30')))
  await page.goto('/')
  const mine = page.getByRole('region', { name: 'Your booking' })
  await expect(mine).toBeVisible()
  await expect(page.locator('#salon-list a[data-salon]').first()).toBeVisible()
  await context.setOffline(true)
  await page.evaluate(() => { const real = Date.now; Date.now = () => real() + 3 * 60_000 })
  await page.evaluate(() => { window.dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange', { bubbles: true })) })
  await page.waitForTimeout(500)
  await expect(mine).toBeVisible()
  await expect(page.locator('#salon-list a[data-salon]').first()).toBeVisible()
})

test('opened offline, never read before: said at once; with the internet back everything comes by itself', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/bookings')
  await expect(page.getByText('No upcoming bookings')).toBeVisible()
  await context.setOffline(true)
  await page.getByRole('link', { name: 'Home' }).last().click()
  await expect(page.getByText("You're offline or the server can't be reached. Try again.")).toBeVisible({ timeout: 1500 })
  await context.setOffline(false)
  await expect(page.locator('#salon-list a[data-salon]').first()).toBeVisible()
})
