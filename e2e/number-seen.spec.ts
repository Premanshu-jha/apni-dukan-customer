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
  await change(page, '9700000003')
  await expect(page.getByText(/customers will see/i)).toHaveCount(0)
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
    await expect(page.getByText(MAYBE)).toBeVisible({ timeout: 10_000 })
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
