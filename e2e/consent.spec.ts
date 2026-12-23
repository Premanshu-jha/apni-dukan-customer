import { expect, languageKept, signedIn, test } from './helpers'

// DPDP: nobody uses Clozest before agreeing (18 or over) to the privacy policy in force; a changed policy is asked again.

test('the policy changed since this customer agreed: asked again on opening the app, with the date; then Home', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.agreedVersion = '2026-11-15'
  await page.goto('/bookings')
  await expect(page).toHaveURL(/\/welcome\/agree$/)
  await expect(page.getByRole('heading', { name: 'Our privacy policy changed' })).toBeVisible()
  await expect(page.getByText(/It changed on 23 December 2026/)).toBeVisible()

  // Read it first: the policy opens, Back comes back with nothing lost
  await page.getByRole('checkbox', { name: /I am 18 or older/ }).check()
  await page.getByRole('link', { name: 'Privacy policy' }).first().click()
  await expect(page).toHaveURL(/\/privacy$/)
  await expect(page.getByRole('heading', { name: 'If something goes wrong' })).toBeVisible()
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page).toHaveURL(/\/welcome\/agree$/)
  await expect(page.getByRole('checkbox', { name: /I am 18 or older/ })).toBeChecked()

  await page.getByRole('button', { name: 'Agree and continue' }).click()
  // Back where they were going
  await expect(page).toHaveURL(/\/bookings$/)
  expect(api.agreedVersion).toBe('2026-12-23')
})

test('the policy changes while someone is agreeing: told so, the tick cleared, agreeing again takes the new one', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.agreedVersion = '2026-11-15'
  await page.goto('/')
  await expect(page).toHaveURL(/\/welcome\/agree$/)
  await page.getByRole('checkbox', { name: /I am 18 or older/ }).check()
  api.policyVersion = '2026-12-12'
  await page.getByRole('button', { name: 'Agree and continue' }).click()
  await expect(page.getByText('The policy changed just now. Please read it again, then agree.')).toBeVisible()
  await expect(page.getByRole('checkbox', { name: /I am 18 or older/ })).not.toBeChecked()
  await expect(page.getByRole('button', { name: 'Agree and continue' })).toBeDisabled()
  await page.getByRole('checkbox', { name: /I am 18 or older/ }).check()
  await page.getByRole('button', { name: 'Agree and continue' }).click()
  await expect(page).toHaveURL(/\/$/)
  const agreed = api.calls.filter((c) => c.path.endsWith('/auth/me/consent')).map((c) => c.body)
  expect(agreed).toEqual([{ version: '2026-12-23', adult: true }, { version: '2026-12-12', adult: true }])
})

test('nothing else opens before agreeing; "Not now" signs out', async ({ page, context, api }) => {
  await languageKept(context)
  await page.goto('/signin')
  // The sign-in screen says who Clozest is for, with the policy one tap away
  await expect(page.getByText(/Clozest is for people aged 18 or over/)).toBeVisible()
  await page.getByLabel('Mobile number').fill('+91 98480 12345')
  await page.getByRole('button', { name: 'Send code' }).click()
  await page.getByLabel('Code').fill('123456')
  await expect(page).toHaveURL(/\/welcome\/agree$/)
  // A typed address, or the name step, still comes back here
  await page.goto('/bookings')
  await expect(page).toHaveURL(/\/welcome\/agree$/)
  await page.goto('/welcome/name')
  await expect(page).toHaveURL(/\/welcome\/agree$/)
  await page.getByRole('button', { name: 'Not now: sign out' }).click()
  await expect(page).toHaveURL(/\/signin$/)
  expect(api.calls.some((c) => c.path.endsWith('/auth/me/consent'))).toBe(false)
})

test('the agree screen on a 360px phone in Telugu: every line readable, the button on screen', async ({ page, context, api }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await context.addInitScript(() => {
    if (!localStorage.getItem('language')) localStorage.setItem('language', 'te')
  })
  await page.goto('/signin')
  await page.locator('#phone').fill('+91 98480 12345')
  await page.locator('form button[type="submit"]').click()
  await page.locator('#code').fill('123456')
  await expect(page).toHaveURL(/\/welcome\/agree$/)
  await expect(page.getByRole('heading', { name: 'మొదలుపెట్టే ముందు' })).toBeVisible()
  await page.getByRole('checkbox').check()
  const agree = page.getByRole('button', { name: 'అంగీకరించి కొనసాగండి' })
  await agree.scrollIntoViewIfNeeded()
  await expect(agree).toBeInViewport()
  const wide = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(wide).toBeLessThanOrEqual(360)
  await agree.click()
  await expect(page).toHaveURL(/\/welcome\/name$/)
  expect(api.agreedVersion).toBe('2026-12-23')
})

test('a new policy deployed while the app was open: reopening asks for the new version, which is what gets agreed to', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/bookings')
  await expect(page).toHaveURL(/\/bookings$/)
  // Deployed meanwhile: the account's next read says consentNeeded (and the server refuses the rest until then)
  api.policyVersion = '2026-12-12'
  api.agreedVersion = '2026-12-23'
  await page.goto('/profile')
  await expect(page).toHaveURL(/\/welcome\/agree$/)
  await page.getByRole('checkbox', { name: /I am 18 or older/ }).check()
  await page.getByRole('button', { name: 'Agree and continue' }).click()
  await expect(page).not.toHaveURL(/\/welcome\//)
  expect(api.agreedVersion).toBe('2026-12-12')
})

test('the policy changes while the app is open: agreeing once is enough', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/salons/s1')
  await expect(page.getByLabel(/Haircut/)).toBeVisible()
  api.agreedVersion = api.policyVersion
  api.policyVersion = '2027-01-05'
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page).toHaveURL(/\/welcome\/agree$/)
  await page.getByRole('checkbox', { name: /I am 18 or older/ }).check()
  await page.getByRole('button', { name: 'Agree and continue' }).click()
  await expect(page).not.toHaveURL(/\/welcome\/agree$/)
  expect(api.calls.filter((c) => c.path.endsWith('/auth/me/consent')).map((c) => (c.body as { version: string }).version)).toEqual(['2027-01-05'])
})
