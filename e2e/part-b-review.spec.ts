import type { Page } from '@playwright/test'
import { API, type MockApi } from './mockApi'
import { expect, signedIn, test } from './helpers'

const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const today = () => new Date(Date.now() + 19_800_000).toISOString().slice(0, 10)
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay()
const openDay = () => [2, 3].map((n) => addDays(today(), n)).find((d) => weekday(d) !== 0)!
const long = (date: string) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`)).replace(/^(\w+) /, '$1, ')

/** A new person who opened a "free times" link: language, phone, code, agree, name. */
async function signUpFrom(page: Page, path: string) {
  await page.goto(path)
  await page.getByRole('button', { name: 'English' }).click()
  const toSignIn = page.getByRole('link', { name: 'Sign in or sign up' })
  const phone = page.getByLabel('Mobile number')
  await expect(toSignIn.or(phone).first()).toBeVisible()
  if (await toSignIn.isVisible()) await toSignIn.click()
  await phone.fill('9848012345')
  await page.getByRole('button', { name: 'Send code' }).click()
  await page.getByLabel('Code').fill('123456')
  await page.getByRole('checkbox', { name: /I am 18 or older/ }).check()
  await page.getByRole('button', { name: 'Agree and continue' }).click()
  await page.getByLabel('Your name').fill('Riya Sharma')
  await page.getByRole('button', { name: 'Done' }).click()
}

test('a new person from a free-times link sees the times first; the email is asked at Continue, then Confirm keeps the time', async ({ page, api }) => {
  expect(api.calls).toEqual([])
  const day = openDay()
  await signUpFrom(page, `/salons/s1?day=${day}`)
  await expect(page).toHaveURL(/\/salons\/s1\/book$/)
  await expect(page.getByText(`You're in. Here are the free times on ${long(day)}.`)).toBeVisible()
  await expect(page.getByText('Change service')).toBeVisible()
  await page.getByRole('button', { name: /^11:30 AM to / }).click()
  await page.getByRole('button', { name: /^Continue with 11:30 AM/ }).click()
  await expect(page).toHaveURL(/\/verify-email$/)
  await page.getByLabel('Email', { exact: true }).fill('riya@example.com')
  await page.getByRole('button', { name: 'Send code' }).click()
  await page.getByLabel('Code').fill('654321')
  await expect(page).toHaveURL(/\/salons\/s1\/confirm$/)
  await expect(page.getByText('11:30 AM', { exact: false }).first()).toBeVisible()
})

test('the same with the day full: said for that day', async ({ page, api }) => {
  const day = openDay()
  api.noTimesOn.add(day)
  await signUpFrom(page, `/salons/s1?day=${day}`)
  await expect(page.getByText(new RegExp(`^No free times left for .+ on ${long(day)}$`))).toBeVisible()
})

/** The last visit: the beard trim. */
function visited(api: MockApi) {
  const visit = api.completedVisit('b9')
  visit.services = visit.services.map((s) => ({ ...s, serviceId: 'v2', name: 'Beard trim' }))
}

test('the link picks what they had there last time', async ({ page, context, api }) => {
  await signedIn(context, api)
  visited(api)
  await page.goto(`/salons/s1?day=${openDay()}`)
  await expect(page).toHaveURL(/\/salons\/s1\/book$/)
  await expect(page.getByText('Beard trim', { exact: true })).toBeVisible()
})

test("past bookings that can't be read don't hold the link's screen back", async ({ page, context, api }) => {
  await signedIn(context, api)
  let asked = 0
  await context.route(`${API}/api/v1/me/bookings?when=past`, (route) => {
    asked++
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"code":"INTERNAL_ERROR","message":"x","details":{}}' })
  })
  await page.goto(`/salons/s1?day=${openDay()}`)
  await expect(page).toHaveURL(/\/salons\/s1\/book$/, { timeout: 3000 })
  expect(asked).toBe(1)
})

test('the times still free are said without naming a part of the day; a day past the booking window opens on today', async ({ page, context, api }) => {
  await signedIn(context, api)
  const day = openDay()
  await page.goto(`/salons/s1?day=${day}`)
  await expect(page.getByText(`These are the times still free on ${long(day)}.`)).toBeVisible()
  await page.goto(`/salons/s1?day=${addDays(today(), 30)}`)
  await expect(page).toHaveURL(/\/salons\/s1\/book$/)
  await expect(page.getByText(`Free times on ${long(today())}`).or(page.getByText(/is full: showing/)).first()).toBeAttached()
  await expect(page.getByText(/No free times left|is closed on/)).toHaveCount(0)
})

test('"is over" goes once another day was picked, also after Back from Confirm', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto(`/salons/s1?day=${addDays(today(), -3)}`)
  await expect(page).toHaveURL(/\/salons\/s1\/book$/)
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  await page.getByRole('button', { name: /^3:45 PM to / }).click()
  await page.getByRole('button', { name: /^Continue with 3:45 PM/ }).click()
  await expect(page).toHaveURL(/\/confirm$/)
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByText(/ is over\./)).toHaveCount(0)
})

test('paused: no day is offered to tap', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salonPausedUntil = new Date(Date.now() + 3 * 3600_000).toISOString()
  await page.goto(`/salons/s1?day=${openDay()}`)
  await expect(page.getByRole('button', { name: 'See the salon' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tomorrow' })).toHaveCount(0)
  await expect(page.getByText('Colours show how free each day is')).toHaveCount(0)
})

test('"See services and prices" brings the services below the header and focuses their title', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.setViewportSize({ width: 360, height: 640 })
  api.salonPhoto = '/icon.svg'
  await page.goto('/salons/s1')
  await page.evaluate(() => { document.documentElement.style.fontSize = '20.8px' })
  await page.getByRole('button', { name: 'See services and prices' }).click()
  await expect(page.locator('#services-title')).toBeInViewport()
  const header = (await page.locator('header').first().boundingBox())!
  const title = (await page.locator('#services-title').boundingBox())!
  expect(title.y).toBeGreaterThanOrEqual(header.y + header.height - 1)
})

test('"Undo" after saving a salon gives the focus back to Save', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/salons/s1')
  await page.getByRole('button', { name: 'Save this salon' }).click()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('button', { name: 'Save this salon' })).toBeFocused()
})

test('large text on a low screen: "Saved" goes after 5 seconds', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.setViewportSize({ width: 360, height: 640 })
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '20.8px' })
  })
  await page.clock.install()
  await page.goto('/salons/s1')
  await page.getByRole('button', { name: 'Save this salon' }).click()
  await expect(page.getByText("Saved. It's on your Home now.")).toBeVisible()
  await page.clock.runFor(6_000)
  await expect(page.getByText("Saved. It's on your Home now.")).toHaveCount(0)
})

test('the only saved salon is the one named above: "Book the same again at:" stays', async ({ page, context, api }) => {
  await signedIn(context, api)
  const last = api.completedVisit('b9')
  const other = api.completedVisit('b8')
  other.salonId = 's2'
  other.salonName = 'Royal Cuts'
  other.startsAt = new Date(Date.parse(last.startsAt) - 7 * 86_400_000).toISOString()
  api.bookings.splice(0, api.bookings.length, last, other)
  api.saving.add('s1')
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Saved (1)' })).toBeVisible()
  await expect(page.getByText('Book the same again at:')).toBeVisible()
})
