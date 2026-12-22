import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { BrowserContext, Page } from '@playwright/test'
import { expect, signedIn, test } from './helpers'
import type { MockApi } from './mockApi'

/**
 * Continue with Google on Change email (design-spec section 5, row 9: "after the SMS code, as today"). Google's own script is
 * replaced by the same stand-in as in google.spec.ts: one button, and a click answers with an idToken made like Google's.
 */

const CLIENT = 'e2e-client.apps.googleusercontent.com'
const STAND_IN = `
window.google = { accounts: { id: {
  initialize(o) { window.__gsi = o },
  renderButton(el) {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = 'Continue with Google (Google draws this)'
    b.onclick = () => {
      const enc = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\\+/g, '-').replace(/\\//g, '_')
      const claims = { aud: '${CLIENT}', nonce: window.__gsi.nonce, email_verified: true, ...window.__googleAccount }
      window.__gsi.callback({ credential: enc({ alg: 'RS256' }) + '.' + enc(claims) + '.sig' })
    }
    el.appendChild(b)
  },
} } }`

async function withGoogle(context: BrowserContext, account: Record<string, unknown> = { email: 'new.mail@gmail.com' }) {
  await context.route('https://accounts.google.com/gsi/client', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: STAND_IN }))
  await context.addInitScript((a) => { (window as unknown as { __googleAccount: unknown }).__googleAccount = a }, account)
}

const google = (page: Page) => page.getByRole('button', { name: /Continue with Google/ })

/** The SMS code step, done: the phone's code typed, on to the email step. */
async function smsDone(page: Page, code = '123456') {
  await page.goto('/profile/email')
  await page.getByRole('button', { name: 'Send SMS code' }).click()
  await page.getByLabel('SMS code').fill(code)
  await page.getByRole('button', { name: 'Continue' }).click()
}

async function verifiedPerson(context: BrowserContext, api: MockApi) {
  await signedIn(context, api)   // an email already checked (riya@example.com): the phone's code comes first
}

test('after the SMS code: Google first, typing under it; one tap sends the code with the token and says the email is checked', async ({ page, context, api }) => {
  await verifiedPerson(context, api)
  await withGoogle(context)
  await smsDone(page)
  await expect(google(page)).toBeVisible()
  await expect(page.getByText('or type your email')).toBeVisible()
  await expect(page.getByLabel('New email')).toBeVisible()
  // The button comes before the typed way
  const before = await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /Continue with Google/.test(x.textContent ?? ''))!
    return b.compareDocumentPosition(document.getElementById('new-email')!) & Node.DOCUMENT_POSITION_FOLLOWING
  })
  expect(before).toBeTruthy()
  await google(page).click()
  await expect(page).toHaveURL(/\/profile$/)
  await expect(page.getByText('Email checked: new.mail@gmail.com')).toBeVisible()
  expect(api.googleVerifies).toHaveLength(1)
  expect(api.googleVerifies[0]).toMatchObject({ phoneCode: '123456' })
  expect(api.changeEmailPhoneCodes).toBe(1)
  expect(api.user.email).toBe('new.mail@gmail.com')
})

test('the SMS code is still asked first: no Google before it', async ({ page, context, api }) => {
  await verifiedPerson(context, api)
  await withGoogle(context)
  await page.goto('/profile/email')
  await expect(page.getByText(/First, we'll send a code to/)).toBeVisible()
  await expect(google(page)).toHaveCount(0)
})

test('a wrong SMS code with Google: back to the SMS code step, nothing changed, and the next try works', async ({ page, context, api }) => {
  await verifiedPerson(context, api)
  await withGoogle(context)
  await smsDone(page, '000000')
  await google(page).click()
  await expect(page.getByText(/First, we'll send a code to/)).toBeVisible()
  await expect(page.getByLabel('SMS code')).toHaveValue('')
  expect(api.user.email).toBe('riya@example.com')
  await page.getByLabel('SMS code').fill('123456')
  await page.getByRole('button', { name: 'Continue' }).click()
  await google(page).click()
  await expect(page).toHaveURL(/\/profile$/)
  expect(api.user.email).toBe('new.mail@gmail.com')
  expect(api.googleStarts).toBeGreaterThanOrEqual(2)   // the first number was used up
})

test('PHONE_CODE_REQUIRED from Google: back to the SMS code step in the app\'s own words (no English server line)', async ({ page, context, api }) => {
  await verifiedPerson(context, api)
  await withGoogle(context)
  api.googlePhoneCodeRequired = true
  await smsDone(page)
  await google(page).click()
  await expect(page.getByText(/First, we'll send a code to/)).toBeVisible()
  await expect(page.getByText('Enter the code sent to your phone.')).toHaveCount(0)
  await expect(page.getByLabel('SMS code')).toHaveValue('')
  expect(api.user.email).toBe('riya@example.com')
})

test('an email another account has: said, with Get that account back; the typed way stays', async ({ page, context, api }) => {
  await verifiedPerson(context, api)
  await withGoogle(context, { email: 'asha.k@gmail.com' })
  api.googleTaken = ['asha.k@gmail.com']
  await smsDone(page)
  await google(page).click()
  await expect(page.getByText('asha.k@gmail.com is already used by another Clozest account.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Get that account back' })).toBeVisible()
  await expect(page.getByLabel('New email')).toBeVisible()
  expect(api.user.email).toBe('riya@example.com')
})

test('an email Google cannot vouch for: the note, and the typed way with its code', async ({ page, context, api }) => {
  await verifiedPerson(context, api)
  await withGoogle(context, { email: 'asha@shop.example' })
  await smsDone(page)
  await google(page).click()
  await expect(page.getByText("Google can't confirm this email for us. Type it below: we send a code.")).toBeVisible()
  await page.getByLabel('New email').fill('asha@shop.example')
  await page.getByRole('button', { name: 'Send code to this email' }).click()
  await page.getByLabel('Email code').fill('654321')
  await page.getByRole('button', { name: 'Verify' }).click()
  await expect(page).toHaveURL(/\/profile$/)
  expect(api.user.email).toBe('asha@shop.example')
})

test('hidden until Google can answer: server off, or the script not loading: only the typed way', async ({ page, context, api }) => {
  await verifiedPerson(context, api)
  await withGoogle(context)
  api.googleOn = false
  await smsDone(page)
  await expect(page.getByLabel('New email')).toBeVisible()
  await expect(google(page)).toHaveCount(0)
  await expect(page.getByText('or type your email')).toHaveCount(0)
})

test('an email not checked yet: no SMS code, Google goes straight through without a phone code', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.user = { ...api.user, email: null, emailVerified: false }
  await withGoogle(context)
  await page.goto('/profile/email')
  await expect(page.getByText(/First, we'll send a code to/)).toHaveCount(0)
  await google(page).click()
  await expect(page).toHaveURL(/\/profile$/)
  expect(api.googleVerifies[0]).not.toHaveProperty('phoneCode')
  expect(api.user.emailVerified).toBe(true)
})

for (const lang of ['en', 'hi', 'te', 'ta', 'kn', 'mr']) {
  test(`${lang}: Change email with Google at 360 px and large text: the note fits and nothing runs off the screen`, async ({ page, context, api }) => {
    await verifiedPerson(context, api)
    await withGoogle(context, { email: 'asha@shop.example' })
    await context.addInitScript((l) => localStorage.setItem('language', l), lang)
    await page.setViewportSize({ width: 360, height: 740 })
    await smsDoneAnyLanguage(page, lang)
    await page.locator('html').evaluate((el) => { el.style.fontSize = '130%' })
    const words = JSON.parse(readFileSync(join(process.cwd(), `src/i18n/${lang}/google.json`), 'utf8')) as Record<string, string>
    await expect(page.getByText(words.or)).toBeVisible()
    await page.getByRole('button', { name: /Google/ }).first().click()
    await expect(page.getByText(words.notProven)).toBeVisible()
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
    expect(wide).toBe(false)
  })
}

/** The same steps in any language, by the app's own words for that language. */
async function smsDoneAnyLanguage(page: Page, lang: string) {
  const read = (file: string) => JSON.parse(readFileSync(join(process.cwd(), `src/i18n/${lang}/${file}.json`), 'utf8')) as Record<string, string>
  await page.goto('/profile/email')
  await page.getByRole('button', { name: read('profile').sendSmsCode }).click()
  await page.locator('#change-phone-code').fill('123456')
  await page.getByRole('button', { name: read('common').continue, exact: true }).click()
}
