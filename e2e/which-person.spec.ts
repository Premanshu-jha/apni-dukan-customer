import type { BrowserContext, Page } from '@playwright/test'
import { API, addDays, istInstant, todayIst, type MockApi, type MockBarber } from './mockApi'
import { expect, signedIn, test } from './helpers'

/** Sneha's check of "Which person", 27 December 2026 (P1 to P5 and the breaks no test saw), and W1: `byName` and `unchanged`. */

const RAVI: MockBarber = { id: 'r1', name: 'Ravi', photoUrl: null }
const LAKSHMI: MockBarber = { id: 'r2', name: 'Lakshmi', photoUrl: null, woman: true }
const FATIMA: MockBarber = { id: 'r3', name: 'Fatima', photoUrl: null, woman: true }
const her = { id: 'r2', name: 'Lakshmi', photoUrl: null }
const tomorrow = () => addDays(todayIst(), 1)
const at = (time: string) => istInstant(tomorrow(), time)
const sent = (api: MockApi) => api.calls.filter((c) => c.path.endsWith('/reschedule')).map((c) => c.body)
const who = (page: Page) => page.getByRole('group', { name: 'Who would you like?' })
const person = (page: Page, name: RegExp) => who(page).getByRole('button', { name })
const time = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}`) })
const booked = (api: MockApi) => api.calls.filter((c) => c.method === 'POST' && c.path.endsWith('/bookings'))

/** She has Lakshmi booked tomorrow at 5:15 PM. */
function withLakshmi(api: MockApi, woman = true) {
  api.barbers = [{ ...RAVI }, { ...LAKSHMI, woman }, { ...FATIMA }]
  api.bookings.push({ ...api.makeBooking('b1', ['v1'], at('17:15')), barber: her, requestedBarber: her, choseWoman: woman })
}
async function move(page: Page, to: string) {
  await time(page, to).click()
  await page.getByRole('button', { name: `Move to ${to}` }).click()
}
/** As far as Pick a time, for a haircut. */
async function pickATime(page: Page) {
  await page.goto('/salons/s1')
  await page.getByRole('checkbox', { name: /Haircut/ }).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
}
/** The home list's "Women staff" is on. */
async function womenStaff(context: BrowserContext) {
  await context.addInitScript(() => sessionStorage.setItem('ad.salonFilters', JSON.stringify({ category: 'ALL', women: true })))
}
/** Confirm is open with Lakshmi at 6:30 PM, and at that moment her place becomes Raju's: Book now is refused. */
async function refusedAtConfirm(page: Page, api: MockApi, meanwhile: () => void = () => {}) {
  await person(page, /Lakshmi/).click()
  await time(page, '6:30 PM').click()
  await page.getByRole('button', { name: /Continue with/ }).click()
  await expect(page.getByRole('button', { name: 'Book now' })).toBeEnabled()
  await page.waitForLoadState('networkidle')
  api.newPerson('r2', 'Raju', false)
  meanwhile()
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page.getByText(/^Lakshmi can't be booked here any more\. Raju is there now\./)).toBeVisible()
  expect(api.bookings).toHaveLength(0)
}

// ---------- W1 ----------

test('W1: a tap on somebody the salon once gave the booking to, at the same time, counts although no question is open', async ({ page, context, api }) => {
  await signedIn(context, api)
  withLakshmi(api)
  api.reassign('b1', 'r1')
  api.reassign('b1', 'r2')
  await page.goto('/bookings/b1/move')
  await person(page, /Ravi/).click()
  await move(page, '5:15 PM')
  await expect(page.getByText(/^Moved to /)).toBeVisible()
  expect(sent(api)).toEqual([expect.objectContaining({ staffId: 'r1', person: 1, byName: true })])
  expect(api.booking('b1')).toMatchObject({ barber: { id: 'r1' }, requestedBarber: { id: 'r1' } })
})

test('W1: whoever stands there already is her own choice once she taps the name, and the picked time stays', async ({ page, context, api }) => {
  await signedIn(context, api)
  withLakshmi(api)
  await page.goto('/bookings/b1/move')
  await expect(person(page, /Lakshmi/)).toHaveAttribute('aria-pressed', 'true')
  await time(page, '6:30 PM').click()
  await person(page, /Lakshmi/).click()
  await page.getByRole('button', { name: 'Move to 6:30 PM' }).click()
  await expect(page.getByText(/^Moved to /)).toBeVisible()
  expect(sent(api)).toEqual([expect.objectContaining({ staffId: 'r2', byName: true })])
})

test('W1: the earlier time’s button with a name on it is a tap on that name, also when no question is open', async ({ page, context, api }) => {
  await signedIn(context, api)
  withLakshmi(api)
  await page.goto(`/bookings/b1?earlier=${at('11:30')}&with=r2&person=1`)
  await page.getByRole('button', { name: 'Move to 11:30 AM with Lakshmi' }).click()
  await expect(page.getByText(/^Moved to /)).toBeVisible()
  expect(sent(api)).toEqual([{ startAt: at('11:30'), staffId: 'r2', person: 1, byName: true }])
})

test('W1: a woman the app chose in her place, and "Anyone", are never sent as a tap on a name', async ({ page, context, api }) => {
  await signedIn(context, api)
  withLakshmi(api)
  api.barbers[1].off = true
  await page.goto('/bookings/b1/move')
  await expect(person(page, /Fatima/)).toHaveAttribute('aria-pressed', 'true')
  await move(page, '6:30 PM')
  await expect(page.getByText(/^Moved to /)).toBeVisible()
  await page.goto('/bookings/b1/move')
  await person(page, /^Anyone/).click()
  await move(page, '11:30 AM')
  await expect(page.getByText(/^Moved to /)).toBeVisible()
  expect(sent(api)).toHaveLength(2)
  for (const body of sent(api)) expect(body).not.toHaveProperty('byName')
})

test('W1: the server says that nothing changed: never "Moved", the booking is as it was', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], at('17:15')))
  await page.goto('/bookings/b1/move')
  await time(page, '6:30 PM').click()
  // Moved to that very time on another phone a moment ago
  Object.assign(api.booking('b1')!, api.makeBooking('b1', ['v1'], at('18:30')))
  await page.getByRole('button', { name: 'Move to 6:30 PM' }).click()
  const said = page.getByRole('status').filter({ hasText: /^Your booking is as it was: .*6:30\sPM\.$/ }).first()
  await expect(said).toBeVisible()
  await expect(said).toBeFocused()
  await expect(page.getByText(/^Moved to /)).toHaveCount(0)
})

/** The answer of the next move is lost, and the booking can't be read any more; `again`: answers of moves come back. */
async function bothLost(context: BrowserContext, api: MockApi) {
  api.loseAnswers = /reschedule/
  await context.route(/\/api\/v1\/bookings\/b1$/, (r) => r.abort())
  return () => { api.loseAnswers = null }
}
const UNKNOWN = "No answer came back, so we don't know if it went through."

for (const from of ['Move', 'the earlier time'])
  test(`W1: ${from}: the first try moved it but its answer and the reading after it were lost; tapped again it says "Moved"`, async ({ page, context, api }) => {
    await signedIn(context, api)
    withLakshmi(api)
    const go = page.getByRole('button', { name: /^Move to 11:30 AM/ })
    if (from === 'Move') {
      await page.goto('/bookings/b1/move')
      await time(page, '11:30 AM').click()
    } else await page.goto(`/bookings/b1?earlier=${at('11:30')}&with=r2&person=1`)
    await expect(go).toBeVisible()
    const again = await bothLost(context, api)
    await go.click()
    await expect(page.getByText(UNKNOWN)).toBeVisible()
    expect(api.booking('b1')).toMatchObject({ startsAt: at('11:30') })
    again()
    await go.click()
    await expect(page.getByText(/^Moved to .*11:30\sAM/)).toBeVisible()
    await expect(page.getByText(/as it was/)).toHaveCount(0)
    expect(sent(api)).toHaveLength(2)
  })

test('W1: the first try never arrived, and the booking was read after it: moved on another phone since, it is as it was', async ({ page, context, api }) => {
  await signedIn(context, api)
  withLakshmi(api)
  await page.goto('/bookings/b1/move')
  await time(page, '6:30 PM').click()
  const post = /\/reschedule$/
  await context.route(post, (r) => r.abort('connectionreset'))
  await page.getByRole('button', { name: 'Move to 6:30 PM' }).click()
  await expect(page.getByText(UNKNOWN)).toBeVisible()
  await page.waitForLoadState('networkidle')
  await context.unroute(post)
  Object.assign(api.booking('b1')!, { startsAt: at('18:30'), endsAt: at('19:00') })
  await page.getByRole('button', { name: 'Move to 6:30 PM' }).click()
  await expect(page.getByText(/^Your booking is as it was: .*6:30\sPM/).first()).toBeVisible()
  await expect(page.getByText(/^Moved to /)).toHaveCount(0)
})

test('W1: the earlier time’s button, and it was moved there on another phone a moment ago: as it was', async ({ page, context, api }) => {
  await signedIn(context, api)
  withLakshmi(api)
  await page.goto(`/bookings/b1?earlier=${at('11:30')}&with=r2&person=1`)
  const go = page.getByRole('button', { name: 'Move to 11:30 AM with Lakshmi' })
  await expect(go).toBeVisible()
  Object.assign(api.booking('b1')!, { startsAt: at('11:30'), endsAt: at('12:00') })
  await go.click()
  await expect(page.getByText(/^Your booking is as it was: .*11:30\sAM/).first()).toBeVisible()
  await expect(page.getByText(/^Moved to /)).toHaveCount(0)
})

test('W1: "Another time with Lakshmi" is a tap on her name', async ({ page, context, api }) => {
  await signedIn(context, api)
  withLakshmi(api)
  api.reassign('b1', 'r1')
  await page.goto('/bookings/b1')
  await page.getByRole('button', { name: 'Another time with Lakshmi' }).click()
  await expect(person(page, /Lakshmi/)).toHaveAttribute('aria-pressed', 'true')
  await move(page, '6:30 PM')
  await expect(page.getByText(/^Moved to /)).toBeVisible()
  expect(sent(api)).toEqual([expect.objectContaining({ staffId: 'r2', person: 1, byName: true })])
})

test('the fake as the server: Raju on Lakshmi’s place, sent with his number but without a tap on his name, is no choice of hers', async ({ page, context, api }) => {
  await signedIn(context, api)
  withLakshmi(api, false)
  api.reassign('b1', 'r1')
  api.newPerson('r2', 'Raju', false)
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  // The app's own sign-in
  const signIn = api.calls.filter((c) => c.auth).at(-1)!.auth!
  const post = (body: object) => page.evaluate(async ([url, auth, json]) => {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: auth }, body: json })
    return r.status
  }, [`${API}/api/v1/bookings/b1/reschedule`, signIn, JSON.stringify(body)] as const)
  expect(await post({ startAt: at('18:30'), staffId: 'r2', person: 2 })).toBe(200)
  expect(api.booking('b1')).toMatchObject({ requestedBarber: { name: 'Lakshmi' }, barberChanged: true })
  expect(await post({ startAt: at('11:30'), staffId: 'r2', person: 2, byName: true })).toBe(200)
  expect(api.booking('b1')).toMatchObject({ barber: { id: 'r2' }, requestedBarber: { name: 'Raju' }, barberChanged: false })
})

// ---------- P1: a corrected name keeps her tap ----------

for (const [why, tapped, id, right] of [
  ['the person the salon gave it to', /Ravi/, 'r1', 'Ravi Kumar'],
  ['the new person on the old place', /Raju/, 'r2', 'Raju Rao'],
] as const)
  test(`P1: ${why}, tapped, then the name is put right: still her choice`, async ({ page, context, api }) => {
    await signedIn(context, api)
    withLakshmi(api)
    api.reassign('b1', 'r1')
    if (id === 'r2') {
      api.barbers = api.barbers.filter((b) => b.id !== 'r3')
      api.newPerson('r2', 'Raju', false)
    }
    await page.goto('/bookings/b1/move')
    await person(page, tapped).click()
    await expect(person(page, tapped)).toHaveAttribute('aria-pressed', 'true')
    const him = api.barbers.find((b) => b.id === id)!
    him.name = right
    const b = api.booking('b1')!
    if ((b.barber as { id: string }).id === id) b.barber = { ...(b.barber as object), name: right }
    await page.clock.install()
    await page.clock.fastForward(6 * 60_000)
    await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); window.dispatchEvent(new Event('focus')) })
    await expect(person(page, new RegExp(right))).toHaveAttribute('aria-pressed', 'true')
    await move(page, '6:30 PM')
    await expect(page.getByText(/^Moved to /)).toBeVisible()
    expect(sent(api)).toEqual([expect.objectContaining({ staffId: id, byName: true })])
    expect(api.booking('b1')).toMatchObject({ barber: { id }, barberChanged: false })
  })

// ---------- P2: refused, and who works there can't be read again ----------

for (const others of [true, false])
  test(`P2: Move refused, the only woman is gone, the list can't be read again (${others ? 'others work there' : 'nobody else does'}): said, Try again, never chosen again`, async ({ page, context, api }) => {
    await signedIn(context, api)
    withLakshmi(api)
    api.barbers = others ? [{ ...RAVI }, { ...FATIMA }] : [{ ...FATIMA }]
    await page.goto('/bookings/b1/move')
    await expect(person(page, /Fatima/)).toHaveAttribute('aria-pressed', 'true')
    await time(page, '6:30 PM').click()
    api.newPerson('r3', 'Suresh', false)
    api.barberListsLeft = 0
    await page.getByRole('button', { name: 'Move to 6:30 PM' }).click()
    await expect(page.getByText("Fatima can't be booked here any more. Suresh is there now.", { exact: true })).toBeVisible()
    await expect(page.getByText(/^We couldn't read who works here\./)).toBeVisible()
    await expect(page.getByText(/We chose Fatima/)).toHaveCount(0)
    await expect(person(page, /Fatima/)).toHaveCount(0)
    await expect(who(page).locator('[aria-pressed="true"]')).toHaveCount(0)
    // Not read: nothing is claimed about the women there
    await expect(page.getByText(/hasn't told us/)).toHaveCount(0)
    expect(sent(api)).toHaveLength(1)
    api.barberListsLeft = 9
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(person(page, /Suresh/)).toHaveAttribute('aria-pressed', 'false')
    await expect(page.getByText(/^We couldn't read who works here\./)).toHaveCount(0)
  })

test('P2: Pick a time with "Women staff" on, refused at Book now, the list can’t be read again: the same', async ({ page, context, api }) => {
  await signedIn(context, api)
  await womenStaff(context)
  api.barbers = [{ ...RAVI }, { ...LAKSHMI }]
  await pickATime(page)
  await refusedAtConfirm(page, api, () => { api.barberListsLeft = 0 })
  await expect(page.getByText(/^We couldn't read who works here\./)).toBeVisible()
  await expect(page.getByText(/We chose/)).toHaveCount(0)
  await expect(person(page, /Lakshmi/)).toHaveCount(0)
  await expect(who(page).locator('[aria-pressed="true"]')).toHaveCount(0)
  api.barberListsLeft = 9
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(person(page, /Raju/)).toBeVisible()
})

// ---------- P3: her time stays ----------

for (const free of [true, false])
  test(`P3: refused at Book now: the time she had ${free ? 'stays with Ravi, who is free then' : 'goes with Ravi, who isn’t free then, and nobody "took" it'}`, async ({ page, context, api }) => {
    await signedIn(context, api)
    api.barbers = [{ ...RAVI, busyAt: free ? [] : ['18:30'] }, { ...LAKSHMI, woman: false }]
    await pickATime(page)
    await refusedAtConfirm(page, api)
    await person(page, /Ravi/).click()
    if (free) {
      await expect(time(page, '6:30 PM')).toHaveAttribute('aria-pressed', 'true')
      await page.getByRole('button', { name: /Continue with .*6:30/ }).click()
      await page.getByRole('button', { name: 'Book now' }).click()
      await expect(page.getByText("You're booked!")).toBeVisible()
      expect(booked(api).at(-1)!.body).toMatchObject({ staffId: 'r1' })
    } else {
      await expect(time(page, '11:30 AM')).toBeVisible()
      await expect(time(page, '6:30 PM')).toHaveCount(0)
      await expect(page.getByRole('button', { name: /Continue with/ })).toHaveCount(0)
      await expect(page.getByText(/isn't free any more/)).toHaveCount(0)
    }
  })

test('P3: Move refused: the time she had stays, and goes with whoever isn’t free then', async ({ page, context, api }) => {
  await signedIn(context, api)
  withLakshmi(api, false)
  api.barbers[0].busyAt = ['18:30']
  api.barbers[2].woman = false
  await page.goto('/bookings/b1/move')
  await time(page, '6:30 PM').click()
  api.newPerson('r2', 'Raju', false)
  await page.getByRole('button', { name: 'Move to 6:30 PM' }).click()
  await expect(page.getByText(/^Lakshmi can't be booked here any more/)).toBeVisible()
  await person(page, /Fatima/).click()
  await expect(page.getByRole('button', { name: 'Move to 6:30 PM' })).toBeVisible()
  await person(page, /Ravi/).click()
  await expect(time(page, '11:30 AM')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Move to/ })).toHaveCount(0)
})

// ---------- P4: opened again ----------

for (const again of ['loaded again', 'opened again from the salon'])
  test(`P4: Pick a time ${again} after the refusal says that "Anyone" is chosen now; after a tap it is over`, async ({ page, context, api }) => {
    await signedIn(context, api)
    api.barbers = [{ ...RAVI }, { ...LAKSHMI }]
    await pickATime(page)
    await refusedAtConfirm(page, api)
    const open = async () => {
      if (again === 'loaded again') await page.reload()
      else {
        await page.getByRole('button', { name: 'Back' }).click()
        await page.getByRole('button', { name: 'Pick a time' }).click()
      }
    }
    await open()
    await expect(page.getByText("You chose Lakshmi before. Now 'Anyone' is chosen.")).toBeVisible()
    await expect(person(page, /^Anyone/)).toHaveAttribute('aria-pressed', 'true')
    await expect(person(page, /^Anyone/)).toContainText('May be a man or a woman')
    await person(page, /Ravi/).click()
    await expect(page.getByText(/You chose Lakshmi before/)).toHaveCount(0)
    await open()
    await expect(person(page, /Ravi/)).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText(/Lakshmi/)).toHaveCount(0)
  })

for (const [lang, size] of ['en', 'hi', 'te', 'ta', 'kn', 'mr'].flatMap((l) => ['100%', '130%'].map((s) => [l, s])))
  test(`P4: ${lang} at ${size}, 360 x 640: "May be a man or a woman" under "Anyone" is whole`, async ({ page, context, api }) => {
    await page.setViewportSize({ width: 360, height: 640 })
    await signedIn(context, api)
    await womenStaff(context)
    api.user!.language = lang
    await context.addInitScript(([l, s]) => {
      localStorage.setItem('language', l)
      localStorage.setItem('ad.draft', JSON.stringify({ salonId: 's1', serviceIds: ['v1'], date: null, startAt: null, idempotencyKey: 'k' }))
      document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = s })
    }, [lang, size] as const)
    api.barbers = [{ ...RAVI }, { ...LAKSHMI }]
    await page.goto('/salons/s1/book')
    const note = page.locator('button[aria-pressed]', { has: page.locator('svg') }).filter({ hasNotText: /Ravi|Lakshmi/ }).locator('span.text-muted').first()
    await expect(note).toBeVisible()
    expect(await note.evaluate((el) => {
      const words = document.createRange()
      words.selectNodeContents(el)
      return words.getBoundingClientRect().right - el.closest('button')!.getBoundingClientRect().right
    })).toBeLessThanOrEqual(0)
  })

// ---------- P5: nobody left ----------

test('P5: nobody is left who does it: said on Pick a time, also after a reload, with other services and other salons', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.barbers = [{ ...RAVI, does: ['v2'] }, { ...LAKSHMI }]
  await pickATime(page)
  await refusedAtConfirm(page, api, () => { api.barbers[1].does = ['v2'] })
  for (let i = 0; i < 2; i++) {
    await expect(page.getByText('Nobody here does this service now')).toBeVisible()
    await expect(page.getByText("Choose who you'd like to see free times.")).toHaveCount(0)
    await expect(who(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Continue with/ })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Find another salon' })).toHaveAttribute('href', '/')
    if (i === 0) await page.reload()
  }
  await page.getByRole('link', { name: 'Change services' }).click()
  await expect(page).toHaveURL(/\/salons\/s1$/)
})

for (const woman of [true, false])
  test(`P5: Move, nobody is left who does it (${woman ? 'a woman was chosen' : 'any person asked for'}): said, with the way back to the booking`, async ({ page, context, api }) => {
    await signedIn(context, api)
    withLakshmi(api, woman)
    api.barbers = [{ ...RAVI, does: ['v2'] }, { ...LAKSHMI, woman }]
    await page.goto('/bookings/b1/move')
    await time(page, '6:30 PM').click()
    api.newPerson('r2', 'Raju', false)
    api.barbers[1].does = ['v2']
    await page.getByRole('button', { name: 'Move to 6:30 PM' }).click()
    await expect(page.getByText('Nobody here does this service now')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Find another salon' })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Move to/ })).toHaveCount(0)
    await page.getByRole('link', { name: 'Back to your booking' }).click()
    await expect(page).toHaveURL(/\/bookings\/b1$/)
  })

// ---------- the four breaks no test saw ----------

test('break: Confirm waits for the reading of who a woman’s profile is now', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.barbers = [{ ...RAVI }, { ...LAKSHMI }]
  await pickATime(page)
  await person(page, /Lakshmi/).click()
  await time(page, '6:30 PM').click()
  await page.waitForLoadState('networkidle')
  let answer = () => {}
  const held = new Promise<void>((done) => { answer = done })
  await context.route(/\/api\/v1\/salons\/s1\/barbers/, async (route) => {
    await held
    await route.fallback()
  })
  await page.getByRole('button', { name: /Continue with/ }).click()
  const book = page.getByRole('button', { name: 'Book now' })
  await expect(book).toHaveAttribute('aria-busy', 'true')
  await book.click({ force: true })
  await page.waitForTimeout(300)
  expect(booked(api)).toHaveLength(0)
  answer()
  await expect(book).not.toHaveAttribute('aria-busy', 'true')
  await book.click()
  await expect(page.getByText("You're booked!")).toBeVisible()
})

for (const woman of [true, false])
  test(`break: a salon with one person (${woman ? 'a woman' : 'not told of as one'}), who is somebody else now: shown to choose, not chosen`, async ({ page, context, api }) => {
    await signedIn(context, api)
    api.barbers = [{ ...LAKSHMI, woman }]
    if (woman) {
      await pickATime(page)
      await expect(person(page, /Lakshmi/)).toHaveAttribute('aria-pressed', 'true')
    } else {
      // Alone and no woman, she is chosen on the salon's page only
      await page.goto('/salons/s1')
      await page.getByRole('group', { name: 'Who works here' }).getByRole('button', { name: /Lakshmi/ }).click()
      await page.getByRole('button', { name: 'Book with Lakshmi' }).click()
      await page.getByRole('checkbox', { name: /Haircut/ }).check()
      await page.getByRole('button', { name: 'Pick a time' }).click()
    }
    await time(page, '6:30 PM').click()
    await page.getByRole('button', { name: /Continue with/ }).click()
    await page.waitForLoadState('networkidle')
    api.newPerson('r2', 'Raju', false)
    await page.getByRole('button', { name: 'Book now' }).click()
    await expect(person(page, /Raju/)).toHaveAttribute('aria-pressed', 'false')
    await expect(time(page, '6:30 PM')).toHaveCount(0)
    await person(page, /Raju/).click()
    await expect(time(page, '6:30 PM')).toHaveAttribute('aria-pressed', 'true')
  })

test('break: the answer of a move was lost, and somebody else is on that place by now: never "Moved"', async ({ page, context, api }) => {
  await signedIn(context, api)
  withLakshmi(api)
  await page.goto('/bookings/b1/move')
  await person(page, /Fatima/).click()
  await time(page, '6:30 PM').click()
  api.loseAnswers = /reschedule/
  await context.route(/\/api\/v1\/bookings\/b1$/, async (route) => {
    if (sent(api).length > 0 && api.barbers[2].name === 'Fatima') api.newPerson('r3', 'Suresh', false)
    await route.fallback()
  })
  await page.getByRole('button', { name: 'Move to 6:30 PM' }).click()
  await expect.poll(() => api.barbers[2].name).toBe('Suresh')
  await expect(page.getByText(/^Now: .*6:30\sPM/)).toBeVisible()
  await expect(page).toHaveURL(/\/move$/)
  await expect(page.getByText(/^Moved to /)).toHaveCount(0)
})

test('break: the salon’s page doesn’t say "With Lakshmi" once Raju is on that place, nor "With Raju"', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.barbers = [{ ...RAVI }, { ...LAKSHMI }]
  await page.goto('/salons/s1')
  await page.getByRole('group', { name: 'Who works here' }).getByRole('button', { name: /Lakshmi/ }).click()
  await page.getByRole('button', { name: 'Book with Lakshmi' }).click()
  const services = page.getByRole('region', { name: 'Services' })
  await expect(services.getByText('With Lakshmi')).toBeVisible()
  api.newPerson('r2', 'Raju', false)
  await page.reload()
  await expect(page.getByRole('group', { name: 'Who works here' }).getByRole('button', { name: /Raju/ })).toBeVisible()
  await expect(services.getByText(/^With /)).toHaveCount(0)
})
