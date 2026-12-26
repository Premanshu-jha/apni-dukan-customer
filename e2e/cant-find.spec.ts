import type { BrowserContext, Page } from '@playwright/test'
import { expect, minutesAfter, signedIn, test } from './helpers'
import type { MockApi } from './mockApi'

/** C9. "I can't find the salon": one box under the ticket, on the booking, on the map's screen and on Home, in every state. */

const MIN = 60_000
const inMinutes = (n: number) => new Date(Date.now() + n * MIN).toISOString()
const box = (page: Page) => page.locator('[data-lost]')
const button = (page: Page) => page.getByRole('button', { name: "I can't find the salon" })
const sends = (api: MockApi) => api.calls.filter((c) => c.path.endsWith('/cant-find'))

/** A visit at s1 that starts in so many minutes, kept 10 minutes. */
async function visit(context: BrowserContext, api: MockApi, minutes: number, { phone = '9848012345' as string | null } = {}) {
  await signedIn(context, api)
  api.salonPhone = phone
  api.landmark = 'Opposite the water tank'
  const b = api.makeBooking('b1', ['v1'], inMinutes(minutes)) as Record<string, any>
  api.bookings = [b]
  return b
}
/** Screens ask again by themselves every 10 seconds while something was sent. */
const SOON = { timeout: 13_000 }
/** The salon gave it to somebody else than the one they chose, and they haven't answered. */
const givenAway = (b: Record<string, any>) => Object.assign(b, { barber: { id: 'r1', name: 'Ravi', photoUrl: null }, requestedBarber: { id: 'r2', name: 'Lakshmi', photoUrl: null }, barberChanged: true, canMove: false })
test.use({ viewport: { width: 360, height: 720 }, permissions: ['geolocation', 'clipboard-read', 'clipboard-write'] })

test('not before the last half hour; it comes by itself while the page is open', async ({ page, context, api }) => {
  await page.clock.install()
  const b = await visit(context, api, 31)
  await page.goto(`/bookings/${b.id}`)
  await expect(page.getByRole('link', { name: 'Get directions' })).toBeVisible()
  await expect(box(page)).toHaveCount(0)
  await page.clock.fastForward(75_000)
  await expect(button(page)).toBeVisible()
  await expect(page.getByText(/^We'll tell the salon\. Your time is kept until /)).toBeVisible()
})

test('sent once however often it is tapped; seen; coming out; the box stays in its place and keeps the focus', async ({ page, context, api }) => {
  const b = await visit(context, api, 10)
  await page.goto(`/bookings/${b.id}`)
  const place = await box(page).boundingBox()
  expect(place!.y + place!.height).toBeLessThan(720)
  await button(page).dblclick()
  await expect(page.getByText('Sent. Waiting for the salon.')).toBeVisible()
  await expect(page.getByText(/^No answer by .*\? We'll show you what to do\.$/)).toBeVisible()
  await expect(box(page)).toBeFocused()
  expect(sends(api)).toHaveLength(1)
  const after = await box(page).boundingBox()
  expect(after!.y).toBe(place!.y)
  // At most one line more, where the phone's letters are wider (CI's are)
  expect(Math.abs(after!.height - place!.height)).toBeLessThanOrEqual(20)

  api.way.seen(b)
  await expect(page.getByText('Seen by the salon.')).toBeVisible(SOON)
  api.way.answer(b, 'COMING_OUT')
  await expect(page.getByText('The salon is coming out.')).toBeVisible(SOON)
  await expect(page.getByText('Stay where you are.')).toBeVisible()
  expect(Math.abs((await box(page).boundingBox())!.height - place!.height)).toBeLessThanOrEqual(20)
  // Stay where you are: nothing on the screen says go
  await expect(page.getByRole('link', { name: 'Get directions' })).not.toHaveCSS('background-color', 'rgb(245, 138, 7)')
  await expect(page.getByText('Nobody yet? Call the salon:')).toHaveCount(0)
  // The answer is still there after coming back
  await page.reload()
  await expect(page.getByText('The salon is coming out.')).toBeVisible()
})

test('an answer comes by itself within about 10 seconds', async ({ page, context, api }) => {
  const b = await visit(context, api, 10)
  await page.goto(`/bookings/${b.id}`)
  await button(page).click()
  await expect(page.getByText('Sent. Waiting for the salon.')).toBeVisible()
  api.way.answer(b, 'WILL_CALL')
  await expect(page.getByText('The salon will call you.')).toBeVisible({ timeout: 13_000 })
  await expect(page.getByText('Keep your phone near.')).toBeVisible()
})

test('three minutes after "coming out" or "will call": the number to call, never a call button', async ({ page, context, api }) => {
  const b = await visit(context, api, 5)
  api.way.sentAgo(b, 5)
  api.way.answer(b, 'COMING_OUT', 4)
  await page.goto(`/bookings/${b.id}`)
  await expect(box(page)).toContainText('Nobody yet? Call the salon: +91 98480 12345')
  await box(page).getByRole('button', { name: 'Copy number' }).click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('+919848012345')
  api.way.answer(b, 'WILL_CALL', 4)
  await expect(box(page)).toContainText('No call yet? Call the salon: +91 98480 12345', SOON)
  await expect(page.locator('a[href^="tel:"]')).toHaveCount(0)
})

test('no answer: landmark, number, address, a later time, send again once; a late answer still counts', async ({ page, context, api }) => {
  const b = await visit(context, api, 5)
  api.way.sentAgo(b, 4)
  await page.goto(`/bookings/${b.id}`)
  await expect(box(page)).toContainText("The salon hasn't answered yet.")
  await expect(box(page)).toContainText('Opposite the water tank')
  await expect(box(page)).toContainText('+91 98480 12345')
  await expect(box(page)).toContainText("Even if you can't make it, it won't count as missed.")
  await expect(box(page).getByRole('link', { name: 'Move to a later time' })).toHaveCSS('background-color', 'rgb(245, 138, 7)')
  await box(page).getByRole('button', { name: 'Send again' }).click()
  await expect(page.getByText('Sent. Waiting for the salon.')).toBeVisible()
  await expect(box(page).getByRole('link', { name: 'Move to a later time' })).toBeVisible()
  api.way.sentAgo(b, 4, 2)
  await expect(page.getByText("The salon hasn't answered yet.")).toBeVisible(SOON)
  await expect(box(page).getByRole('button', { name: 'Send again' })).toHaveCount(0)
  api.way.answer(b, 'COMING_OUT')
  await expect(page.getByText('The salon is coming out.')).toBeVisible(SOON)
})

test('no answer, with the one protected miss used before: it says that it counts', async ({ page, context, api }) => {
  const b = await visit(context, api, 5)
  api.way.protectionUsed = true
  api.way.sentAgo(b, 4)
  await page.goto(`/bookings/${b.id}`)
  await expect(box(page)).toContainText("If you can't make it, it counts as missed.")
  await expect(page.getByText("it won't count")).toHaveCount(0)
})

test('to a later time, also after the start: only later ones, once', async ({ page, context, api }) => {
  // 11:45, so later times are free the same day
  const b = await visit(context, api, -2)
  Object.assign(b, { canMove: false, canChange: false })
  api.way.sentAgo(b, 4)
  await page.goto(`/bookings/${b.id}`)
  await box(page).getByRole('link', { name: 'Move to a later time' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Move to a later time' })).toBeVisible()
  const times = page.getByRole('button', { name: /\d:\d\d [AP]M/ })
  await times.last().click()
  await page.getByRole('button', { name: /^Move to / }).click()
  await expect(page).toHaveURL(/\/bookings\/b1$/)
  await expect(page.getByText(/^Moved to /)).toBeVisible()
  await expect(box(page)).toHaveCount(0)
})

test('an ordinary booking in its last hour can’t be moved by typing the address', async ({ page, context, api }) => {
  const b = await visit(context, api, 20)
  await page.goto(`/bookings/${b.id}/move`)
  await expect(page).toHaveURL(/\/bookings\/b1$/)
})

test('cancelling while nobody answered says it doesn’t count, and it doesn’t', async ({ page, context, api }) => {
  const b = await visit(context, api, 5)
  b.createdAt = inMinutes(-600)
  b.lateCancelFrom = inMinutes(-55)
  api.way.sentAgo(b, 4)
  await page.goto(`/bookings/${b.id}`)
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  await expect(page.getByRole('dialog').getByText("Cancelling now won't count as a late cancel: the salon didn't answer.")).toBeVisible()
  await page.getByRole('button', { name: 'Yes, cancel' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText(/counts as a late cancel/)).toHaveCount(0)
  await expect(box(page)).toHaveCount(0)
})

test('no internet: "Not sent", never "Sent"; the number stays; Send again', async ({ page, context, api }) => {
  const b = await visit(context, api, 10)
  await page.goto(`/bookings/${b.id}`)
  await expect(page.getByText('+91 98480 12345')).toBeVisible()
  await context.setOffline(true)
  await button(page).click()
  await expect(box(page).getByRole('alert')).toHaveText('Not sent. Check your internet.')
  await expect(box(page)).toContainText('+91 98480 12345')
  await expect(page.getByText('Sent. Waiting for the salon.')).toHaveCount(0)
  await context.setOffline(false)
  await box(page).getByRole('button', { name: 'Send again' }).click()
  await expect(page.getByText('Sent. Waiting for the salon.')).toBeVisible()
})

test('sent, then no internet: past the 3 minutes the number to call stands there, and nothing is claimed for the salon', async ({ page, context, api }) => {
  await page.clock.install()
  const b = await visit(context, api, 10)
  api.way.sentAgo(b, 2.5)
  await page.goto(`/bookings/${b.id}`)
  await expect(page.getByText(/^No answer by /)).toBeVisible()
  await context.route('**/api/v1/bookings/**', (route) => route.abort('internetdisconnected'))
  await page.clock.fastForward(75_000)
  await expect(box(page)).toContainText('Nobody yet? Call the salon: +91 98480 12345')
  await expect(page.getByText("The salon hasn't answered yet.")).toHaveCount(0)
})

test('sent, but its answer got lost: the booking is read again and says so', async ({ page, context, api }) => {
  const b = await visit(context, api, 10)
  await page.goto(`/bookings/${b.id}`)
  await expect(button(page)).toBeVisible()
  await context.route('**/cant-find', (route) => { api.way.send(b); return route.abort('connectionreset') })
  await button(page).click()
  await expect(page.getByText('Sent. Waiting for the salon.')).toBeVisible()
  await expect(box(page).getByRole('alert')).toHaveCount(0)
})

test('cancelled by the salon meanwhile, or started: the box is gone', async ({ page, context, api }) => {
  const b = await visit(context, api, 10)
  await page.goto(`/bookings/${b.id}`)
  await expect(button(page)).toBeVisible()
  Object.assign(b, { status: 'CANCELLED_BY_SALON', startCode: null, canChange: false, canMove: false })
  await button(page).click()
  await expect(page.locator('main section').first()).toContainText('Cancelled by the salon')
  await expect(box(page)).toHaveCount(0)
  Object.assign(b, { status: 'IN_SERVICE' })
  await page.reload()
  await expect(page.getByRole('link', { name: 'Get directions' })).toBeVisible()
  await expect(box(page)).toHaveCount(0)
})

test('the kept time over: with nobody’s answer it doesn’t count; after an answer the box is gone; marked missed, it says which', async ({ page, context, api }) => {
  const b = await visit(context, api, -12)
  api.way.sentAgo(b, 8)
  await page.goto(`/bookings/${b.id}`)
  await expect(page.getByText("The salon didn't answer, so this doesn't count as missed.")).toBeVisible()
  await expect(page.getByRole('link', { name: 'Book another time' })).toHaveCount(1)
  // The salon marks it: still not counted, and not called missed
  Object.assign(b, { status: 'NO_SHOW', startCode: null, canChange: false, canMove: false })
  await page.reload()
  await expect(page.getByText("The salon didn't answer, so this doesn't count as missed.")).toBeVisible()
  await expect(page.locator('main section').first()).not.toContainText('Missed')
  api.way.protectionUsed = true
  await page.reload()
  await expect(page.getByText('Your time is over, and this counts as missed.')).toBeVisible()
  await expect(page.locator('main section').first()).toContainText('Missed')
  await expect(page.getByRole('link', { name: 'Book another time' })).toHaveCount(1)
  await box(page).getByRole('link', { name: 'Tell us in a chat' }).click()
  await expect(page).toHaveURL(/\/help\/chat/)
})

test('on Home: the same box under the ticket, followed there too', async ({ page, context, api }) => {
  const b = await visit(context, api, 10)
  await page.goto('/')
  await button(page).click()
  await expect(page.getByText('Sent. Waiting for the salon.')).toBeVisible()
  api.way.answer(b, 'COMING_OUT')
  await expect(page.getByText('The salon is coming out.')).toBeVisible({ timeout: 13_000 })
  await expect(page.getByRole('link', { name: 'Get directions' })).not.toHaveCSS('background-color', 'rgb(245, 138, 7)')
  Object.assign(b, { status: 'IN_SERVICE' })
  await expect(box(page)).toHaveCount(0, { timeout: 13_000 })
})

test('given to somebody else and not answered: the button and the salon’s answer stand on the booking and on Home, with keep and cancel', async ({ page, context, api }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  const b = givenAway(await visit(context, api, 10))
  await page.goto(`/bookings/${b.id}`)
  await expect(button(page)).toBeInViewport({ ratio: 1 })
  const words = page.getByRole('heading', { name: /^Ravi will serve you now/ })
  for (const way of [words, page.getByRole('button', { name: 'Keep it with Ravi' }), page.getByRole('button', { name: /^Cancel \(/ })]) await expect(way).toBeVisible()
  // Not crowded out: keeping it is on the first screen too
  await page.setViewportSize({ width: 360, height: 720 })
  await expect(page.getByRole('button', { name: 'Keep it with Ravi' })).toBeInViewport({ ratio: 1 })
  await page.goto('/')
  await expect(page.getByText(/^Ravi will serve you now/)).toBeVisible()
  await button(page).click()
  await expect(page.getByText('Sent. Waiting for the salon.')).toBeVisible()
  // Sent a moment ago: free because of the change, not because nobody answered
  await page.goto(`/bookings/${b.id}`)
  await expect(page.getByText('Sent. Waiting for the salon.')).toBeVisible()
  await page.getByRole('button', { name: /^Cancel \(/ }).click()
  await expect(page.getByRole('dialog')).toContainText('The salon will be told')
  await expect(page.getByRole('dialog')).not.toContainText("didn't answer")
  await page.getByRole('button', { name: 'Keep it', exact: true }).click()
  api.way.answer(b, 'COMING_OUT')
  await expect(page.getByText('The salon is coming out.')).toBeVisible(SOON)
  await page.goto('/')
  await expect(page.getByText('The salon is coming out.')).toBeVisible()
  await page.goto(`/bookings/${b.id}`)
  await page.getByRole('button', { name: 'Keep it with Ravi' }).click()
  await expect(words).toHaveCount(0)
  await expect(page.getByText('The salon is coming out.')).toBeVisible()
})

test('two phones: sent on one, it is on the other within half a minute', async ({ page, context, api }) => {
  await page.clock.install()
  const b = await visit(context, api, 10)
  await page.goto(`/bookings/${b.id}`)
  await expect(button(page)).toBeVisible()
  api.way.send(b)
  await page.clock.fastForward(31_000)
  await expect(page.getByText('Sent. Waiting for the salon.')).toBeVisible()
  expect(sends(api)).toHaveLength(0)
})

test('"kept until" is 10 minutes after the start, before and after sending', async ({ page, context, api }) => {
  const b = await visit(context, api, 10)
  const kept = `Your time is kept until ${minutesAfter(b.startsAt, 10)}.`
  await page.goto(`/bookings/${b.id}`)
  await expect(page.getByText(`We'll tell the salon. ${kept}`)).toBeVisible()
  await button(page).click()
  await expect(page.getByText(kept, { exact: true })).toBeVisible()
  api.way.answer(b, 'COMING_OUT')
  await expect(page.getByText('The salon is coming out.')).toBeVisible(SOON)
  await expect(page.getByText(kept, { exact: true })).toBeVisible()
})

test('once sent, the free 10 minutes after booking are over; the server says so and the page follows', async ({ page, context, api }) => {
  const b = await visit(context, api, 20)
  b.createdAt = inMinutes(-1)
  b.lateCancelFrom = inMinutes(9)
  await page.goto(`/bookings/${b.id}`)
  await expect(page.getByText(new RegExp(`^Free to cancel until .*${minutesAfter(b.lateCancelFrom, 0).replace(' ', '\\s')}`))).toBeVisible()
  await button(page).click()
  await expect(page.getByText('Cancelling now counts as a late cancel.')).toBeVisible()
  await expect(page.getByText(/^Free to cancel until/)).toHaveCount(0)
})

for (const free of [true, false]) {
  test(`moved late: said before the move${free ? ' without the late cancel while the one free time is there' : ', and cancelling afterwards counts as late'}`, async ({ page, context, api }) => {
    const b = await visit(context, api, -2)
    Object.assign(b, { canMove: false, canChange: false })
    api.way.protectionUsed = !free
    api.way.sentAgo(b, 4)
    await page.goto(`/bookings/${b.id}/move`)
    await expect(page.getByText(free ? 'You can move it once.' : 'You can move it once. If you cancel after that, it counts as a late cancel.', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: /\d:\d\d [AP]M/ }).last().click()
    await page.getByRole('button', { name: /^Move to / }).click()
    await expect(page.getByText(/^Moved to /)).toBeVisible()
    Object.assign(b, { canChange: true })
    await page.reload()
    await page.getByRole('button', { name: 'Cancel booking' }).click()
    const ask = page.getByRole('dialog')
    if (free) await expect(ask).toContainText('The salon will be told')
    else await expect(ask).toContainText('You moved this booking late, so this counts as a late cancel. Too many late cancels')
    // The answer is lost on the way: the cancelled booking no longer tells that it was moved late
    if (!free) api.loseAnswers = /cancel/
    await page.getByRole('button', { name: 'Yes, cancel' }).click()
    await expect(page.getByText(free ? 'Cancelled.' : 'Cancelled. This was counted as a late cancel.', { exact: true })).toBeVisible()
    expect(api.way.protectionUsed).toBe(true)
  })
}

test('beside the map: under the warnings, above the address', async ({ page, context, api }) => {
  await visit(context, api, 10)
  api.way.yes = new Date().toISOString()
  await page.goto('/bookings/b1/way')
  await expect(page.locator('svg[data-line]')).toHaveCount(2)
  const y = async (l: ReturnType<Page['locator']>) => (await l.boundingBox())!.y
  expect(await y(page.getByText('Riding? Stop before you look at the map.'))).toBeLessThan(await y(box(page)))
  expect(await y(box(page))).toBeLessThan(await y(page.getByText('Opposite the water tank')))
  await button(page).click()
  await expect(page.getByText('Sent. Waiting for the salon.')).toBeVisible()
})

test('a salon without a number, and a backend from before this: nothing empty, nothing broken', async ({ page, context, api }) => {
  const b = await visit(context, api, 5, { phone: null })
  api.way.sentAgo(b, 5)
  api.way.answer(b, 'COMING_OUT', 4)
  await page.goto(`/bookings/${b.id}`)
  await expect(page.getByText('The salon is coming out.')).toBeVisible()
  await expect(page.getByText('Nobody yet?', { exact: false })).toHaveCount(0)
  api.way.into = (json: unknown) => json
  await page.reload()
  await expect(page.getByRole('link', { name: 'Get directions' })).toBeVisible()
  await expect(box(page)).toHaveCount(0)
})

for (const lang of ['en', 'hi', 'te', 'ta', 'kn', 'mr']) {
  test(`${lang}: every state at 360 px and 130% text, nothing cut or running off`, async ({ page, context, api }) => {
    const b = await visit(context, api, 5)
    api.user!.language = lang
    await context.addInitScript((l) => { localStorage.setItem('language', l); localStorage.setItem('language:u1', l) }, lang)
    const fits = async (state: string) => {
      await page.goto(`/bookings/${b.id}`)
      await expect(page.locator(`[data-lost="${state}"]`)).toBeVisible()
      await page.addStyleTag({ content: 'html{font-size:130%}' })
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), state).toBeLessThanOrEqual(1)
      const cut = await box(page).evaluate((el) => [...el.querySelectorAll('*')].filter((x) => x.scrollWidth > x.clientWidth + 1 && x.clientWidth > 0 && getComputedStyle(x).display !== 'inline').map((x) => x.textContent))
      expect(cut, state).toEqual([])
    }
    await fits('ready')
    api.way.sentAgo(b, 1)
    await fits('waiting')
    api.way.sentAgo(b, 4)
    await fits('noAnswer')
    api.way.answer(b, 'COMING_OUT', 4)
    await fits('comingOut')
    api.way.answer(b, 'WILL_CALL', 4)
    await fits('willCall')
  })
}
