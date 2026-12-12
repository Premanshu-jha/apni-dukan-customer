import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, signedIn, test } from './helpers'

/** A text of the app in a language, from its own files (so a wording change doesn't break the test). */
function text(lang: string, key: string, fill: Record<string, string> = {}): string {
  const [area, name] = key.split('.')
  const raw = (JSON.parse(readFileSync(join(process.cwd(), 'src/i18n', lang, `${area}.json`), 'utf8')) as Record<string, unknown>)[name]
  const s = typeof raw === 'string' ? raw : (raw as Record<string, string>).one
  return Object.entries(fill).reduce((acc, [k, v]) => acc.replace(`{${k}}`, v), s)
}

/** Screenshots for the review, only when asked for (SCREENS_DIR), never in CI. */
async function shot(page: import('@playwright/test').Page, name: string) {
  const dir = process.env.SCREENS_DIR
  if (dir) await page.screenshot({ path: join(dir, `customer-${name}.png`), fullPage: false })
}

test('one open request: Write to us adds to it by default, and the confirmation names it', async ({ page, context, api }) => {
  await signedIn(context, api)
  const t = api.newTicket('CUSTOMER', 'Booking refund', 'My booking SB12 was cancelled by the salon.')
  await page.goto('/help')
  await page.getByRole('button', { name: 'Write to us' }).click()
  const card = page.getByRole('radio', { name: /CLZ-1001/ })
  await expect(card).toBeChecked()
  await expect(page.getByText('You have an open request')).toBeVisible()
  await expect(page.getByText('Booking refund')).toBeVisible()
  await expect(page.getByText('With our support team')).toBeVisible()
  await expect(page.getByText(/^Sent /)).toBeVisible()
  // The open request has its subject: no subject box while adding to it
  await expect(page.getByLabel("What's it about? (optional)")).toBeHidden()
  await page.getByLabel('Your message').fill('Any news on the refund?')
  await page.getByRole('button', { name: 'Add to CLZ-1001' }).dblclick()   // a double tap adds once
  await expect(page.getByRole('heading', { name: 'Added to CLZ-1001' })).toBeVisible()
  await expect(page.getByText('Sent. Our support team will read it and reply.')).toBeVisible()
  expect(api.tickets).toHaveLength(1)
  expect(t.messages.filter((m) => !m.fromSupport).map((m) => m.body)).toEqual(['My booking SB12 was cancelled by the salon.', 'Any news on the refund?'])
  await page.getByRole('button', { name: 'See it in My requests' }).click()
  await expect(page).toHaveURL(/\/help\/requests\/t1001$/)
  await expect(page.getByText('Any news on the refund?')).toBeVisible()
})

test('"It\'s about something else" makes a new request; what was typed stays when switching and on reload', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.newTicket('CUSTOMER', 'Booking refund', 'My booking SB12 was cancelled by the salon.')
  await page.goto('/help?write=1')
  await page.getByLabel('Your message').fill('The offer price was not given at the salon.')
  await page.getByRole('radio', { name: /It's about something else/ }).check()
  await page.getByLabel("What's it about? (optional)").fill('Offer price')
  // Back to the open request and again: both boxes keep what was typed
  await page.getByRole('radio', { name: /CLZ-1001/ }).check()
  await expect(page.getByLabel('Your message')).toHaveValue('The offer price was not given at the salon.')
  await page.getByRole('radio', { name: /It's about something else/ }).check()
  await expect(page.getByLabel("What's it about? (optional)")).toHaveValue('Offer price')
  // A reload keeps the words and the choice
  await page.reload()
  await expect(page.getByLabel('Your message')).toHaveValue('The offer price was not given at the salon.')
  await expect(page.getByRole('radio', { name: /It's about something else/ })).toBeChecked()
  await page.getByRole('button', { name: 'Send to support' }).click()
  await expect(page.getByRole('heading', { name: 'Sent: ticket CLZ-1002' })).toBeVisible()
  expect(api.tickets).toHaveLength(2)
  expect(api.tickets[1].subject).toBe('Offer price')
})

test('several open: newest first, none chosen until tapped; more than 3 behind "Show 2 more"', async ({ page, context, api }) => {
  await signedIn(context, api)
  for (let i = 1; i <= 5; i++) {
    const t = api.newTicket('CUSTOMER', `Question ${i}`, `Question number ${i} for support.`)
    t.createdAt = new Date(Date.UTC(2026, 11, i, 6)).toISOString()
  }
  api.supportReplies(api.tickets[3], 'Which booking was it?')   // WAITING is still open
  api.supportRepliesAndResolves(api.tickets[0], 'Done.')        // resolved: not offered
  await page.goto('/help?write=1')
  await expect(page.getByText('You have 4 open requests')).toBeVisible()
  const radios = page.getByRole('radio')
  await expect(radios).toHaveCount(4)   // 3 requests and "something else"
  await expect(radios.nth(0)).toHaveAccessibleName(/CLZ-1005/)
  await expect(radios.nth(1)).toHaveAccessibleName(/CLZ-1004.*We replied/)
  await expect(radios.nth(2)).toHaveAccessibleName(/CLZ-1003/)
  await page.getByLabel('Your message').fill('About my booking yesterday.')
  await expect(page.getByText(/First tap the request this is about/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Send to support' })).toBeDisabled()
  await page.getByRole('button', { name: 'Show 1 more' }).click()
  await page.getByRole('radio', { name: /CLZ-1002/ }).check()
  await page.getByRole('button', { name: 'Add to CLZ-1002' }).click()
  await expect(page.getByRole('heading', { name: 'Added to CLZ-1002' })).toBeVisible()
  expect(api.tickets[1].messages.at(-1)!.body).toBe('About my booking yesterday.')
})

test('the request is resolved by support while the form is open: it says so, keeps the words, and sends a new one', async ({ page, context, api }) => {
  await signedIn(context, api)
  const t = api.newTicket('CUSTOMER', 'Booking refund', 'My booking SB12 was cancelled by the salon.')
  await page.goto('/help?write=1')
  await expect(page.getByRole('radio', { name: /CLZ-1001/ })).toBeChecked()
  await page.getByLabel('Your message').fill('Also, the salon was rude.')
  api.supportRepliesAndResolves(t, 'Refunded.')
  await page.getByRole('button', { name: 'Add to CLZ-1001' }).click()
  await expect(page.getByText('CLZ-1001 is resolved now, so this will go as a new request. What you wrote is kept.')).toBeVisible()
  expect(t.messages.filter((m) => !m.fromSupport)).toHaveLength(1)   // nothing went into the resolved one
  await expect(page.getByLabel('Your message')).toHaveValue('Also, the salon was rude.')
  await expect(page.getByLabel("What's it about? (optional)")).toBeVisible()
  await page.getByRole('button', { name: 'Send to support' }).click()
  await expect(page.getByRole('heading', { name: 'Sent: ticket CLZ-1002' })).toBeVisible()
})

test('a request no longer theirs (another account on this phone): a new request, saying so', async ({ page, context, api }) => {
  await signedIn(context, api)
  const t = api.newTicket('CUSTOMER', 'Booking refund', 'My booking SB12 was cancelled by the salon.')
  await page.goto('/help?write=1')
  await expect(page.getByRole('radio', { name: /CLZ-1001/ })).toBeChecked()
  await page.getByLabel('Your message').fill('One more detail here.')
  t.owner = 'someone-else'
  await page.getByRole('button', { name: 'Add to CLZ-1001' }).click()
  await expect(page.getByText("We couldn't find CLZ-1001, so this will go as a new request. What you wrote is kept.")).toBeVisible()
  await expect(page.getByRole('radio')).toHaveCount(0)
  await expect(page.getByLabel('Your message')).toHaveValue('One more detail here.')
})

test("another account's open request is never offered", async ({ page, context, api }) => {
  await signedIn(context, api)
  api.addOthersTicket()
  await page.goto('/help?write=1')
  await expect(page.getByLabel("What's it about? (optional)")).toBeVisible()
  await expect(page.getByRole('radio')).toHaveCount(0)
  await expect(page.getByText('Not mine')).toBeHidden()
})

test('My requests can\'t be read (503): the normal new-request form, which still sends', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.newTicket('CUSTOMER', 'Booking refund', 'My booking SB12 was cancelled by the salon.')
  api.failMyRequests = 20
  await page.goto('/help?write=1')
  await expect(page.getByLabel("What's it about? (optional)")).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('radio')).toHaveCount(0)
  await page.getByLabel('Your message').fill('The app shows an error on bookings.')
  await page.getByRole('button', { name: 'Send to support' }).click()
  await expect(page.getByRole('heading', { name: 'Sent: ticket CLZ-1002' })).toBeVisible()
})

test('a photo goes with a message added to the open request; the subject from a Help link goes as its first line', async ({ page, context, api }) => {
  await signedIn(context, api)
  const t = api.newTicket('CUSTOMER', 'Bad haircut', 'The barber cut it too short.')
  await page.goto('/help?about=My%20bookings&keep=1&write=1')
  await expect(page.getByRole('radio', { name: /CLZ-1001/ })).toBeChecked()
  await page.locator('#help-files').setInputFiles({ name: 'cut.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0]) })
  await expect(page.getByText(/Attached/)).toBeVisible()
  await expect(page.getByText('Words are optional with a file.')).toBeVisible()
  await page.getByRole('button', { name: 'Add to CLZ-1001' }).click()
  await expect(page.getByRole('heading', { name: 'Added to CLZ-1001' })).toBeVisible()
  const last = t.messages.at(-1)!
  expect(last.body).toBe('My bookings')
  expect(last.files).toHaveLength(1)
})

for (const width of [360, 390]) {
  test(`at ${width} px, a long Telugu subject wraps in full and nothing runs off the screen`, async ({ page, context, api }) => {
    await signedIn(context, api)
    api.user.language = 'te'
    await context.addInitScript(() => localStorage.setItem('language', 'te'))
    await page.setViewportSize({ width, height: 640 })
    const long = 'నిన్న సాయంత్రం బుక్ చేసిన హెయిర్‌కట్ అపాయింట్‌మెంట్ సెలూన్ వాళ్లు చెప్పకుండానే రద్దు చేశారు, డబ్బులు తిరిగి రాలేదు'
    api.newTicket('CUSTOMER', long, 'సెలూన్ నా బుకింగ్ రద్దు చేసింది.')
    api.newTicket('CUSTOMER', 'ఆఫర్ ధర', 'ఆఫర్ ధర ఇవ్వలేదు.')
    await page.goto('/help?write=1')
    await expect(page.getByText(long)).toBeVisible()
    await expect(page.getByText(text('te', 'help.somethingElse'), { exact: true })).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBe(0)
    if (width === 360) await shot(page, 'several-te-360')
    await page.getByRole('radio', { name: /CLZ-1001/ }).check()
    await expect(page.getByRole('button', { name: text('te', 'help.addToNumber', { number: 'CLZ-1001' }) })).toBeVisible()
    for (const box of await page.getByRole('radio').all()) {
      const r = await box.locator('xpath=ancestor::label').boundingBox()
      expect(r!.x + r!.width).toBeLessThanOrEqual(width)
      expect(r!.height).toBeGreaterThanOrEqual(48)   // a big tap target, "It's about something else" too
    }
    if (width === 360) await shot(page, 'chosen-te-360')
  })
}

test('English at 360 x 640: one open request, chosen', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.setViewportSize({ width: 360, height: 640 })
  api.newTicket('CUSTOMER', 'Booking refund', 'My booking SB12 was cancelled by the salon.')
  await page.goto('/help?write=1')
  await expect(page.getByRole('radio', { name: /CLZ-1001/ })).toBeChecked()
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBe(0)
  await shot(page, 'one-en-360')
  await page.getByLabel('Your message').fill('Any news on the refund?')
  await page.getByRole('button', { name: 'Add to CLZ-1001' }).click()
  await expect(page.getByRole('heading', { name: 'Added to CLZ-1001' })).toBeVisible()
  await shot(page, 'added-en-360')
})
