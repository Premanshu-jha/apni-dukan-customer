import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { BrowserContext, Page } from '@playwright/test'
import { expect, languageKept, signedIn, test } from './helpers'
import type { MockApi } from './mockApi'

/**
 * Continue with Google on the email step (website). Google's own script is replaced by a stand-in that draws one button
 * and answers a click with an idToken made like Google's (the fake backend checks its claims like GoogleEmail.java).
 */

const CLIENT = 'e2e-client.apps.googleusercontent.com'
const STAND_IN = `
window.google = { accounts: { id: {
  initialize(o) { window.__gsi = o },
  renderButton(el, opts) {
    window.__gsiOptions = opts
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = 'Continue with Google (Google draws this)'
    b.onclick = () => {
      const account = window.__googleAccount
      if (!account) return
      const enc = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\\+/g, '-').replace(/\\//g, '_')
      const claims = { aud: '${CLIENT}', nonce: window.__gsi.nonce, email_verified: true, ...account }
      window.__gsi.callback({ credential: enc({ alg: 'RS256' }) + '.' + enc(claims) + '.sig' })
    }
    el.appendChild(b)
  },
} } }`

async function withGoogle(context: BrowserContext, account: Record<string, unknown> | null = { email: 'asha.k@gmail.com' }) {
  await context.route('https://accounts.google.com/gsi/client', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: STAND_IN }))
  await context.addInitScript((a) => { (window as unknown as { __googleAccount: unknown }).__googleAccount = a }, account)
}

async function pending(context: BrowserContext, api: MockApi) {
  await signedIn(context, api)
  api.user = { ...api.user, email: null, emailVerified: false }
  const session = api.savedSession()
  await context.addInitScript((s) => {
    if (localStorage.getItem('e2e.pending')) return
    localStorage.setItem('e2e.pending', '1')
    localStorage.setItem('ad.session', s)
  }, session)
}

const google = (page: Page) => page.getByRole('button', { name: /Continue with Google/ })

test('Google first, typing under it; one tap proves the email and goes on, saying so', async ({ page, context, api }) => {
  await pending(context, api)
  await withGoogle(context)
  await page.goto('/verify-email')
  await expect(google(page)).toBeVisible()
  await expect(page.getByText('One tap. No code to type.')).toBeVisible()
  await expect(page.getByText('or type your email')).toBeVisible()
  await expect(page.getByText('You still sign in with your mobile number.')).toBeVisible()
  await expect(page.getByLabel('Email', { exact: true })).toBeVisible()
  // The button comes before the typed way on the page
  const order = await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /Continue with Google/.test(x.textContent ?? ''))!
    const i = document.getElementById('email')!
    return b.compareDocumentPosition(i) & Node.DOCUMENT_POSITION_FOLLOWING
  })
  expect(order).toBeTruthy()
  await google(page).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByText('Email checked: asha.k@gmail.com')).toBeVisible()
  expect(api.googleVerifies).toHaveLength(1)
  expect(api.user.emailVerified).toBe(true)
  expect(api.googleStarts).toBe(1)   // one number for the visit
})

test('an email that is another account\'s: said with the way out; the typed email and code way stays', async ({ page, context, api }) => {
  await pending(context, api)
  await withGoogle(context)
  api.googleTaken = ['asha.k@gmail.com']
  await languageKept(context)
  await page.goto('/verify-email')
  await google(page).click()
  await expect(page.getByText('asha.k@gmail.com is already used by another Clozest account.')).toBeVisible()
  await expect(page.getByText('Use a different email.', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Get that account back' })).toBeVisible()
  await expect(google(page)).toBeVisible()
  await expect(page.getByLabel('Email', { exact: true })).toBeVisible()
  expect(api.user.emailVerified).toBe(false)
  // Get that account back: this phone's own session ends and the way back opens
  await page.getByRole('button', { name: 'Get that account back' }).click()
  await expect(page).toHaveURL(/\/signin\/recover$/)
})

test('an email Google cannot vouch for: the note, and the typed way', async ({ page, context, api }) => {
  await pending(context, api)
  await withGoogle(context, { email: 'asha@shop.example' })
  await page.goto('/verify-email')
  await google(page).click()
  await expect(page.getByText("Google can't confirm this email for us. Type it below: we send a code.")).toBeVisible()
  await page.getByLabel('Email', { exact: true }).fill('asha@shop.example')
  await page.getByRole('button', { name: 'Send code' }).click()
  await page.getByLabel('Code').fill('654321')
  await expect(page).toHaveURL(/\/$/)
})

test('not switched on at the server, or Google not answering: no button, typing as before', async ({ page, context, api }) => {
  await pending(context, api)
  await withGoogle(context)
  api.googleOn = false
  await page.goto('/verify-email')
  await expect(page.getByLabel('Email', { exact: true })).toBeVisible()
  await expect(google(page)).toHaveCount(0)
  await expect(page.getByText('or type your email')).toHaveCount(0)
  await expect(page.getByText('You still sign in with your mobile number.')).toHaveCount(0)
})

test('Google\'s script that does not load: no button either', async ({ page, context, api }) => {
  await pending(context, api)   // no stand-in: the script fails to load
  await page.goto('/verify-email')
  await expect(page.getByLabel('Email', { exact: true })).toBeVisible()
  await expect(google(page)).toHaveCount(0)
})

test('a refused token starts again with a new number; the typed email stays', async ({ page, context, api }) => {
  await pending(context, api)
  await withGoogle(context)
  await page.goto('/verify-email')
  await expect(google(page)).toBeVisible()
  await page.getByLabel('Email', { exact: true }).fill('typed@example.com')
  api.googleNonce = 'someone-elses'   // the server forgot the number it gave
  await google(page).click()
  await expect(page.getByText("Google isn't answering on this phone. Type your email: we send a code.")).toBeVisible()
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('typed@example.com')
})

test('at 360 px, large text, Telugu: nothing runs off the screen, with the longest note (not proven) shown', async ({ page, context, api }) => {
  await pending(context, api)
  await withGoogle(context, { email: 'asha@shop.example' })
  await context.addInitScript(() => localStorage.setItem('language', 'te'))
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/verify-email')
  await page.locator('html').evaluate((el) => { el.style.fontSize = '130%' })
  await expect(page.getByLabel('Email', { exact: true }).or(page.locator('#email'))).toBeVisible()
  await expect(page.getByText(/Google/).first()).toBeVisible()
  await google(page).click()
  const note = JSON.parse(readFileSync(join(process.cwd(), 'src/i18n/te/google.json'), 'utf8')).notProven as string
  await expect(page.getByText(note)).toBeVisible()
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
  expect(wide).toBe(false)
})
