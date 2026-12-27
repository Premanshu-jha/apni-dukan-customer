import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, languageKept, signedIn, test } from './helpers'

/**
 * A walk-in's link (clozest.in/?from=<salon code>): the Play Store app keeps the code (from Play's install referrer, or
 * the link opened in the app) and opens that salon once the person is signed in and set up. The e2e tests run the
 * website, where neither the referrer nor App Links exist, so the code is put on the phone as the app keeps it
 * (lib/fromSalon.ts keepFromSalon); reading it is proven by unit tests (fromSalon, NativeBridge) and ReferrerCodeTest.
 * Scenarios W1–W19.
 */

/** The code as the app keeps it after reading the install referrer (a day). */
async function keptFromInstall(context: import('@playwright/test').BrowserContext, code: string) {
  await context.addInitScript((c) => {
    if (localStorage.getItem('e2e.fromSeeded')) return
    localStorage.setItem('e2e.fromSeeded', '1')
    localStorage.setItem('ad.fromSalon', JSON.stringify({ code: c, until: Date.now() + 24 * 3600_000 }))
  }, code)
}

test('a new phone: the language, sign-in and sign-up first (the app closed in between), then that salon opens', async ({ page, context, api }) => {
  await keptFromInstall(context, '1042')
  await page.goto('/signin')
  await expect(page).toHaveURL(/\/language$/)
  await page.getByRole('button', { name: 'English' }).click()
  await expect(page).toHaveURL(/\/signin$/)
  // The app killed and opened again: the code is still on the phone
  await page.reload()
  await page.getByLabel('Mobile number').fill('+91 98480 12345')
  await page.getByRole('button', { name: 'Send code' }).click()
  await page.getByLabel('Code').fill('123456')
  await expect(page).toHaveURL(/\/welcome\/agree$/)
  expect(api.byCodeAsked).toEqual([])   // nothing looked up before they are set up
  await page.getByRole('checkbox', { name: /I am 18 or older/ }).check()
  await page.getByRole('button', { name: 'Agree and continue' }).click()
  await page.reload()   // closed again mid sign-up
  await page.getByLabel('Your name').fill('Riya Sharma')
  await page.getByRole('button', { name: 'Done' }).click()

  await expect(page).toHaveURL(/\/salons\/s1$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Shine Unisex Salon' })).toBeVisible()
  expect(api.byCodeAsked).toEqual(['1042'])
  // Opened once: Back goes Home, and Home doesn't open it again
  await page.goBack()
  await expect(page).toHaveURL(/\/$/)
  await page.reload()
  await expect(page).toHaveURL(/\/$/)
  expect(api.byCodeAsked).toEqual(['1042'])
  // The code went nowhere but the look-up
  const leaked = api.calls.filter((c) => !c.path.endsWith('/by-code/1042') && (c.path.includes('1042') || JSON.stringify(c.body ?? '').includes('1042')))
  expect(leaked).toEqual([])
})

test('already signed in: Home opens that salon at once', async ({ page, context, api }) => {
  await signedIn(context, api)
  await keptFromInstall(context, '1042')
  await page.goto('/')
  await expect(page).toHaveURL(/\/salons\/s1$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Shine Unisex Salon' })).toBeVisible()
})

test('a code no salon has: Home says so in one line, and it is forgotten', async ({ page, context, api }) => {
  await signedIn(context, api)
  await keptFromInstall(context, '9999')
  await page.goto('/')
  await expect.poll(() => api.byCodeAsked).toEqual(['9999'])
  await expect(page).toHaveURL(/\/$/)
  // Ananya's review: never a link that silently does nothing
  await expect(page.getByText("We couldn't find that salon.")).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('ad.fromSalon'))).toBeNull()
  await page.reload()
  await expect(page.getByText("We couldn't find that salon.")).toHaveCount(0)
})

for (const lang of ['en', 'hi', 'te']) {
  test(`a code no salon has, at 360 px with 130% text in ${lang}: the line fits`, async ({ page, context, api }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await context.addInitScript((l) => {
      localStorage.setItem('language', l)
      document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '130%' })
    }, lang)
    await signedIn(context, api)
    await keptFromInstall(context, '9999')
    await page.goto('/')
    await expect.poll(() => api.byCodeAsked).toEqual(['9999'])
    // The line in that language (Lakshmi's words since 18 Dec)
    const notFound = (JSON.parse(readFileSync(join(process.cwd(), 'src/i18n', lang, 'salon.json'), 'utf8')) as Record<string, string>).linkNotFound
    await expect(page.getByText(notFound)).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  })
}

test('the look-up fails (busy): Home as usual, and the salon opens the next time Home shows', async ({ page, context, api }) => {
  await signedIn(context, api)
  await keptFromInstall(context, '1042')
  api.failReads.push({ path: /\/salons\/by-code\//, times: 1 })
  await page.goto('/')
  await expect(page.getByRole('navigation')).toBeVisible()
  await expect(page).toHaveURL(/\/$/)
  await page.reload()
  await expect(page).toHaveURL(/\/salons\/s1$/)
})

test('a salon link they were going to wins; the walk-in salon waits for Home', async ({ page, context, api }) => {
  await languageKept(context)
  await keptFromInstall(context, '1187')
  await page.goto('/salons/s1')
  await expect(page).toHaveURL(/\/signin$/)
  api.user = { ...api.user, name: 'Riya Sharma', email: 'riya@example.com', emailVerified: true }
  await page.getByLabel('Mobile number').fill('+91 98480 12345')
  await page.getByRole('button', { name: 'Send code' }).click()
  await page.getByLabel('Code').fill('123456')
  await expect(page).toHaveURL(/\/salons\/s1$/)
  expect(api.byCodeAsked).toEqual([])
  await page.goto('/')
  await expect(page).toHaveURL(/\/salons\/s2$/)
})

test("installed from a salon's page that named a day: that salon opens on Pick a time for that day", async ({ page, context, api }) => {
  // What the app keeps after reading from=1042&day= out of the install referrer
  const day = [2, 3].map((n) => new Date(Date.now() + 19_800_000 + n * 86_400_000).toISOString().slice(0, 10)).find((d) => new Date(`${d}T00:00:00Z`).getUTCDay() !== 0)!
  await signedIn(context, api)
  await context.addInitScript((d) => {
    if (localStorage.getItem('e2e.fromSeeded')) return
    localStorage.setItem('e2e.fromSeeded', '1')
    localStorage.setItem('ad.fromSalon', JSON.stringify({ code: '1042', until: Date.now() + 24 * 3600_000, day: d, installed: true }))
  }, day)
  await page.goto('/')
  await expect(page).toHaveURL(/\/salons\/s1\/book$/)
  await expect(page.getByRole('button', { name: /10:00 AM/ }).first()).toBeVisible()
  // Back goes to the salon's page
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page).toHaveURL(/\/salons\/s1$/)
})

test("the thank-you message's link code opens that salon, as its number does", async ({ page, context, api }) => {
  await signedIn(context, api)
  await keptFromInstall(context, '87v5vig')
  await page.goto('/')
  await expect(page).toHaveURL(/\/salons\/s1$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Shine Unisex Salon' })).toBeVisible()
  expect(api.byCodeAsked).toEqual(['87v5vig'])
  await page.goBack()
  await expect(page).toHaveURL(/\/$/)
})
