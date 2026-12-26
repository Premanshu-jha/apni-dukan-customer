import type { Page } from '@playwright/test'
import { expect, minutesAfter, signedIn, test } from './helpers'
import type { MockApi } from './mockApi'

/** The booking as a ticket, on its page and on Home, with the way to the salon (C7 of design/city-and-profile). */

const inMinutes = (n: number) => new Date(Date.now() + n * 60_000).toISOString()
const plus = (iso: string, minutes: number) => new Date(Date.parse(iso) + minutes * 60_000).toISOString()
const ravi = { id: 'b1', name: 'Ravi', photoUrl: null }
/** A haircut at s1 with Ravi, starting then. */
const at = (api: MockApi, startsAt: string, over: Record<string, unknown> = {}): Record<string, any> =>
  Object.assign(api.makeBooking('b1', ['v1'], startsAt), { heldUntil: plus(startsAt, 10), requestedBarber: ravi, barber: ravi, ...over })
const nothingRunsOff = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
test.use({ viewport: { width: 360, height: 720 }, permissions: ['geolocation', 'clipboard-read', 'clipboard-write'] })

test('another day: the ticket with the time, the salon, who and the code; the address, large on a tap; both to copy; nothing calls', async ({ page, context, api }) => {
  const b = at(api, inMinutes(3 * 24 * 60))
  api.bookings = [b]
  api.salonPhone = '9848012345'
  await signedIn(context, api)
  await page.goto(`/bookings/${b.id}`)
  await expect(page.getByText('With Ravi')).toBeVisible()
  await expect(page.getByRole('img', { name: `Start code ${String(b.startCode).split('').join(' ')}` })).toHaveText(String(b.startCode))
  await expect(page.getByText(/^Arrive by/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Get directions' })).toHaveAttribute('href', `/bookings/${b.id}/way`)
  // Nothing on the screen leads to Google Maps
  await expect(page.locator('a[href*="google"]')).toHaveCount(0)
  await expect(page.getByText('+91 98480 12345')).toBeVisible()
  await expect(page.locator('a[href^="tel:"], a[href*="wa.me"], a[href^="mailto:"]')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Share location|Copy location/ })).toHaveCount(0)
  // Not the day itself: nobody is late yet
  await expect(page.getByRole('link', { name: 'Running late? Move it to a later time' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Copy number' }).click()
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('+919848012345')
  await page.getByRole('button', { name: /Show the address in large letters/ }).click()
  const sheet = page.getByRole('dialog')
  await expect(sheet.getByRole('heading', { name: String(b.salonName) })).toBeFocused()
  await expect(sheet.getByText(String(b.salonAddress))).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: /Show the address in large letters/ })).toBeFocused()
})

test('no number shown by the salon: only the address to copy, across the row', async ({ page, context, api }) => {
  const b = at(api, inMinutes(3 * 24 * 60))
  api.bookings = [b]
  await signedIn(context, api)
  await page.goto(`/bookings/${b.id}`)
  await expect(page.getByRole('button', { name: 'Copy address' })).toBeVisible()
  await expect(page.getByText("Salon's number")).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Copy number' })).toHaveCount(0)
})

test('on the day "Running late?"; in the last half hour one row with the code; the kept time over: no code, book another time', async ({ page, context, api }) => {
  const b = at(api, inMinutes(120))
  api.bookings = [b]
  await signedIn(context, api)
  await page.goto(`/bookings/${b.id}`)
  await expect(page.getByRole('link', { name: 'Running late? Move it to a later time' })).toBeVisible()
  await expect(page.getByText(`Arrive by ${minutesAfter(b.startsAt, 10)} or the booking may be marked missed.`)).toBeVisible()
  Object.assign(b, at(api, inMinutes(20)), { canMove: false })
  await page.reload()
  await expect(page.getByText('Your code')).toBeVisible()
  await expect(page.getByText('Show this code at the salon when you arrive')).toHaveCount(0)
  Object.assign(b, at(api, inMinutes(-15)), { canMove: false })
  await page.reload()
  await expect(page.getByText(`The salon kept this until ${minutesAfter(b.startsAt, 10)}.`)).toBeVisible()
  await expect(page.getByRole('img', { name: /Start code/ })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Book another time' })).toBeVisible()
})

test('missed, done and cancelled say so on the ticket, without a code or the way there', async ({ page, context, api }) => {
  const b = at(api, inMinutes(-3 * 24 * 60), { startCode: null, canMove: false, canChange: false })
  api.bookings = [b]
  await signedIn(context, api)
  for (const [status, word] of [['NO_SHOW', 'Missed'], ['CANCELLED_BY_CUSTOMER', 'Cancelled'], ['COMPLETED', 'Completed']] as const) {
    b.status = status
    await page.goto(`/bookings/${b.id}`)
    await expect(page.locator('main section').first()).toContainText(new RegExp(`${word}|Done|You cancelled`))
    await expect(page.getByRole('link', { name: 'Get directions' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Book another time' })).toHaveCount(status === 'COMPLETED' ? 0 : 1)
  }
})

test('offline the booking stays, with its code, address and number, and when it was read', async ({ page, context, api }) => {
  const b = at(api, inMinutes(120))
  api.bookings = [b]
  api.salonPhone = '9848012345'
  await signedIn(context, api)
  await page.goto(`/bookings/${b.id}`)
  await expect(page.getByText('+91 98480 12345')).toBeVisible()
  await context.setOffline(true)
  await expect(page.getByText(/^You're offline\. This is from .* and may be out of date\.$/)).toBeVisible()
  await expect(page.getByRole('img', { name: /Start code/ })).toBeVisible()
  await expect(page.getByText('+91 98480 12345')).toBeVisible()
})

test('Home on the day: the small ticket opens the booking, the way there is the orange button, booking again stands under the search', async ({ page, context, api }) => {
  const b = at(api, inMinutes(120))
  api.bookings = [b]
  await signedIn(context, api)
  await page.goto('/')
  const ticket = page.locator(`a[href="/bookings/${b.id}"]`).first()
  await expect(ticket).toContainText('Today')
  await expect(ticket).toContainText(String(b.startCode))
  await expect(page.getByRole('link', { name: 'Get directions' })).toHaveCSS('background-color', 'rgb(245, 138, 7)')
  await expect(page.getByRole('button', { name: 'Copy address' })).toBeVisible()
  const again = page.getByRole('link', { name: 'Book now' })
  expect((await again.boundingBox())!.y).toBeGreaterThan((await page.locator('#salon-search').boundingBox())!.y)
  await ticket.click()
  await expect(page).toHaveURL(new RegExp(`/bookings/${b.id}$`))
})

test('Home, another day: the way there is quiet and nothing is to copy yet', async ({ page, context, api }) => {
  api.bookings = [at(api, inMinutes(3 * 24 * 60))]
  await signedIn(context, api)
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Get directions' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Get directions' })).not.toHaveCSS('background-color', 'rgb(245, 138, 7)')
  await expect(page.getByRole('button', { name: 'Copy address' })).toHaveCount(0)
})

for (const lang of ['te', 'hi']) {
  test(`long names and large text in ${lang} at 360: the ticket keeps the code whole and nothing runs off`, async ({ page, context, api }) => {
    const b = at(api, inMinutes(120), { salonName: 'Sri Venkateswara Unisex Hair and Beauty Salon, Yapral Main Road Branch', salonAddress: 'Shop 12-13-1098/A, Ground Floor, Sri Lakshmi Narasimha Complex, GK Colony Main Road, Yapral, Secunderabad 500087' })
    api.bookings = [b]
    await signedIn(context, api)
    api.user!.language = lang
    await context.addInitScript((l) => { localStorage.setItem('language', l); localStorage.setItem('language:u1', l) }, lang)
    for (const path of [`/bookings/${b.id}?new=1`, '/']) {
      await page.goto(path)
      await expect(page.getByText(String(b.startCode)).first()).toBeVisible()
      await page.addStyleTag({ content: 'html{font-size:130%}' })
      await nothingRunsOff(page)
    }
  })
}
