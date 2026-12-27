import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { BrowserContext, Page } from '@playwright/test'
import { API, SERVICES, addDays, istInstant, todayIst, type MockBarber } from './mockApi'
import { expect, signedIn, test } from './helpers'

/** Ananya's review of 26 December 2026, S1 to S10 and her notes: each as somebody meets it. */
const RAVI: MockBarber = { id: 'r1', name: 'Ravi', photoUrl: null }
const LAKSHMI: MockBarber = { id: 'r2', name: 'Lakshmi', photoUrl: null, does: ['v1', 'v3'], woman: true }
const FATIMA: MockBarber = { id: 'r3', name: 'Fatima', photoUrl: null, does: ['v1', 'v3'], woman: true }
const words = (lang: string, area: string) => JSON.parse(readFileSync(join(process.cwd(), 'src/i18n', lang, `${area}.json`), 'utf8')) as Record<string, string>
const LANGS = ['en', 'hi', 'te', 'ta', 'kn', 'mr']
const cards = (page: Page) => page.locator('#salon-list a[data-salon]')
const who = (page: Page) => page.getByRole('group', { name: 'Who would you like?' })
const cameBack = (page: Page) => page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); window.dispatchEvent(new Event('focus')) })
const tomorrow = () => addDays(todayIst(), 1)
async function large(context: BrowserContext, lang = 'en') {
  await context.addInitScript((l) => {
    localStorage.setItem('language', l)
    document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '130%' })
  }, lang)
}

test('S1: a salon’s page left open says "Closed now" after closing time, without a reload', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.clock.install({ time: new Date(istInstant(todayIst(), '12:00')) })
  await page.goto('/salons/s1')
  await expect(page.getByText(/^Open · till /)).toBeVisible()
  await page.clock.setSystemTime(new Date(istInstant(todayIst(), '22:30')))
  await cameBack(page)
  await expect(page.getByText(/^Open · till /)).toHaveCount(0)
  await expect(page.getByText('Closed now')).toBeVisible()
})

test('S2: Saved salons left open say from when they are, with Refresh; without internet too', async ({ page, context, api }) => {
  await signedIn(context, api)
  const s = api.saving.cardOf('s1')
  api.saving.saved.push({ id: 's1', name: s.name, savedAt: new Date().toISOString(), state: 'BOOKABLE', pausedUntil: null, salon: s.salon })
  await page.clock.install({ time: new Date(istInstant(todayIst(), '11:00')) })
  await page.goto('/saved')
  await expect(page.locator('a[data-salon="s1"]')).toBeVisible()
  await expect(page.getByText(/This list is from/)).toHaveCount(0)
  await page.clock.setSystemTime(new Date(istInstant(todayIst(), '21:00')))
  await cameBack(page)
  await expect(page.getByText(/^This list is from 11:0\d\sAM\.$/)).toBeVisible()
  const reads = () => api.calls.filter((c) => c.path.startsWith('/api/v1/me/saved-salons')).length
  const before = reads()
  await page.getByRole('button', { name: 'Refresh' }).click()
  await expect(page.getByText(/This list is from/)).toHaveCount(0)
  expect(reads()).toBe(before + 1)
  await context.setOffline(true)
  await expect(page.getByText(/^You're offline\. This is from 9:0\d\sPM and may be out of date\.$/)).toBeVisible()
  await expect(page.locator('a[data-salon="s1"]')).toBeVisible()
})

test('S3: "You’re booked!" goes when the last half hour starts, and a reload doesn’t say it again', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(todayIst(), '12:20'), new Date(istInstant(todayIst(), '11:00')).toISOString()))
  await page.clock.install({ time: new Date(istInstant(todayIst(), '11:00')) })
  await page.goto('/bookings/b1?new=1')
  await expect(page.getByText("You're booked!")).toBeVisible()
  await expect(page).toHaveURL(/\/bookings\/b1$/)
  await page.clock.setSystemTime(new Date(istInstant(todayIst(), '11:52')))
  await cameBack(page)
  await expect(page.getByText("You're booked!")).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('4821')).toBeVisible()
  await expect(page.getByText("You're booked!")).toHaveCount(0)
})

for (const known of [true, false]) {
  test(`S4: a woman was chosen: moving, women come first and "Anyone" says who that may be${known ? '' : ' (an older server)'}`, async ({ page, context, api }) => {
    await signedIn(context, api)
    api.womenKnown = known
    const day = tomorrow()
    api.barbers = [{ ...RAVI }, { ...LAKSHMI, fullOn: [day] }, { ...FATIMA }]
    const her = { id: 'r2', name: 'Lakshmi', photoUrl: null }
    api.bookings.push({ ...api.makeBooking('b1', ['v1'], istInstant(day, '11:30')), barber: her, requestedBarber: her, ...(known ? { choseWoman: true } : {}) })
    await page.goto('/bookings/b1/move')
    await expect(who(page).getByRole('button')).toHaveText([/Lakshmi/, /Fatima/, /^AnyoneMay be a man or a woman/, /Ravi/])
    await expect(page.getByRole('button', { name: /'s times/ })).toHaveText([/^See Fatima's times on /, /^See Lakshmi's times on /, "Show anyone's timesMay be a man or a woman"])
    // Nothing to choose on this day: nothing asks for a time (N4)
    await expect(page.getByText('Choose a time.')).toHaveCount(0)
    await page.getByRole('button', { name: /^Show anyone's times/ }).click()
    await page.getByRole('button', { name: /^6:30 PM/ }).click()
    await page.getByRole('button', { name: 'Move to 6:30 PM' }).click()
    await expect(page.getByText(/^Moved to /)).toBeVisible()
    const sent = api.calls.find((c) => c.path.endsWith('/reschedule'))!.body
    // Her own tap on "Anyone" is said to a server that knows it; an older one refuses a field it doesn't know
    expect(sent).toEqual({ startAt: istInstant(day, '18:30'), expectedPricePaise: expect.any(Number), ...(known ? { anyone: true } : {}) })
  })
}

for (const others of [true, false]) {
  test(`a new person on the same profile (one id, two names): said as somebody else, and never chosen in her name${others ? '' : '; no other woman'}`, async ({ page, context, api }) => {
    await signedIn(context, api)
    api.barbers = [{ ...RAVI }, { ...LAKSHMI }, ...(others ? [{ ...FATIMA }] : [])]
    const her = { id: 'r2', name: 'Lakshmi', photoUrl: null }
    api.bookings.push({ ...api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '11:30')), barber: her, requestedBarber: her, choseWoman: true })
    api.newPerson('r2', 'Raju')
    const said = 'Raju will serve you now, at the same time. The salon changed it.'
    await page.goto('/')
    await expect(page.getByRole('link', { name: said })).toBeVisible()
    await page.goto('/bookings')
    await expect(page.getByText(said)).toBeVisible()
    await page.goto('/bookings/b1')
    const change = page.getByRole('region', { name: said })
    await expect(change.getByText('You chose Lakshmi.')).toBeVisible()
    await expect(change.getByRole('button', { name: 'Keep it with Raju' })).toBeVisible()
    // Her id is his now: "Another time with Lakshmi" can't be kept
    await expect(page.getByRole('button', { name: 'Another time with Lakshmi' })).toHaveCount(0)
    await change.getByRole('button', { name: 'Move to another time' }).click()
    if (others) {
      await expect(who(page).getByRole('button', { name: /Fatima/ })).toHaveAttribute('aria-pressed', 'true')
      await expect(page.getByText("Lakshmi can't be booked here any more. Raju is there now. The salon hasn't told us that Raju is a woman. We chose Fatima for you. You can choose somebody else.")).toBeVisible()
    } else {
      await expect(page.getByText("The salon hasn't told us of a woman who does", { exact: false })).toBeVisible()
      await expect(who(page).locator('[aria-pressed="true"]')).toHaveCount(0)
      await expect(page.getByRole('button', { name: /^6:30 PM/ })).toHaveCount(0)
      await who(page).getByRole('button', { name: /^Anyone/ }).click()
      await expect(who(page).getByRole('button', { name: /^Anyone/ })).toHaveAttribute('aria-pressed', 'true')
    }
    await page.getByRole('button', { name: /^6:30 PM/ }).click()
    await page.getByRole('button', { name: 'Move to 6:30 PM' }).click()
    await expect(page.getByText(/^Moved to /)).toBeVisible()
    const sent = api.calls.find((c) => c.path.endsWith('/reschedule'))!.body
    expect(sent).toMatchObject(others ? { staffId: 'r3' } : { anyone: true })
  })
}

test('S4: she can’t be booked any more: another woman is chosen, never a man in silence, and "anyone" isn’t asked for', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.barbers = [{ ...RAVI }, { ...LAKSHMI, off: true }, { ...FATIMA }]
  const her = { id: 'r2', name: 'Lakshmi', photoUrl: null }
  api.bookings.push({ ...api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '11:30')), barber: her, requestedBarber: her, choseWoman: true })
  await page.goto('/bookings/b1/move')
  await expect(who(page).getByRole('button', { name: /^Fatima/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText("Lakshmi can't do this here now. Fatima can.")).toBeVisible()
  expect(api.calls.some((c) => c.path.includes('anyone='))).toBe(false)
  // No woman left: nobody is chosen for her, and no times until she says who
  api.barbers = [{ ...RAVI }, { ...LAKSHMI, off: true }, { id: 'r5', name: 'Imran', photoUrl: null }]
  await page.reload()
  await expect(page.getByText("Choose who you'd like to see free times.")).toBeVisible()
  await expect(who(page).locator('[aria-pressed="true"]')).toHaveCount(0)
})

test('S4: moving, she can’t be booked any more and who works there can’t be read: said, no times until she says "Anyone" or it is read', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.barbers = [{ ...RAVI }, { ...LAKSHMI, off: true }, { ...FATIMA }]
  api.barberListsLeft = 0
  const her = { id: 'r2', name: 'Lakshmi', photoUrl: null }
  api.bookings.push({ ...api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '11:30')), barber: her, requestedBarber: her, choseWoman: true })
  await page.goto('/bookings/b1/move')
  await expect(page.getByText("We couldn't read who works here.")).toBeVisible()
  await expect(page.getByText("Choose who you'd like to see free times.")).toBeVisible()
  await expect(who(page).getByRole('button')).toHaveText([/^AnyoneMay be a man or a woman/])
  await expect(who(page).locator('[aria-pressed="true"]')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^6:30 PM/ })).toHaveCount(0)
  api.barberListsLeft = 5
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(who(page).getByRole('button', { name: /^Fatima/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: /^6:30 PM/ })).toBeVisible()
})

test('S4: moving while the list can’t be read: she stays chosen, and "Anyone" beside her says who it may be', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.barbers = [{ ...RAVI }, { ...LAKSHMI }]
  api.barberListsLeft = 0
  const her = { id: 'r2', name: 'Lakshmi', photoUrl: null }
  api.bookings.push({ ...api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '11:30')), barber: her, requestedBarber: her, choseWoman: true })
  await page.goto('/bookings/b1/move')
  await expect(who(page).getByRole('button')).toHaveText([/^AnyoneMay be a man or a woman/, /Lakshmi/])
  await expect(who(page).getByRole('button', { name: /^Lakshmi/ })).toHaveAttribute('aria-pressed', 'true')
})

test('S4: the salon says she agreed to a man: said to her, with keep, move, cancel and the chat', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.barbers = [{ ...RAVI }, { ...LAKSHMI }]
  api.bookings.push({
    ...api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '11:30')), barber: { id: 'r1', name: 'Ravi', photoUrl: null }, requestedBarber: { id: 'r2', name: 'Lakshmi', photoUrl: null },
    barberChanged: true, choseWoman: true, salonSaysYes: true,
  })
  await page.goto('/bookings/b1')
  const box = page.getByRole('region', { name: /says you agreed/ })
  await expect(box).toContainText('Shine Unisex Salon says you agreed that Ravi will serve you. Not right? Cancel free, or tell us in a chat.')
  await expect(box).not.toContainText("If you don't answer")
  for (const way of ['Keep it with Ravi', 'Another time with Lakshmi', /^Cancel/]) await expect(box.getByRole('button', { name: way })).toBeVisible()
  await expect(box.getByRole('link', { name: 'Tell us in a chat' })).toBeVisible()
  await box.getByRole('button', { name: 'Keep it with Ravi' }).click()
  await expect(box).toHaveCount(0)
})

test('S4: missed after the salon said she agreed: not counted, and nobody is said to have not answered', async ({ page, context, api }) => {
  await signedIn(context, api)
  const b = {
    ...api.makeBooking('b1', ['v1'], new Date(Date.now() - 30 * 60_000).toISOString()), status: 'NO_SHOW', startCode: null, canChange: false, canMove: false,
    barber: { id: 'r1', name: 'Ravi', photoUrl: null }, requestedBarber: { id: 'r2', name: 'Lakshmi', photoUrl: null }, barberChanged: true, choseWoman: true, salonSaysYes: true,
  }
  api.bookings.push(b)
  await context.route(`${API}/api/v1/bookings/b1`, (route) => route.fulfill({
    headers: { 'Access-Control-Allow-Origin': '*' },
    json: { ...b, cantFind: { state: 'NONE', canSend: false, canSendAgain: false, sentAt: null, answeredAt: null, noAnswerAt: null, sendFrom: b.startsAt, sendUntil: b.heldUntil, canMoveLater: false, wontCount: true } },
  }))
  await page.goto('/bookings/b1')
  await expect(page.getByText("This doesn't count as missed.", { exact: true })).toBeVisible()
  await expect(page.getByText(/didn't answer/)).toHaveCount(0)
  await expect(page.getByText('Missed', { exact: true })).toHaveCount(0)
})

test('S5: "What’s wrong?" with nothing chosen: Tab stays in the sheet', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.workPhotos = [{ id: 'w1', url: '/icon.svg', smallUrl: '/icon.svg', serviceName: 'Haircut' }]
  await page.goto('/salons/s1')
  await page.getByRole('region', { name: 'Our work' }).getByRole('button').first().click()
  await page.getByRole('button', { name: 'Something wrong with this photo?' }).click()
  const sheet = page.getByRole('dialog', { name: "What's wrong?" })
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Tab')
    await expect(sheet.locator(':focus')).toHaveCount(1)
  }
  await page.keyboard.press('Shift+Tab')
  await expect(sheet.locator(':focus')).toHaveCount(1)
})

test('S6: the arrow goes where the phone’s Back goes: to the booking, to Saved, and never round in circles', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '11:30')))
  const s = api.saving.cardOf('s1')
  api.saving.saved.push({ id: 's1', name: s.name, savedAt: new Date().toISOString(), state: 'BOOKABLE', pausedUntil: null, salon: s.salon })
  const back = page.getByRole('button', { name: 'Back' })
  await page.goto('/bookings/b1')
  await page.getByRole('link', { name: /^Book again at/ }).click()
  await page.getByRole('checkbox', { name: /Haircut/ }).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await expect(page).toHaveURL(/\/book$/)
  await back.click()
  await expect(page).toHaveURL(/\/salons\/s1$/)
  await back.click()
  await expect(page).toHaveURL(/\/bookings\/b1$/)
  await page.goto('/saved')
  await page.locator('a[data-salon="s1"]').click()
  await expect(page).toHaveURL(/\/salons\/s1$/)
  await back.click()
  await expect(page).toHaveURL(/\/saved$/)
  // Opened from a link: Home
  const other = await context.newPage()
  await other.goto('/salons/s1')
  await other.getByRole('button', { name: 'Back' }).click()
  await expect(other).toHaveURL(/\/$/)
})

test('S6: after a move, one Back is enough to leave the booking', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '11:30')))
  await page.goto('/')
  await page.getByRole('region', { name: 'Your booking' }).getByRole('link').first().click()
  await page.getByRole('button', { name: 'Move to another time' }).click()
  await page.getByRole('button', { name: /^6:30 PM/ }).click()
  await page.getByRole('button', { name: 'Move to 6:30 PM' }).click()
  await expect(page.getByText(/^Moved to /)).toBeVisible()
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page).toHaveURL(/\/$/)
})

test('S7: Back first clears the words, the tab and the filters; the next Back leaves', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salons = Array.from({ length: 12 }, (_, i) => ({ ...api.salons[0], id: i === 0 ? 's1' : `c${i}`, name: `Salon ${i}`, priceGroup: ['POCKET', 'MID', 'HIGHER'][i % 3], distanceMetres: 100 + i }))
  await page.goto('/bookings')
  await page.getByRole('navigation', { name: /main/i }).getByRole('link', { name: 'Home' }).click()
  await expect(cards(page)).toHaveCount(12)
  const box = page.getByRole('searchbox')
  await box.fill('salon 3')
  await expect(cards(page)).toHaveCount(1)
  // To a salon and back: the words stay
  await cards(page).first().click()
  await expect(page).toHaveURL(/\/salons\/c3$/)
  await page.goBack()
  await expect(box).toHaveValue('salon 3')
  await page.goBack()
  await expect(box).toHaveValue('')
  await expect(cards(page)).toHaveCount(12)
  await expect(page).toHaveURL(/\/$/)
  // A tab, the same
  await page.getByRole('tab', { name: '₹₹ Mid-range' }).click()
  await expect(cards(page)).toHaveCount(4)
  await page.goBack()
  await expect(page.getByRole('tab', { name: 'All' })).toHaveAttribute('aria-selected', 'true')
  await expect(cards(page)).toHaveCount(12)
  // Cleared by hand: Back leaves at once
  await box.fill('salon 4')
  await expect(cards(page)).toHaveCount(1)
  await page.getByRole('button', { name: 'Clear search' }).click()
  await expect(cards(page)).toHaveCount(12)
  await page.waitForTimeout(200)
  await page.goBack()
  await expect(page).toHaveURL(/\/bookings$/)
})

test('S8: each new screen is told: the tab’s title, and the focus on its heading; Back to the list is on the card', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/')
  await expect(page).toHaveTitle('Clozest')
  await cards(page).first().focus()
  await page.keyboard.press('Enter')
  const title = page.getByRole('heading', { level: 1 })
  await expect(title).toHaveText('Shine Unisex Salon')
  await expect(title).toBeFocused()
  await expect(page).toHaveTitle('Shine Unisex Salon · Clozest')
  await page.getByRole('checkbox', { name: /Haircut/ }).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await expect(title).toHaveText('Pick a time')
  await expect(title).toBeFocused()
  await page.getByRole('button', { name: /^6:30 PM/ }).click()
  await page.getByRole('button', { name: /Continue with/ }).click()
  await expect(title).toHaveText('Confirm booking')
  await expect(title).toBeFocused()
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(title).toContainText('Booking')
  await expect(title).toBeFocused()
  await page.goto('/')
  await cards(page).first().click()
  await expect(title).toBeFocused()
  await page.goBack()
  await expect(cards(page).first()).toBeFocused()
})

test('S9: "See all 20 services": the focus is on the first service it brought', async ({ page, context, api }) => {
  await signedIn(context, api)
  await context.route(`${API}/api/v1/salons/s1/services`, (route) =>
    route.fulfill({ json: Array.from({ length: 20 }, (_, i) => ({ ...SERVICES[0], id: `x${i}`, name: `Service ${i + 1}` })), headers: { 'Access-Control-Allow-Origin': '*' } }))
  await page.goto('/salons/s1')
  await expect(page.getByRole('checkbox')).toHaveCount(6)
  await page.getByRole('button', { name: 'See all 20 services' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('checkbox')).toHaveCount(20)
  await expect(page.getByRole('checkbox', { name: /^Service 7\b/ })).toBeFocused()
})

for (const size of ['100%', '130%']) {
  test(`S10: at the door the salon’s name is whole, on the ticket and over the map, text at ${size}`, async ({ page, context, api }) => {
    const long = 'Sri Venkateswara Unisex Beauty Parlour and Family Hair Studio'
    await page.setViewportSize({ width: 360, height: 640 })
    await signedIn(context, api)
    if (size === '130%') await large(context)
    api.bookings.push(...['Shine Unisex Salon', long].map((salonName, i) => ({ ...api.makeBooking(`b${i + 1}`, ['v1'], new Date(Date.now() + 20 * 60_000).toISOString()), salonName })))
    for (const [id, name] of [['b1', 'Shine Unisex Salon'], ['b2', long]]) {
      await page.goto(`/bookings/${id}`)
      const onTicket = page.locator('section').getByText(name, { exact: true })
      await expect(onTicket).toBeVisible()
      expect(await onTicket.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1)
      await expect(page.locator('main')).toHaveJSProperty('scrollWidth', 360)
      await page.goto(`/bookings/${id}/way`)
      const bar = page.getByRole('heading', { level: 1 })
      await expect(bar).toHaveText(name)
      const cut = await bar.evaluate((el) => el.scrollWidth > el.clientWidth + 1)
      await expect(page.getByRole('main').getByText(name, { exact: true })).toHaveCount(cut ? 1 : 0)
      if (size === '130%' || name === long) expect(cut).toBe(true)
    }
  })
}

test('N2: Pick a time left open overnight: today is chosen, with its times', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.clock.install({ time: new Date(istInstant(todayIst(), '21:00')) })
  await page.goto('/salons/s1')
  await page.getByRole('checkbox', { name: /Haircut/ }).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  const days = page.getByRole('group', { name: 'Day' })
  await expect(days.locator('[aria-pressed="true"]')).toHaveCount(1)
  await days.getByRole('button').first().click()
  await page.clock.setSystemTime(new Date(istInstant(tomorrow(), '08:00')))
  await cameBack(page)
  await expect(days.locator('[aria-pressed="true"]')).toContainText('Today')
  await expect.poll(() => api.calls.filter((c) => c.path.includes('/availability')).at(-1)!.path).toContain(`date=${tomorrow()}`)
})

for (const lang of LANGS) {
  test(`N3, N6: ${lang} at 130%, 360 x 640: "Send" is in sight under the choices, and the search hint is whole`, async ({ page, context, api }) => {
    await page.setViewportSize({ width: 360, height: 640 })
    await signedIn(context, api)
    api.user!.language = lang
    await large(context, lang)
    api.workPhotos = [{ id: 'w1', url: '/icon.svg', smallUrl: '/icon.svg', serviceName: 'Haircut' }]
    await page.goto('/')
    const cut = await page.locator('#salon-search').evaluate((el: HTMLInputElement) => {
      const seen = getComputedStyle(el, '::placeholder')
      const pen = document.createElement('canvas').getContext('2d')!
      pen.font = `${seen.fontWeight} ${seen.fontSize} ${seen.fontFamily}`
      const box = getComputedStyle(el)
      // The room between the paddings, from the box itself: newer Chromium leaves a text field's paddings out of its clientWidth, so
      // taking them off there took them off twice (red on a machine with a newer browser, green in CI)
      const room = el.getBoundingClientRect().width - [box.borderLeftWidth, box.borderRightWidth, box.paddingLeft, box.paddingRight].reduce((sum, x) => sum + parseFloat(x), 0)
      return pen.measureText(el.placeholder).width - room
    })
    expect(cut).toBeLessThanOrEqual(0)
    await page.goto('/salons/s1')
    await page.locator('section[aria-labelledby="work-title"] button').first().click()
    await page.getByRole('button', { name: words(lang, 'page').photoWrong }).click()
    const sheet = page.getByRole('dialog').last()
    await expect(sheet.getByRole('radio')).toHaveCount(5)
    const send = (await sheet.locator('button:not([role="radio"])').last().boundingBox())!
    expect(send.y + send.height).toBeLessThanOrEqual(640)
  })
}

test('N5: "Book with Lakshmi": over the services it says who was chosen', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.barbers = [{ ...RAVI }, { ...LAKSHMI }]
  await page.goto('/salons/s1')
  await page.getByRole('group', { name: 'Who works here' }).getByRole('button', { name: /^Lakshmi/ }).click()
  await page.getByRole('button', { name: 'Book with Lakshmi' }).click()
  await expect(page.getByRole('region', { name: 'Services' }).getByText('With Lakshmi')).toBeInViewport()
})

test('Google’s rule: its name under the looked-up address, white, 12 px, never translated; not under a saved place', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.user!.language = 'te'
  await context.addInitScript(() => localStorage.setItem('language', 'te'))
  api.places = [{ id: '00000000-0000-4000-8000-000000000001', kind: 'HOME', name: null, addressLine: 'Flat 4B', area: 'Kondapur', city: 'Hyderabad', pincode: '500084', latitude: 28.627, longitude: 77.372, updatedAt: '2026-11-01T10:00:00Z', createdAt: '2026-11-01T10:00:01Z' }]
  await page.goto('/')
  const name = page.getByText('Google Maps', { exact: true })
  for (const path of ['/', '/places']) {
    await page.goto(path)
    await expect(name).toHaveCount(1)
    await expect(name).toHaveAttribute('translate', 'no')
    const look = await name.evaluate((el) => ({ color: getComputedStyle(el).color, size: parseFloat(getComputedStyle(el).fontSize), lines: el.getClientRects().length }))
    expect(look).toEqual({ color: 'rgb(255, 255, 255)', size: expect.any(Number), lines: 1 })
    expect(look.size).toBeGreaterThanOrEqual(12)
    // Right under the address it belongs to
    const above = await name.evaluate((el) => el.previousElementSibling!.textContent)
    expect(above).toMatch(/Kondapur/)
  }
  // Looking near a saved place: its words are the person's own
  await page.locator('main li button').nth(1).click()
  await expect(cards(page).first()).toBeVisible()
  await expect(name).toHaveCount(0)
})
