import type { Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { expect, languageKept, signedIn, test } from './helpers'
import { MockApi } from './mockApi'

/** An owner never finds out by accident that customers see his new number (backend 6f2e24eb, `customersSeePhone`). */
const SEEN = 'Customers will see your new number.'
const MAYBE = "For salon owners: if your salon's page shows the number you sign in with, customers will see the new one."
const WHERE = 'To show another one: in the Clozest Partner app, Salon → Number to call.'
const TITLE = 'Customers see your new number'
const ME = /\/auth\/me$/

async function change(page: Page, phone: string) {
  await page.getByLabel('New mobile number').fill(phone)
  await page.getByRole('button', { name: 'Send codes' }).click()
  await page.getByLabel('Code sent to the new number').fill('123456')
  await page.getByLabel(/Code sent to your email/).fill('654321')
  await page.getByRole('button', { name: 'Change number' }).click()
  await expect(page.getByText(/Your mobile number is now/)).toBeVisible()
}

test('Change number, customers see it: said with where to choose another, before any code; asked afresh, never taken from the session', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.customersSeePhone = true
  await page.goto('/profile/phone')
  await expect(page.getByText(SEEN)).toBeVisible()
  await expect(page.getByText(WHERE)).toBeVisible()
  expect(api.calls.filter((c) => c.method === 'GET' && ME.test(c.path)).length).toBeGreaterThan(0)
  expect(api.calls.filter((c) => /send-code$/.test(c.path))).toEqual([])
  await change(page, '9700000003')
  // Told before: not a second time
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('Change number, everybody else: nothing is said', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/profile/phone')
  await expect.poll(() => api.calls.filter((c) => c.method === 'GET' && ME.test(c.path)).length).toBeGreaterThan(0)
  // Looked for while the screen is open and has its answer: "Send codes" no longer waits
  await page.getByLabel('New mobile number').fill('9700000003')
  await expect(page.getByRole('button', { name: 'Send codes' })).toBeEnabled()
  await expect(page.getByRole('button', { name: 'Send codes' })).not.toHaveAttribute('aria-busy', 'true')
  await expect(page.getByText(/customers will see/i)).toHaveCount(0)
  await change(page, '9700000003')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('the answer is on its way: no code goes out before it', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.customersSeePhone = true
  let answer = () => {}
  const waits = new Promise<void>((done) => { answer = done })
  await context.route(ME, async (r) => {
    if (r.request().method() === 'GET') await waits
    await r.fallback()
  })
  await page.goto('/profile/phone')
  await page.getByLabel('New mobile number').fill('9700000003')
  const send = page.getByRole('button', { name: 'Send codes' })
  await expect(send).toHaveAttribute('aria-busy', 'true')
  await send.click({ force: true })
  expect(api.calls.filter((c) => /send-code$/.test(c.path))).toEqual([])
  answer()
  await expect(page.getByText(SEEN)).toBeVisible()
  await expect(send).not.toHaveAttribute('aria-busy', 'true')
})

for (const how of ['fails', 'never comes'] as const)
  test(`the answer ${how}: what is so for sure is said, the change goes on, and then he is told`, async ({ page, context, api }) => {
    await signedIn(context, api)
    api.customersSeePhone = true
    await context.route(ME, (r) => (r.request().method() !== 'GET' ? r.fallback() : how === 'fails' ? r.abort() : undefined))
    await page.goto('/profile/phone')
    await expect(page.getByText(MAYBE)).toBeVisible({ timeout: 7_000 })
    await expect(page.getByText(WHERE)).toBeVisible()
    await expect(page.getByText(SEEN)).toHaveCount(0)
    await change(page, '9700000003')
    await expect(page.getByRole('dialog', { name: TITLE })).toContainText('+91 97000 00003')
  })

async function lostPhone(page: Page, phone: string) {
  await page.goto('/signin/recover')
  await page.locator('#recover-email').fill('riya@example.com')
  await page.locator('#recover-phone').fill(phone)
  await page.locator('button[type=submit]').click()
  await page.locator('#recover-email-code').fill('654321')
  // Nothing before the codes are right: it would tell a stranger whose number it is
  await expect(page.getByText(/customers/i)).toHaveCount(0)
  await page.locator('#recover-phone-code').fill('123456')
  await page.locator('main button.bg-action').click()
}

test('Lost phone: said once, and it stays until he has read it (a tap beside it, Escape, loading again)', async ({ page, context, api }) => {
  await languageKept(context)
  api.user = MockApi.completeUser()
  api.customersSeePhone = true
  await lostPhone(page, '9700000009')
  const told = page.getByRole('dialog', { name: TITLE })
  await expect(told).toContainText('+91 97000 00009')
  await expect(told).toContainText("The number on your salon's page is the one you sign in with, so it changed too.")
  await expect(told).toContainText(WHERE)
  await expect(page.locator('[data-opening]')).toHaveCount(0)
  await page.mouse.click(20, 20)
  await page.keyboard.press('Escape')
  await expect(told).toBeVisible()
  await page.reload()
  await expect(told).toBeVisible()
  await told.getByRole('button', { name: 'Got it' }).click()
  await expect(told).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('navigation').first()).toBeVisible()
  await expect(told).toHaveCount(0)
})

test("Lost phone, not read yet: never shown to the next person on this phone; he still gets it when he is back", async ({ page, context, api }) => {
  await languageKept(context)
  const owner = MockApi.completeUser()
  api.user = owner
  api.customersSeePhone = true
  await lostPhone(page, '9700000009')
  const told = page.getByRole('dialog', { name: TITLE })
  await expect(told).toBeVisible()
  const hisNow = api.user
  const signInAs = async (user: typeof owner, sees: boolean) => {
    api.user = user
    api.customersSeePhone = sees
    await page.evaluate(() => localStorage.removeItem('ad.session'))
    await page.goto('/signin')
    await page.getByLabel(/mobile number/i).fill(user.phone)
    await page.getByRole('button', { name: 'Send code' }).click()
    await page.locator('input[autocomplete="one-time-code"]').fill('123456')
    await expect(page.getByRole('navigation').first()).toBeVisible()
  }
  // An owner too, whose own number customers see: the sheet would show it to him as "changed"
  const asked = api.calls.length
  await signInAs({ ...MockApi.completeUser(), id: 'somebody-else', name: 'Asha', phone: '9811111111' }, true)
  await page.reload()
  await expect(page.getByRole('navigation').first()).toBeVisible()
  // Longer than the sheet ever waits for its answer
  await page.waitForTimeout(4_500)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(api.calls.length).toBeGreaterThan(asked)
  await signInAs(hisNow, true)
  await expect(told).toContainText('+91 97000 00009')
})

test('Lost phone, not read yet, and he has chosen another number since: gone when he comes back to the app, or opens it again', async ({ page, context, api }) => {
  await languageKept(context)
  api.user = MockApi.completeUser()
  api.customersSeePhone = true
  await lostPhone(page, '9700000009')
  const told = page.getByRole('dialog', { name: TITLE })
  await expect(told).toBeVisible()
  const back = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  const asked = () => api.calls.filter((c) => c.method === 'GET' && ME.test(c.path)).length
  // Customers still see it: it stays
  const before = asked()
  await back()
  await expect.poll(asked).toBeGreaterThan(before)
  await expect(told).toBeVisible()
  // Can't be read: it stays, on the screen and after opening the app again
  const lost = (r: import('@playwright/test').Route) => (r.request().method() === 'GET' ? r.abort() : r.fallback())
  await context.route(ME, lost)
  await back()
  await page.reload()
  await expect(told).toBeVisible({ timeout: 7_000 })
  await context.unroute(ME, lost)
  api.customersSeePhone = false
  await back()
  await expect(told).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('navigation').first()).toBeVisible()
  await expect(told).toHaveCount(0)
})

test('Lost phone, he closed the app without "Got it" and chose another number: opened again, it is never shown', async ({ page, context, api }) => {
  await languageKept(context)
  api.user = MockApi.completeUser()
  api.customersSeePhone = true
  await lostPhone(page, '9700000009')
  const told = page.getByRole('dialog', { name: TITLE })
  await expect(told).toBeVisible()
  api.customersSeePhone = false
  let answer = () => {}
  const waits = new Promise<void>((done) => { answer = done })
  await context.route(ME, async (r) => {
    if (r.request().method() === 'GET') await waits
    await r.fallback()
  })
  await page.reload()
  await expect(page.getByRole('navigation').first()).toBeVisible()
  // Not said before the answer is there
  await expect(told).toHaveCount(0)
  answer()
  await expect.poll(() => page.evaluate(() => localStorage.getItem('ad.numberSeen'))).toBeNull()
  await expect(told).toHaveCount(0)
})

test('Lost phone, the new policy to agree to comes first: told after it', async ({ page, context, api }) => {
  await languageKept(context)
  api.user = MockApi.completeUser()
  api.customersSeePhone = true
  api.agreedVersion = '2020-01-01'
  await lostPhone(page, '9700000009')
  await expect(page).toHaveURL(/\/welcome\/agree$/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('checkbox').check()
  await page.locator('main button.bg-action').click()
  await expect(page.getByRole('dialog', { name: TITLE })).toBeVisible()
})

for (const [who, phone, sees] of [['the number he has already', '9848012345', true], ['somebody whose number no customer sees', '9700000009', false]] as const)
  test(`Lost phone with ${who}: nothing is said`, async ({ page, context, api }) => {
    await languageKept(context)
    api.user = MockApi.completeUser()
    api.customersSeePhone = sees
    await lostPhone(page, phone)
    await expect(page.getByRole('navigation').first()).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

for (const lang of ['en', 'hi', 'te', 'ta', 'kn', 'mr'])
  test(`${lang}, 360 px, 130% text: the line before the codes and the sheet after are whole`, async ({ page, context, api }) => {
    await page.setViewportSize({ width: 360, height: 640 })
    await context.addInitScript((l) => {
      localStorage.setItem('language', l)
      document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '130%' })
    }, lang)
    const words = JSON.parse(readFileSync(`src/i18n/${lang}/profile.json`, 'utf8')) as Record<string, string>
    api.user = MockApi.completeUser()
    api.customersSeePhone = true
    await lostPhone(page, '9700000009')
    const told = page.getByRole('dialog', { name: words.numberSeenTitle })
    await expect(told).toContainText(words.numberElsewhere)
    const button = told.getByRole('button')
    await expect(button).toBeInViewport({ ratio: 1 })
    await button.click()
    await page.goto('/profile/phone')
    await expect(page.getByText(words.newNumberSeen)).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  })
