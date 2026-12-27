import { readFileSync } from 'node:fs'
import { MockApi } from './mockApi'
import { expect, signedIn, test, languageKept } from './helpers'

const te = (area: string) => JSON.parse(readFileSync(`src/i18n/te/${area}.json`, 'utf8')) as Record<string, string>

test('a visitor opening the site chooses the language first, then sees About, with Sign in on it; the sign-in screen links back to every page', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/language$/)
  await page.getByRole('button', { name: 'English' }).click()
  await expect(page).toHaveURL(/\/about$/)
  await expect(page.getByRole('heading', { name: 'About Clozest' })).toBeVisible()
  await expect(page.getByText('Clozest is operated by Clozest Network Private Limited.')).toBeVisible()
  await expect(page.getByText(/Booking is free for customers/)).toBeVisible()
  // Nothing about paying Clozest; salon owners are pointed to the partner app
  await expect(page.getByText(/₹/)).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Clozest for salons' })).toHaveAttribute('href', 'https://partner.clozest.in')
  // The front page has no Back (nothing before it)
  await expect(page.getByRole('button', { name: 'Back' })).toHaveCount(0)

  await page.getByRole('link', { name: 'Sign in or sign up' }).click()
  await expect(page).toHaveURL(/\/signin$/)
  await page.getByRole('navigation', { name: 'About Clozest' }).getByRole('link', { name: 'Terms' }).click()
  await expect(page.getByRole('heading', { name: 'Terms of service' })).toBeVisible()
  // Back goes to the screen before it
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page).toHaveURL(/\/signin$/)
})

test('a first-time visitor picks Telugu on the first screen: About is in Telugu, then sign-in, and the account gets it', async ({ page, api }) => {
  api.user = MockApi.completeUser()
  await page.goto('/')
  await expect(page).toHaveURL(/\/language$/)
  await page.getByRole('button', { name: 'తెలుగు' }).click()
  await expect(page).toHaveURL(/\/about$/)
  await expect(page.getByRole('heading', { level: 1, name: te('legal').aboutTitle })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'te')
  await expect(page.getByText(te('legal').aboutFind.replace('{km}', '2'))).toBeVisible()
  await expect(page.getByRole('heading', { name: 'About Clozest' })).toHaveCount(0)

  await page.getByRole('link', { name: te('legal').signInOrUp }).click()
  await expect(page).toHaveURL(/\/signin$/)
  await expect(page.getByRole('button', { name: te('auth').sendCode })).toBeVisible()
  // Sign-in says which language it is in, with Change
  await expect(page.getByText('తెలుగు', { exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: te('language').change })).toBeVisible()
  // The policies keep their English text, and say so in Telugu
  await page.getByRole('navigation', { name: te('legal').linksLabel }).getByRole('link', { name: te('legal').terms }).click()
  await expect(page.getByRole('heading', { level: 1, name: te('legal').termsTitle })).toBeVisible()
  await expect(page.getByText(te('legal').englishApplies)).toBeVisible()
  await expect(page.getByText(/the booking may be marked a no-show/)).toBeVisible()
  await page.getByRole('button', { name: te('common').back }).click()

  // Signing in: the language picked on About is saved on the account, once
  await expect(page).toHaveURL(/\/signin$/)
  await page.locator('#phone').fill('98480 12345')
  await page.getByRole('button', { name: te('auth').sendCode }).click()
  await page.locator('#code').fill('123456')
  await expect(page).toHaveURL(/\/$/)
  await expect
    .poll(() => api.calls.filter((c) => c.method === 'PATCH' && c.path === '/api/v1/auth/me').map((c) => c.body))
    .toEqual([{ language: 'te' }])
})

test('someone who has signed in on this browser goes straight to sign-in at /, even after a reload (not About)', async ({ page, context, api }) => {
  await languageKept(context)
  await signedIn(context, api)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Good (morning|afternoon|evening)/ })).toBeVisible()
  await page.goto('/profile')
  await expect(page.getByText('Riya Sharma')).toBeVisible()
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await expect(page).toHaveURL(/\/signin$/)
  // A fresh load later (the installed app opens at /): still sign-in
  await page.goto('/')
  await expect(page).toHaveURL(/\/signin$/)
})

test('a saved session whose refresh is refused (expired, or from before this release): sign-in at /, even after a reload', async ({ page, context, api }) => {
  await languageKept(context)
  await signedIn(context, api)
  // The backend no longer knows the saved token (expired, or ended elsewhere)
  for (const t of api.refreshTokens.keys()) api.refreshTokens.set(t, 'revoked')
  await page.goto('/')
  await expect(page).toHaveURL(/\/signin$/)
  await page.goto('/')
  await expect(page).toHaveURL(/\/signin$/)
})

test('a visit to / drops a path saved by an earlier visit, so signing up from About ends at Home', async ({ page, api, context }) => {
  await languageKept(context)
  await page.goto('/salons/s1')
  await expect(page).toHaveURL(/\/signin$/)
  await page.goto('/')
  await expect(page).toHaveURL(/\/about$/)
  expect(await page.evaluate(() => localStorage.getItem('ad.returnTo'))).toBeNull()
  void api
})

for (const [path, title] of [
  ['/about', 'About Clozest'],
  ['/contact', 'Contact us'],
  ['/terms', 'Terms of service'],
  ['/privacy', 'Privacy policy'],
] as const) {
  test(`opened straight from a link while signed out, ${path} shows (no sign-in first)`, async ({ page, api }) => {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`${path}$`))
    // Nothing asks the backend for anything to show a public page (no session needed)
    expect(api.calls.filter((c) => !c.path.includes('/auth/refresh'))).toEqual([])
    if (path === '/about') {
      await expect(page.getByRole('button', { name: 'Back' })).toHaveCount(0)
    } else {
      // Nothing before it: Back goes to the front page, in its place, so the phone's Back doesn't loop back
      await page.getByRole('button', { name: 'Back' }).click()
      await expect(page).toHaveURL(/\/about$/)
      expect(await page.evaluate(() => (history.state as { idx?: number } | null)?.idx ?? 0)).toBe(0)
    }
  })
}

test('signed in: Profile links to the same pages, they open without signing out, and Back returns to Profile', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/profile')
  await page.getByRole('navigation', { name: 'About Clozest' }).getByRole('link', { name: 'Privacy' }).click()
  await expect(page.getByRole('heading', { name: 'Privacy policy' })).toBeVisible()
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page).toHaveURL(/\/profile$/)
  await expect(page.getByText('Riya Sharma')).toBeVisible()
})

test('signed in and opened from a link, Back from a public page goes Home', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/terms')
  await expect(page.getByRole('heading', { name: 'Terms of service' })).toBeVisible()
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page).toHaveURL(/\/$/)
})

test('Contact and Privacy say who runs Clozest: the company, its CIN and registered office, and the grievance officer by name', async ({ page, context }) => {
  await languageKept(context)
  await page.goto('/contact')
  await expect(page.getByRole('heading', { name: 'Contact us' })).toBeVisible()
  await expect(page.getByText('Clozest is operated by Clozest Network Private Limited.')).toBeVisible()
  await expect(page.getByText('U62099TS2026PTC226997')).toBeVisible()
  await expect(page.getByText(/^10-3-1 3 13, Flat No 303, Nirmal Towers, East Maredpally, Nehrunagar, Secunderabad, Hyderabad 500026, Telangana$/)).toBeVisible()
  await expect(page.getByText('Contact address')).toBeVisible()
  await expect(page.getByText(/^G-10, A Block, G\.K\. Habitat Royale, Yapral/)).toBeVisible()
  await expect(page.getByText(/write to Premanshu Jha, Director, at/)).toBeVisible()
  await expect(page.getByText('We acknowledge a complaint within 24 hours, with its number and a copy of what you told us, and resolve it within 7 days. By email, the copy comes once we know that the email address is yours.')).toBeVisible()

  await page.goto('/privacy')
  await expect(page.getByText(/Clozest Network Private Limited is the data fiduciary/)).toBeVisible()
  await expect(page.getByText(/Clozest Network Private Limited is a private limited company \(CIN U62099TS2026PTC226997\), with its registered office at 10-3-1 3 13, Flat No 303/)).toBeVisible()
  await expect(page.getByText(/when Clozest was run by Premanshu Jha as a sole proprietor, is now held by Clozest Network Private Limited, under this same policy/)).toBeVisible()
})
