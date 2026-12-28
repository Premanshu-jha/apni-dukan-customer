import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, languageKept, signedIn, test } from './helpers'
import { addDays, istInstant, todayIst } from './mockApi'

/** Deleting the account while online booking is paused for missed bookings (Sneha, F6; server c6f27188): told before, and it works. */
const LINE = /^Online booking stays paused for this number until 12.Jan, also with a new account\./
const asked = (calls: Array<{ method: string; path: string }>) => calls.filter((c) => c.path === '/api/v1/auth/me/delete' && c.method === 'GET').length

test('paused: until which day is said before the code and beside it, and the account is deleted', async ({ page, context, api }) => {
  await signedIn(context, api)
  await languageKept(context)
  // The end of 12 January in India: the moment itself is already the 13th
  api.blockedUntil = istInstant(addDays(todayIst(), 21), '00:00')
  await page.goto('/profile/delete')
  await expect(page.getByText(LINE)).toBeVisible()
  await page.getByRole('button', { name: /^Send code/ }).click()
  await expect(page.getByText(LINE)).toBeVisible()
  await page.locator('#delete-code').fill('123456')
  await page.getByRole('button', { name: 'Delete my account' }).click()
  await expect(page).toHaveURL(/\/signin/)
  expect(api.deleted).toBe(true)
})

test('not paused: nothing is said of a pause, and it is asked once', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/profile/delete')
  await expect(page.getByRole('button', { name: /^Send code/ })).toBeVisible()
  await expect.poll(() => asked(api.calls)).toBe(1)
  await expect(page.getByText(/stays paused/)).toHaveCount(0)
})

test('not read at first: asked again before the code goes out; never read: she can delete all the same', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.blockedUntil = istInstant(addDays(todayIst(), 21), '00:00')
  let fails = 1
  await context.route('**/api/v1/auth/me/delete', (route) => (route.request().method() === 'GET' && fails-- > 0 ? route.fulfill({ status: 500, headers: { 'Access-Control-Allow-Origin': '*' }, body: '{}' }) : route.fallback()))
  await page.goto('/profile/delete')
  await expect.poll(() => fails).toBe(0)
  await expect(page.getByText(LINE)).toHaveCount(0)
  await page.getByRole('button', { name: /^Send code/ }).click()
  await expect(page.getByText(LINE)).toBeVisible()
  await expect(page.locator('#delete-code')).toBeVisible()
  fails = 99
  await page.reload()
  await page.getByRole('button', { name: /^Send code/ }).click()
  await expect(page.locator('#delete-code')).toBeVisible()
})

test('in Telugu at 360 px and 130%: the whole line, nothing wider than the screen', async ({ page, context, api }) => {
  await signedIn(context, api)
  await context.addInitScript(() => localStorage.setItem('language', 'te'))
  await page.setViewportSize({ width: 360, height: 740 })
  api.blockedUntil = istInstant(addDays(todayIst(), 21), '00:00')
  await page.goto('/profile/delete')
  await page.locator('html').evaluate((el) => { el.style.fontSize = '130%' })
  const words = JSON.parse(readFileSync(join(process.cwd(), 'src/i18n/te/profile.json'), 'utf8')).deletePauseStays as string
  await expect(page.getByText(words.split('{day}')[1].trim(), { exact: false })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
})
