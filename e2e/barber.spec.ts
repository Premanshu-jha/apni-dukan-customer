import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { BrowserContext, Page } from '@playwright/test'
import { addDays, istInstant, todayIst, type MockApi, type MockBarber } from './mockApi'
import { expect, signedIn, test } from './helpers'

/** A photo of this shape (a data: address; the tests are about the card, not the face). */
const photo = (w: number, h: number) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#7a4b2b"/></svg>`)}`
const RAVI: MockBarber = { id: 'r1', name: 'Ravi', photoUrl: photo(300, 530), bestAt: ['v3', 'v1'], busyAt: ['13:00', '17:15'] }
const IMRAN: MockBarber = { id: 'r2', name: 'Imran', photoUrl: photo(640, 300), does: ['v1', 'v2'], bestAt: ['v2'] }
const LONG: MockBarber = { id: 'r3', name: 'వెంకట సుబ్రహ్మణ్యం', photoUrl: null }
const copy = (...b: MockBarber[]) => b.map((x) => ({ ...x }))

const words = (lang: string, area: string) => JSON.parse(readFileSync(join(process.cwd(), 'src/i18n', lang, `${area}.json`), 'utf8')) as Record<string, string>

/** Pick a time for a haircut, tomorrow. */
async function toTimes(page: Page, service = /Haircut/) {
  await page.goto('/salons/s1')
  await page.getByLabel(service).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('button', { name: 'Tomorrow' }).click()
}
const who = (page: Page) => page.getByRole('group', { name: 'Who would you like?' })
const time = (page: Page, at: string) => page.getByRole('button', { name: new RegExp(`^${at} to `) })
const posted = (api: MockApi, end: string) => api.calls.filter((c) => c.method === 'POST' && c.path.endsWith(end)).map((c) => c.body)

async function withThree(context: BrowserContext, api: MockApi) {
  await signedIn(context, api)
  api.barbers = copy(RAVI, IMRAN, LONG)
}

test('one barber in the salon: no choice is shown, and nothing about a barber is sent', async ({ page, context, api }) => {
  await signedIn(context, api)
  await toTimes(page)
  await expect(time(page, '10:00 AM')).toBeVisible()
  await expect(page.getByText('Who would you like?')).toHaveCount(0)
  await time(page, '10:00 AM').click()
  await page.getByRole('button', { name: /Continue with/ }).click()
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page).toHaveURL(/\/bookings\/b1/)
  expect(posted(api, '/bookings')[0]).not.toHaveProperty('staffId')
})

test('Anyone is chosen; a barber shows only his times, is on Confirm and the booking, and is what is booked', async ({ page, context, api }) => {
  await withThree(context, api)
  await toTimes(page)
  const anyone = who(page).getByRole('button', { name: 'Anyone' })
  await expect(anyone).toHaveAttribute('aria-pressed', 'true')
  await expect(time(page, '1:00 PM')).toBeVisible()
  // What he is best at, a service of this booking first, in full words for a screen reader; "+1" on the card
  const ravi = who(page).getByRole('button', { name: /^Ravi/ })
  await expect(ravi).toHaveAccessibleName(/Best at Haircut, Hair colour/)
  await expect(ravi).toContainText('+1')
  // No photo: the first letter, whole, with its vowel sign
  await expect(who(page).getByRole('button', { name: /వెంకట/ })).toContainText('వెం')

  await ravi.click()
  await expect(ravi).toHaveAttribute('aria-pressed', 'true')
  await expect(ravi).toBeFocused()
  await expect(time(page, '1:00 PM')).toHaveCount(0)
  await expect(page.getByText('With Ravi. The times below changed.')).toBeAttached()
  await time(page, '3:45 PM').click()
  await page.getByRole('button', { name: 'Continue with 3:45 PM' }).click()
  await expect(page.getByText('With Ravi')).toBeVisible()
  await expect(page.getByText("If Ravi can't do it, we tell you, and you choose what to do.")).toBeVisible()
  // Back: he, the day and the time are as they were
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(ravi).toHaveAttribute('aria-pressed', 'true')
  await expect(time(page, '3:45 PM')).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Continue with 3:45 PM' }).click()
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page).toHaveURL(/\/bookings\/b1/)
  expect(posted(api, '/bookings')[0]).toMatchObject({ staffId: 'r1', startAt: istInstant(addDays(todayIst(), 1), '15:45') })
  await expect(page.getByText('With Ravi')).toBeVisible()
  // The list was read once for the whole way
  expect(api.calls.filter((c) => c.path.includes('/barbers?'))).toHaveLength(1)
})

test('a time picked first stays when he is free then, and is taken off quietly when he is not', async ({ page, context, api }) => {
  await withThree(context, api)
  await toTimes(page)
  await time(page, '3:45 PM').click()
  await who(page).getByRole('button', { name: /^Ravi/ }).click()
  await expect(page.getByRole('button', { name: 'Continue with 3:45 PM' })).toBeEnabled()
  await who(page).getByRole('button', { name: 'Anyone' }).click()
  await time(page, '1:00 PM').click()
  await who(page).getByRole('button', { name: /^Ravi/ }).click()
  await expect(page.getByText('Choose a time.', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Continue with/ })).toHaveCount(0)
  await expect(page.getByText("That time isn't free any more")).toHaveCount(0)   // nobody took it
})

test('only barbers who do every chosen service; one left: no choice; chosen before, he is taken off and it is said', async ({ page, context, api }) => {
  await withThree(context, api)
  api.barbers = copy(RAVI, IMRAN)
  await toTimes(page)
  await who(page).getByRole('button', { name: /^Imran/ }).click()
  await expect(time(page, '1:00 PM')).toBeVisible()
  // Hair colour too: Imran doesn't do it
  await page.getByRole('button', { name: 'Back' }).click()
  await page.getByLabel(/Hair colour/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await expect(page.getByText("Imran doesn't do all of these services. We chose 'Anyone' for you.")).toBeVisible()
  await expect(page.getByText('Who would you like?')).toHaveCount(0)
  await expect(time(page, '1:00 PM')).toBeVisible()
})

test('no free time with him that day: anyone that day, or his next free day, one tap each', async ({ page, context, api }) => {
  await withThree(context, api)
  const day = (n: number) => addDays(todayIst(), n)
  api.barbers[0].fullOn = [todayIst(), day(1), day(2)]
  await toTimes(page)
  await who(page).getByRole('button', { name: /^Ravi/ }).click()
  await expect(page.getByText('No free time with Ravi on this day')).toBeVisible()
  await page.getByRole('button', { name: /^See Ravi's times on / }).click()
  await expect(time(page, '10:00 AM')).toBeVisible()
  expect(api.calls.filter((c) => c.path.includes('/availability')).at(-1)!.path).toContain(`date=${day(3)}`)
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  await page.getByRole('button', { name: "Show anyone's times" }).click()
  await expect(who(page).getByRole('button', { name: 'Anyone' })).toHaveAttribute('aria-pressed', 'true')
  await expect(time(page, '1:00 PM')).toBeVisible()
})

test('he has no free time on any day: only anyone is offered', async ({ page, context, api }) => {
  await withThree(context, api)
  api.barbers[0].fullOn = Array.from({ length: 9 }, (_, i) => addDays(todayIst(), i))
  await toTimes(page)
  await who(page).getByRole('button', { name: /^Ravi/ }).click()
  await expect(page.getByRole('button', { name: "Show anyone's times" })).toBeVisible()
  await expect(page.getByRole('button', { name: /^See Ravi's times on / })).toHaveCount(0)
})

test('on a Saturday, tomorrow is the salon\'s weekly closing day: said so, never "no free time with him"; Monday is one tap away', async ({ page, context, api }) => {
  // The suite's day is a Wednesday (clock.ts); this one is about the weekend
  await page.clock.setFixedTime(new Date(istInstant('2026-12-26', '11:00')))
  await withThree(context, api)
  api.noTimesOn.add('2026-12-27')
  api.dayLevels = { '2026-12-27': null }
  await toTimes(page)
  await expect(page.getByText('The salon is closed on Sunday, 27 December')).toBeVisible()
  await who(page).getByRole('button', { name: /^Ravi/ }).click()
  await expect(page.getByText('The salon is closed on Sunday, 27 December')).toBeVisible()
  await expect(page.getByText(/No free time with Ravi|fully booked/)).toHaveCount(0)
  await page.getByRole('button', { name: /^Try Mon/ }).click()
  await expect(time(page, '10:00 AM')).toBeVisible()
  expect(api.calls.filter((c) => c.path.includes('/availability')).at(-1)!.path).toContain('date=2026-12-28')
})

test('someone takes his time meanwhile: he stays chosen, anyone free then is one tap away, and nothing is swapped', async ({ page, context, api }) => {
  await withThree(context, api)
  const tomorrow = addDays(todayIst(), 1)
  api.takenOnce.add(istInstant(tomorrow, '15:45'))
  await toTimes(page)
  await who(page).getByRole('button', { name: /^Ravi/ }).click()
  await time(page, '3:45 PM').click()
  await page.getByRole('button', { name: 'Continue with 3:45 PM' }).click()
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page).toHaveURL(/\/salons\/s1\/book$/)
  await expect(page.getByText('Someone just booked that time with Ravi. Pick another time, or choose \'Anyone\'.')).toBeVisible()
  await expect(who(page).getByRole('button', { name: /^Ravi/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(time(page, '3:45 PM')).toHaveCount(0)
  expect(api.bookings).toHaveLength(0)
  await page.getByRole('button', { name: "Show anyone's times" }).click()
  await expect(page.getByText('Someone just booked that time with Ravi')).toHaveCount(0)
  await time(page, '3:45 PM').click()
  await page.getByRole('button', { name: 'Continue with 3:45 PM' }).click()
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page).toHaveURL(/\/bookings\/b1/)
  const tries = api.calls.filter((c) => c.method === 'POST' && c.path === '/api/v1/bookings')
  expect(tries.map((c) => (c.body as { staffId?: string }).staffId)).toEqual(['r1', undefined])
  expect(tries[0].idempotencyKey).not.toBe(tries[1].idempotencyKey)
})

test('he left before they booked: said plainly with Anyone chosen, from the list, the free times and Book now alike', async ({ page, context, api }) => {
  await withThree(context, api)
  await toTimes(page)
  await who(page).getByRole('button', { name: /^Ravi/ }).click()
  await time(page, '3:45 PM').click()
  // Coming back later to the half-made booking
  api.barbers[0].off = true
  await page.reload()
  await expect(page.getByText("Ravi isn't taking bookings here any more. We chose 'Anyone' for you.")).toBeVisible()
  await expect(who(page).getByRole('button', { name: 'Anyone' })).toHaveAttribute('aria-pressed', 'true')
  await expect(who(page).getByRole('button', { name: /^Ravi/ })).toHaveCount(0)

  // At Book now
  await who(page).getByRole('button', { name: /^Imran/ }).click()
  await time(page, '11:30 AM').click()
  await page.getByRole('button', { name: 'Continue with 11:30 AM' }).click()
  await expect(page.getByText('With Imran')).toBeVisible()
  api.barbers[1].off = true
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page).toHaveURL(/\/salons\/s1\/book$/)
  await expect(page.getByText("Imran isn't taking bookings here any more. We chose 'Anyone' for you.")).toBeVisible()
  expect(api.bookings).toHaveLength(0)
})

test('the list of barbers can not be read: booking goes on with anyone, and it can be tried again', async ({ page, context, api }) => {
  await withThree(context, api)
  api.barberListsLeft = 0
  await toTimes(page)
  await expect(page.getByText('Who would you like?')).toBeVisible()
  await expect(time(page, '10:00 AM')).toBeVisible()
  api.barberListsLeft = 5
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(who(page).getByRole('button', { name: /^Ravi/ })).toBeVisible()
})

test('from 7 barbers "See all" shows them all with what each is best at; fewer only slide', async ({ page, context, api }) => {
  await withThree(context, api)
  await toTimes(page)
  await expect(who(page)).toBeVisible()
  await expect(page.getByRole('button', { name: /^See all/ })).toHaveCount(0)
  api.barbers = [...copy(RAVI, IMRAN, LONG), ...Array.from({ length: 21 }, (_, i) => ({ id: `x${i}`, name: `Barber ${i + 1}`, photoUrl: null }))]
  await page.reload()
  await page.getByRole('button', { name: 'See all 24' }).click()
  const wall = page.getByRole('dialog', { name: 'Who would you like?' })
  await expect(wall.getByText('Best at Haircut, Hair colour')).toBeVisible()
  await expect(wall.getByText('Most free times')).toBeVisible()
  await wall.getByRole('button', { name: 'Barber 21' }).click()
  await expect(wall).toHaveCount(0)
  const picked = who(page).getByRole('button', { name: 'Barber 21' })
  await expect(picked).toHaveAttribute('aria-pressed', 'true')
  await expect(picked).toBeInViewport()
})

test('the salon changed the barber: keep him', async ({ page, context, api }) => {
  await withThree(context, api)
  const tomorrow = addDays(todayIst(), 1)
  const mine = { ...api.makeBooking('b1', ['v1'], istInstant(tomorrow, '15:45')), requestedBarber: { id: 'r1', name: 'Ravi', photoUrl: null } }
  api.bookings.push(mine)
  api.reassign('b1', 'r2')
  // Seen on Home and in My bookings too, for someone without notifications
  await page.goto('/')
  await expect(page.getByText('Imran will serve you now, at the same time. The salon changed it.')).toBeVisible()
  await page.goto('/notifications')
  await page.getByText('Your barber changed').click() // the backend's own title
  await expect(page.getByRole('heading', { name: 'Imran will serve you now, at the same time. The salon changed it.' })).toBeVisible()
  await expect(page.getByText('You chose Ravi.')).toBeVisible()
  await expect(page.getByText("If you don't answer, it stays with Imran.")).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cancel booking' })).toHaveCount(0)   // asked once, in the card

  // Given on once more while the card is open: they never agree to someone they didn't see
  api.reassign('b1', 'r3')
  await page.getByRole('button', { name: 'Keep it with Imran' }).click()
  await expect(page.getByText('The salon changed who will serve you again. See who it is now.')).toBeVisible()
  await expect(page.getByRole('heading', { name: /^వెంకట.* will serve you now, at the same time\. The salon changed it again\./ })).toBeVisible()
  await page.getByRole('button', { name: /^Keep it with వెంకట/ }).click()
  await expect(page.getByText(/^Done. See you with వెంకట/)).toBeVisible()
  await expect(page.getByText(/^With వెంకట/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Move to another time' })).toBeVisible()
  expect(posted(api, '/keep-barber')).toEqual([{ barberId: 'r2', person: 1 }, { barberId: 'r3', person: 1 }])
})

test('the salon changed the barber: another time with the one they chose, his same time included', async ({ page, context, api }) => {
  await withThree(context, api)
  api.barbers[0].busyAt = ['13:00']
  const tomorrow = addDays(todayIst(), 1)
  api.bookings.push({ ...api.makeBooking('b1', ['v1'], istInstant(tomorrow, '15:45')), requestedBarber: { id: 'r1', name: 'Ravi', photoUrl: null } })
  api.reassign('b1', 'r2')
  await page.goto('/bookings/b1')
  await page.getByRole('button', { name: 'Another time with Ravi' }).click()
  await expect(who(page).getByRole('button', { name: /^Ravi/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(time(page, '1:00 PM')).toHaveCount(0)
  // With Ravi the booking's own time is a move; with the one it has now it isn't
  await expect(time(page, '3:45 PM')).toBeVisible()
  await who(page).getByRole('button', { name: /^Imran/ }).click()
  await expect(time(page, '1:00 PM')).toBeVisible()
  await expect(time(page, '3:45 PM')).toHaveCount(0)
  await who(page).getByRole('button', { name: /^Ravi/ }).click()
  await time(page, '5:15 PM').click()
  await page.getByRole('button', { name: 'Move to 5:15 PM' }).click()
  await expect(page).toHaveURL(/\/bookings\/b1$/)
  await expect(page.getByText('With Ravi')).toBeVisible()
  expect(posted(api, '/reschedule')).toEqual([{ startAt: istInstant(tomorrow, '17:15'), staffId: 'r1', person: 1, byName: true, expectedPricePaise: 20000 }])
})

test('the salon changed the barber: cancelling there never counts as late, also in the last hour, when it can not be moved', async ({ page, context, api }) => {
  await withThree(context, api)
  api.bookings.push({ ...api.makeBooking('b1', ['v1'], new Date(Date.now() + 40 * 60_000 + 30_000).toISOString(), new Date(Date.now() - 5 * 3600_000).toISOString()), requestedBarber: { id: 'r1', name: 'Ravi', photoUrl: null } })
  api.reassign('b1', 'r2')
  await page.goto('/bookings/b1')
  await expect(page.getByText(/Your visit is in 4[01] minutes, so it can't be moved now/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Another time with Ravi' })).toHaveCount(0)
  await page.getByRole('button', { name: "Cancel (this won't count as a late cancel)" }).click()
  await expect(page.getByText(/counts as a late cancel/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Yes, cancel it' }).click()
  await expect(page.getByText('Cancelled.', { exact: true })).toBeVisible()
})

test('book again brings the same barber; gone since, it says so', async ({ page, context, api }) => {
  await withThree(context, api)
  const past = { ...api.completedVisit('b1'), requestedBarber: { id: 'r1', name: 'Ravi', photoUrl: null } }
  api.bookings = [past]
  await page.goto('/')
  await page.getByRole('link', { name: 'Book now' }).click()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await expect(who(page).getByRole('button', { name: /^Ravi/ })).toHaveAttribute('aria-pressed', 'true')
  api.barbers[0].off = true
  await page.goto('/')
  await page.getByRole('link', { name: 'Book now' }).click()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await expect(page.getByText("Ravi isn't taking bookings here any more. We chose 'Anyone' for you.")).toBeVisible()
})

/**
 * How many rows of times are whole above the footer, before any scrolling: two, and one at least with what the colours mean in
 * between in Telugu (CI's own Telugu font is wider than a phone's) and at 130% in every language (there the colours' line stands under the times).
 */
const rowsShown = (page: Page, slot: RegExp) => page.evaluate((source) => {
  window.scrollTo(0, 0)
  const floor = document.querySelector('.sticky.bottom-0')!.getBoundingClientRect().top
  const tops = [...document.querySelectorAll('button')].filter((b) => new RegExp(source).test(b.textContent ?? '') && b.getBoundingClientRect().bottom <= floor)
  return new Set(tops.map((b) => Math.round(b.getBoundingClientRect().top))).size
}, slot.source)

for (const [lang, zoom, rows] of [['en', 100, 2], ['hi', 100, 2], ['te', 100, 1], ['hi', 130, 1], ['te', 130, 1], ['ta', 130, 1], ['kn', 130, 1], ['mr', 130, 1], ['en', 130, 1]] as const) {
  test(`${lang} at ${zoom}% on a 360x640 phone: the times still show under the barbers, and no name is cut`, async ({ page, context, api }) => {
    await page.setViewportSize({ width: 360, height: 640 })
    await withThree(context, api)
    await context.addInitScript(([l, z]) => {
      localStorage.setItem('language', l as string)
      document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${z}%` })
    }, [lang, zoom] as const)
    // A usual morning, as full of times as a real salon's
    api.extraTimes = ['10:15', '10:30', '10:45', '11:00', '11:15'].map((t) => ({ date: addDays(todayIst(), 1), time: t }))
    await page.goto('/salons/s1?services=v1,v2')
    await page.getByRole('button', { name: words(lang, 'salon').pickTime }).click()
    await page.getByRole('button', { name: new RegExp(`^${words(lang, 'misc').dayTomorrow}`) }).click()
    // The first visit's pointer, once read
    await page.getByRole('button', { name: words(lang, 'guide').gotIt }).click()
    const group = page.getByRole('group', { name: words(lang, 'barber').title })
    await expect(group.getByRole('button', { name: words(lang, 'barber').any })).toBeVisible()
    await expect(page.getByRole('button', { name: /^10:00 AM/ })).toBeVisible()
    expect(await rowsShown(page, /^1?\d:\d\d\s[AP]M/)).toBeGreaterThanOrEqual(rows)
    // The days are always whole on the first view
    await expect(page.getByRole('button', { name: new RegExp(`^${words(lang, 'misc').dayTomorrow}`) })).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
    // Names wrap, never cut
    // A face is never cut: the whole photo is inside its box, whatever its shape
    const faces = await group.evaluate((g) => [...g.querySelectorAll('img[data-face]')].map((i) => getComputedStyle(i).objectFit))
    expect(new Set(faces)).toEqual(new Set(['contain']))
    const cut = await group.evaluate((g) => [...g.querySelectorAll('button span.font-semibold')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent))
    expect(cut).toEqual([])
  })
}
