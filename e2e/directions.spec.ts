import { addDays, istInstant, todayIst } from './mockApi'
import { expect, signedIn, test } from './helpers'

const DIRECTIONS = 'https://www.google.com/maps/dir/?api=1&destination=28.62,77.36'

test('a booking: Get directions opens Google Maps to the salon, Copy location copies it, the address is in words', async ({ page, context, api }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(addDays(todayIst(), 1), '10:00')))
  await page.goto('/bookings/b1')
  await expect(page.getByRole('link', { name: 'Get directions' })).toHaveAttribute('href', DIRECTIONS)
  await expect(page.getByText('Shop 12, Kondapur Main Road', { exact: false }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Copy location' }).click()
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied).toContain(DIRECTIONS)
  expect(copied).toContain('Shine Unisex Salon')
})

test('Share location: on a phone without the share sheet it opens WhatsApp with the salon and its map link', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(addDays(todayIst(), 1), '10:00')))
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
    const w = window as unknown as { opened: string[] }
    w.opened = []
    window.open = (u?: string | URL) => {
      w.opened.push(String(u))
      return null
    }
  })
  await page.goto('/bookings/b1')
  await page.getByRole('button', { name: 'Share location' }).click()
  const url = await page.evaluate(() => (window as unknown as { opened: string[] }).opened[0] ?? '')
  expect(url).toContain('https://wa.me/?text=')
  expect(decodeURIComponent(url)).toContain(DIRECTIONS)
})

test('the salon page has the same directions before booking', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/salons/s1')
  await expect(page.getByRole('link', { name: 'Get directions' })).toHaveAttribute('href', DIRECTIONS)
  await expect(page.getByRole('button', { name: 'Share location' })).toBeVisible()
})

test('just booked: what happens next, in three lines (the reminder only when there is an hour to remind in)', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(addDays(todayIst(), 1), '10:00')))
  await page.goto('/bookings/b1?new=1')
  const next = page.getByText('What happens next').locator('..')
  await expect(next).toContainText('We remind you 1 hour before.')
  await expect(next).toContainText('Come 5 minutes early and show your code at the salon.')
  await expect(next).toContainText("Can't make it? Move or cancel it here, before the time.")
  // Without ?new=1 (opened later) it isn't shown
  await page.goto('/bookings/b1')
  await expect(page.getByRole('link', { name: 'Get directions' })).toBeVisible()
  await expect(page.getByText('What happens next')).toHaveCount(0)
})

test('Home: the next booking with its code big and Get directions; nothing ahead: Book again at other salons too', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(addDays(todayIst(), 1), '10:00')))
  await page.goto('/')
  const section = page.getByRole('region', { name: 'Your booking' })
  await expect(section.getByRole('link', { name: 'Get directions' })).toHaveAttribute('href', DIRECTIONS)

  // Past visits only, at two salons: the latest one's card and the other as a chip
  api.bookings.length = 0
  const old = api.completedVisit('b8')
  const other = api.completedVisit('b7')
  Object.assign(other, { salonId: 's2', salonName: 'Royal Cuts', startsAt: new Date(Date.parse(old.startsAt as string) - 86400_000).toISOString() })
  await page.reload()
  await expect(page.getByText('Want to book again?')).toBeVisible()
  const chip = page.getByRole('region', { name: 'Want to book again?' }).getByRole('link', { name: 'Royal Cuts' })
  await expect(chip).toHaveAttribute('href', '/salons/s2?services=v1')
  await expect(page.getByText('Book the same again at:')).toBeVisible()
  // A salon that left the app isn't offered
  api.s2Gone = true
  await page.reload()
  await expect(page.getByText('Want to book again?')).toBeVisible()
  await expect(chip).toHaveCount(0)
})
