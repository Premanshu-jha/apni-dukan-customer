import { expect, signedIn, test } from './helpers'

// A salon's "free times" link: /salons/<id>?day=. The mock's salon takes Monday to Saturday
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const today = () => new Date(Date.now() + 19_800_000).toISOString().slice(0, 10)
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay()
/** The next open day from two days ahead. */
const openDay = () => [2, 3].map((n) => addDays(today(), n)).find((d) => weekday(d) !== 0)!
const long = (date: string) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`)).replace(/^(\w+) /, '$1, ')

test("a free-times link opens Pick a time on its day, and Back goes to the salon's page", async ({ page, context, api }) => {
  await signedIn(context, api)
  const day = openDay()
  await page.goto(`/salons/s1?day=${day}`)
  await expect(page).toHaveURL(/\/salons\/s1\/book$/)
  await expect(page.getByText(`Free times on ${long(day)}`)).toBeAttached()
  await expect(page.getByText('Change service')).toBeVisible()
  await expect(page.getByRole('link', { name: /Shine Unisex Salon/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /10:00 AM/ }).first()).toBeVisible()
  expect(api.calls.some((c) => c.path.includes('/availability'))).toBe(true)
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page).toHaveURL(/\/salons\/s1$/)
})

test('nothing free on the day: said, with the first free time one tap away', async ({ page, context, api }) => {
  await signedIn(context, api)
  const day = openDay()
  api.noTimesOn.add(day)
  await page.goto(`/salons/s1?day=${day}`)
  await expect(page.getByText(new RegExp(`^No free times left for .+ on ${long(day)}$`))).toBeVisible()
  await expect(page.getByText(/^The first free time is (today|tomorrow), at /)).toBeVisible()
  await page.getByRole('button', { name: /^See (today|tomorrow)'s free times$/ }).click()
  await expect(page.getByText('Choose a time.', { exact: true })).toBeVisible()
})

test('a day that is over opens on today, and says so', async ({ page, context, api }) => {
  await signedIn(context, api)
  const over = addDays(today(), -3)
  await page.goto(`/salons/s1?day=${over}`)
  await expect(page).toHaveURL(/\/salons\/s1\/book$/)
  await expect(page.getByText(new RegExp(`${long(over)} is over|is full: showing`))).toBeVisible()
})

test('a closed day, and a salon that paused bookings', async ({ page, context, api }) => {
  await signedIn(context, api)
  const day = openDay()
  api.closedDates = [day]
  await page.goto(`/salons/s1?day=${day}`)
  await expect(page.getByText(`The salon is closed on ${long(day)}`)).toBeVisible()
  api.closedDates = []
  api.salonPausedUntil = new Date(Date.now() + 3 * 3600_000).toISOString()
  await page.goto(`/salons/s1?day=${day}`)
  await expect(page.getByText(/^This salon isn't taking bookings until /)).toBeVisible()
  await page.getByRole('button', { name: 'See the salon' }).click()
  await expect(page).toHaveURL(/\/salons\/s1$/)
})

test('signed out: the day is kept through sign-in', async ({ page }) => {
  const day = openDay()
  await page.goto(`/salons/s1?day=${day}`)
  await expect(page).toHaveURL(/\/(language|signin)/)
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).toContain(`day=${day}`)
})

test('a day that is not a date is dropped: the salon page', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/salons/s1?day=tomorrow')
  await expect(page).toHaveURL(/\/salons\/s1$/)
  await expect(page.getByLabel(/Haircut/)).toBeVisible()
})

test('a free-times link with two people: who to see is offered, and after the email check the picked time is still selected', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.user = { ...api.user, email: null, emailVerified: false }
  api.barbers = [{ id: 'r1', name: 'Ravi', photoUrl: null }, { id: 'r2', name: 'Imran', photoUrl: null }]
  const session = api.savedSession()
  await context.addInitScript((s) => {
    if (localStorage.getItem('e2e.pending')) return
    localStorage.setItem('e2e.pending', '1')
    localStorage.setItem('ad.session', s)
  }, session)
  await page.goto(`/salons/s1?day=${openDay()}`)
  await expect(page.getByText('With anyone')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Choose a person' })).toBeVisible()
  await page.getByRole('button', { name: /^11:30 AM to / }).click()
  await page.getByRole('button', { name: /^Continue with 11:30 AM/ }).click()
  await expect(page).toHaveURL(/\/verify-email$/)
  await page.getByLabel('Email', { exact: true }).fill('riya@example.com')
  await page.getByRole('button', { name: 'Send code' }).click()
  await page.getByLabel('Code').fill('654321')
  await expect(page).toHaveURL(/\/salons\/s1\/confirm$/)
  await expect(page.getByText(/11:30\sAM/).first()).toBeVisible()
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByRole('button', { name: /^11:30 AM to / })).toHaveAttribute('aria-pressed', 'true')
})
