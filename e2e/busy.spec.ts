import { addDays, istInstant, todayIst } from './mockApi'
import { expect, signedIn, test } from './helpers'

/** How busy salons are: the label on each card and the colours of the day buttons (docs/scenarios.md B.1–B.23). */

test('each salon card says how busy it is and when the next free time is, without opening it', async ({ page, context, api }) => {
  const today = todayIst()
  const open = { openNow: true, closedToday: false, today: { weekday: 2, open: '09:00', close: '16:30' } }
  await page.clock.setFixedTime(new Date(istInstant(today, '16:48')))
  await signedIn(context, api)
  api.salons = [
    { ...api.salons[0], load: { date: today, level: 'MANY', nextFree: istInstant(today, '23:30'), nextFreeTime: '23:30' } },
    { ...api.salons[1], id: 's3', name: 'Busy Bees', ...open, distanceMetres: 1500, load: { date: today, level: 'FILLING', nextFree: istInstant(today, '23:45'), nextFreeTime: '23:45' } },
    { ...api.salons[1], id: 's4', name: 'Packed Place', ...open, distanceMetres: 1600, load: { date: today, level: 'FULL', nextFree: istInstant(addDays(today, 1), '10:00'), nextFreeTime: '10:00' } },
    { ...api.salons[1], id: 's5', name: 'Closed Today Salon', ...open, openNow: false, distanceMetres: 1700, load: { date: addDays(today, 1), level: 'MANY', nextFree: istInstant(addDays(today, 1), '10:00'), nextFreeTime: '10:00' } },
    { ...api.salons[1], id: 's6', name: 'Full All Week', ...open, distanceMetres: 1800, load: { date: today, level: 'FULL', nextFree: null, nextFreeTime: null } },
    { ...api.salons[1], id: 's7', name: 'No Barbers Yet', ...open, distanceMetres: 1900, load: null },
  ]
  await page.goto('/')
  const card = (name: string) => page.locator('#salon-list a[data-salon]').filter({ hasText: name })
  await expect(card('Shine Unisex Salon')).toContainText('Next free: 11:30 PM')
  await expect(card('Busy Bees')).toContainText('Filling fast · Next free: 11:45 PM')
  await expect(card('Packed Place')).toContainText('Full today · Next free: Tomorrow 10:00 AM')
  await expect(card('Closed Today Salon')).toContainText('Closed now · Next free: Tomorrow 10:00 AM')
  await expect(card('Full All Week')).toContainText('Full today · No free time this week')
  await expect(card('No Barbers Yet')).not.toContainText(/free|Full|Filling/)
  // Never "no bookings": an empty salon only says when it is free next
  await expect(page.getByText(/no bookings|few bookings/i)).toHaveCount(0)
})

test('a long salon name takes two lines on its card (not cut to one); its page shows it in full', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.setViewportSize({ width: 360, height: 740 })
  const long = 'Sri Venkateswara Unisex Beauty Parlour and Family Hair Studio'
  api.salons = [{ ...api.salons[0], name: long }]
  await page.goto('/')
  const name = page.getByRole('link', { name: new RegExp(long) }).getByText(long)
  await expect(name).toBeVisible()
  await expect(name).not.toHaveClass(/truncate/)
  await expect(name).toHaveClass(/line-clamp-2/)
})

test('the day buttons show how free each day is for the chosen services, with what the colours mean', async ({ page, context, api }) => {
  await signedIn(context, api)
  const today = todayIst()
  api.dayLevels = { [today]: 'FULL', [addDays(today, 1)]: 'FILLING', [addDays(today, 3)]: null }
  await page.goto('/salons/s1')
  await page.getByLabel(/Haircut/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  const days = page.getByRole('group', { name: /day/i })
  await expect(days.getByRole('button').nth(0)).toHaveAccessibleName(/Today, Full/)
  await expect(days.getByRole('button').nth(1)).toHaveAccessibleName(/Tomorrow, Filling fast/)
  await expect(days.getByRole('button').nth(2)).toHaveAccessibleName(/, Many free times/)
  await expect(days.getByRole('button').nth(3)).toHaveAccessibleName(/, Can't be booked/)
  await expect(page.getByText(/Colours show how free each day is/)).toBeVisible()
  // Picking another day keeps the colours while its times load (the same answer carries every day): its answer is
  // held back here, and the colours are still there meanwhile
  let release: () => void = () => {}
  const held = new Promise<void>((r) => (release = r))
  await page.route('**/availability?*', async (route) => {
    await held
    await route.fallback()
  })
  await days.getByRole('button').nth(2).click()
  await expect(days.getByRole('button').nth(0)).toHaveAccessibleName(/Today, Full/)
  await expect(page.getByText(/Colours show how free each day is/)).toBeVisible()
  release()
})

test('a day whose free times fail to load shows no colours from another day', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/salons/s1')
  await page.getByLabel(/Haircut/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  const days = page.getByRole('group', { name: /day/i })
  await expect(days.getByRole('button').nth(0)).toHaveAccessibleName(/, Many free times/)
  api.failSlotsOnce = true
  await days.getByRole('button').nth(1).click()
  await expect(page.getByText(/Colours show how free each day is/)).toHaveCount(0)
})

test('moving a booking colours the days too, from the times counted for the move', async ({ page, context, api }) => {
  await signedIn(context, api)
  const today = todayIst()
  api.bookings.push(api.makeBooking('b9', ['v1'], istInstant(addDays(today, 2), '12:00')))
  api.dayLevels = { [addDays(today, 2)]: 'FILLING' }
  await page.goto('/bookings/b9/move')
  const days = page.getByRole('group', { name: /day/i })
  await expect(days.getByRole('button').nth(2)).toHaveAccessibleName(/, Filling fast/)
  const call = api.calls.find((c) => c.path.includes('/availability') && c.path.includes('moving=b9'))
  expect(call).toBeTruthy()
})

test("the salon's name: one line in the header, and in full on the page under it", async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/salons/s1')
  await expect(page.getByRole('heading', { name: 'Shine Unisex Salon' })).toHaveCount(2)
  api.salonName = 'Sri Venkateswara Unisex Beauty Parlour and Family Hair Studio'
  await page.reload()
  const full = page.getByRole('heading', { level: 2, name: api.salonName })
  await expect(full).toBeVisible()
  expect(await full.evaluate((e) => e.scrollWidth <= e.clientWidth && getComputedStyle(e).whiteSpace !== 'nowrap')).toBe(true)
})

// ---------- seeing everything: nothing on screen is lost to a failed refresh, and no dead ends ----------

test('a booking whose refresh fails (weak signal at the salon) keeps its start code and buttons, with a note', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(addDays(todayIst(), 1), '10:00')))
  await page.clock.install()
  await page.goto('/bookings/b1')
  await expect(page.getByRole('button', { name: /Move/ }).first()).toBeVisible()
  api.failReads.push({ path: /\/bookings\/b1$/, times: -1 })
  const code = await page.getByText(/^\d{4}$/).first().textContent()
  await page.clock.runFor(31_000)
  // SERVICE_BUSY with Retry-After 5: the client waits 5 s and tries once more, and the read is retried twice (5 s each)
  await busyWaits(page)
  await expect(page.getByText("Couldn't refresh this booking.", { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: /Move/ }).first()).toBeVisible()
  await expect(page.getByText(code!, { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: /Cancel/ }).first()).toBeVisible()
  await expect(page.getByText(/Try again/)).toHaveCount(0)
})

test('a booking that is not there any more leads back to My bookings, not to a Try again that cannot help', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/bookings/nope')
  await expect(page.getByRole('link', { name: 'Back to My bookings' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0)
  await page.goto('/bookings/nope/move')
  await page.getByRole('link', { name: 'Back to My bookings' }).click()
  await expect(page).toHaveURL(/\/bookings$/)
})

test('messages stay on screen when "Show older" fails, with a note', async ({ page, context, api }) => {
  await signedIn(context, api)
  for (let i = 0; i < 31; i++) api.inbox.push({ id: `n${i}`, type: 'BOOKING_REMINDER', title: `Reminder ${i}`, body: 'Soon', url: null, sentAt: new Date(Date.now() - i * 60_000).toISOString(), read: true })
  await page.clock.install()
  await page.goto('/notifications')
  await expect(page.getByText('Reminder 0', { exact: true })).toBeVisible()
  api.failReads.push({ path: /\/me\/notifications\?.*cursor=/, times: -1 })
  await page.getByRole('button', { name: 'Show older' }).click()
  // SERVICE_BUSY with Retry-After 5: the client waits and tries once more, the read is retried, then the page says so
  await busyWaits(page)
  await expect(page.getByText("Couldn't load older messages", { exact: false })).toBeVisible()
  await expect(page.getByText('Reminder 0', { exact: true })).toBeVisible()
  await expect(page.getByText('Reminder 29', { exact: true })).toBeVisible()
})

test('the upcoming list stays on screen when its refresh fails, with a note', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(addDays(todayIst(), 1), '10:00')))
  await page.clock.install()
  await page.goto('/bookings')
  await expect(page.getByText('Shine Unisex Salon').first()).toBeVisible()
  api.failReads.push({ path: /\/me\/bookings\?when=upcoming/, times: -1 })
  // Back into view after a while: the list is read again, and fails
  await page.clock.runFor(61_000)
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    window.dispatchEvent(new Event('visibilitychange'))
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    window.dispatchEvent(new Event('visibilitychange'))
  })
  await busyWaits(page)   // its two retries, each after the client's own wait for SERVICE_BUSY (Retry-After 5)
  await expect(page.getByText("Couldn't refresh the list.", { exact: false })).toBeVisible()
  await expect(page.getByText('Shine Unisex Salon').first()).toBeVisible()
})

test('no past bookings offers Find a salon', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/bookings')
  await page.getByRole('button', { name: 'Past' }).click()
  await expect(page.getByText('No past bookings')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Find a salon' })).toBeVisible()
})

test('no barber doing all the chosen services offers Change services, back on the salon page', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.noBarberForAll = true
  await page.goto('/salons/s1')
  await page.getByLabel(/Haircut/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('link', { name: 'Change services' }).click()
  await expect(page).toHaveURL(/\/salons\/s1$/)
})

test('a booking cancelled meanwhile (404 on a refresh) says so and leads back, not an old code as if valid', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(addDays(todayIst(), 1), '10:00')))
  await page.clock.install()
  await page.goto('/bookings/b1')
  await expect(page.getByRole('button', { name: /Move/ }).first()).toBeVisible()
  api.bookings = []
  await page.clock.runFor(31_000)
  await expect(page.getByText("This booking isn't there any more.")).toBeVisible()
  await expect(page.getByRole('link', { name: 'Back to My bookings' })).toBeVisible()
  // Its old start code and Move / Cancel aren't offered as if they still worked
  await expect(page.getByRole('button', { name: /Move/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Cancel/ })).toHaveCount(0)
  await expect(page.getByText(/^\d{4}$/)).toHaveCount(0)
})

test('Mark all read marks every message up to the newest shown, not one that came after', async ({ page, context, api }) => {
  await signedIn(context, api)
  const shown = new Date(Date.now() - 60_000).toISOString()
  api.inbox = [{ id: 'n1', type: 'BOOKING_REMINDER', title: 'Reminder', body: 'Soon', url: null, sentAt: shown, read: false }]
  await page.goto('/notifications')
  await expect(page.getByText('Reminder', { exact: true })).toBeVisible()
  api.inbox.unshift({ id: 'late', type: 'BOOKING_CONFIRMED', title: 'Booked', body: 'x', url: null, sentAt: new Date().toISOString(), read: false })
  await page.getByRole('button', { name: 'Mark all read' }).click()
  await expect.poll(() => api.calls.find((c) => c.path.includes('/me/notifications/read'))?.body).toEqual({ upTo: shown })
  await expect.poll(() => api.inbox.filter((i) => !i.read).map((i) => i.id)).toEqual(['late'])
})

test('a salon with no services offers Find another salon', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.noServices = true
  await page.goto('/salons/s1')
  await page.getByRole('link', { name: 'Find another salon' }).click()
  await expect(page).toHaveURL(/\/$/)
})

test('a long current-location address takes one line, so the first salon stays on screen', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.setViewportSize({ width: 360, height: 640 })
  const line = 'Flat 402, Sri Sai Residency, Road No 12, Opposite Ratnadeep Supermarket'
  const long = `${line}, Kondapur`
  api.reverseAnswer = { ...api.reverseAnswer, addressLine: line }
  await page.goto('/')
  const place = page.getByRole('link', { name: `${long}. Change where to find salons` })
  await expect(place).toBeVisible()
  expect((await place.boundingBox())!.height).toBeLessThanOrEqual(56)
  await expect(page.locator('#salon-list a[data-salon]').first()).toBeInViewport()
})

test('a full today opens Pick a time on the first day with free times, says so, and Today can still be picked', async ({ page, context, api }) => {
  await signedIn(context, api)
  const today = todayIst()
  api.noTimesOn = new Set([today, addDays(today, 1)])
  api.dayLevels = { [today]: 'FULL', [addDays(today, 1)]: 'FULL', [addDays(today, 2)]: 'MANY' }
  await page.goto('/salons/s1')
  await page.getByLabel(/Haircut/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  const days = page.getByRole('group', { name: /day/i })
  await expect(days.getByRole('button').nth(2)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText(/Today is full: showing .*, the first day with free times\./)).toBeVisible()
  await expect(page.getByRole('button', { name: /10:00/ }).first()).toBeVisible()
  // Today picked by hand stays on today (no jumping back), and "Try" skips tomorrow, which is full too
  await days.getByRole('button').nth(0).click()
  await expect(days.getByRole('button').nth(0)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText(/the first day with free times/)).toHaveCount(0)
  const day2 = days.getByRole('button').nth(2)
  const label = ((await day2.getAttribute('aria-label')) ?? '').split(',')[0]
  await page.getByRole('button', { name: `Try ${label}` }).click()
  await expect(day2).toHaveAttribute('aria-pressed', 'true')
})

test('moving a booking whose services no barber does together leads back to the booking, not to changing services', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b9', ['v1', 'v2'], istInstant(addDays(todayIst(), 2), '12:00')))
  api.noBarberForAll = true
  await page.goto('/bookings/b9/move')
  await expect(page.getByText(/Keep your booking as it is, or cancel it/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Change services' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Back to your booking' }).click()
  await expect(page).toHaveURL(/\/bookings\/b9$/)
})

test('past the coloured days (14 ahead), "Try" still offers a later day', async ({ page, context, api }) => {
  await signedIn(context, api)
  const today = todayIst()
  api.maxDaysAhead = 30
  const full = Array.from({ length: 15 }, (_, i) => addDays(today, i))
  api.noTimesOn = new Set(full)
  api.dayLevels = Object.fromEntries(full.map((d) => [d, 'FULL' as const]))
  // The backend colours only 14 days ahead: later days come without a colour, and are still offered
  await page.goto('/salons/s1')
  await page.getByLabel(/Haircut/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await expect(page.getByRole('button', { name: /^Try / })).toBeVisible()
})

test('back to a salon whose free times were read before, a full today still opens on the first free day', async ({ page, context, api }) => {
  await signedIn(context, api)
  const today = todayIst()
  api.noTimesOn = new Set([today])
  api.dayLevels = { [today]: 'FULL', [addDays(today, 1)]: 'MANY' }
  await page.goto('/salons/s1')
  await page.getByLabel(/Haircut/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  const days = page.getByRole('group', { name: /day/i })
  await expect(days.getByRole('button').nth(1)).toHaveAttribute('aria-pressed', 'true')
  // A "Book again" link (a fresh draft with no day) while today's answer is still cached: in-app, so the cache stays
  await page.evaluate(() => {
    window.history.pushState({}, '', '/salons/s1?services=v1')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(page).toHaveURL(/\/salons\/s1$/)
  await page.getByRole('button', { name: 'Pick a time' }).click()
  // The first free day stays (the fresh draft's "today" doesn't come back over it), and the note names it
  await expect(days.getByRole('button').nth(1)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText(/Today is full: showing Tomorrow/)).toBeVisible()
})

/**
 * A backend answering 503 SERVICE_BUSY with Retry-After 5 (GlobalExceptionHandler): each read waits 5 s and tries once
 * more (client.ts), and TanStack Query retries it twice, 5 s apart. The fake clock moves in steps with a real pause
 * between, so each answer (real time) is in before the next wait starts.
 */
async function busyWaits(page: import('@playwright/test').Page) {
  for (let i = 0; i < 10; i++) {
    await page.clock.runFor(5_000)
    await page.waitForTimeout(60)
  }
}
