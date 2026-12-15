import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, signedIn, test } from './helpers'
import type { MockApi } from './mockApi'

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

const adds = (api: MockApi) => api.calls.filter((c) => c.method === 'POST' && /\/helpdesk\/tickets\/[^/]+\/messages$/.test(c.path))
const subjectBox = "What's it about? (optional)"

test('one open request: Write to us adds to it by default; the message box has the focus; a double tap adds once', async ({ page, context, api }) => {
  await signedIn(context, api)
  const t = api.newTicket('CUSTOMER', 'Booking refund', 'My booking SB12 was cancelled by the salon.')
  await page.goto('/help')
  await page.getByRole('button', { name: 'Write to us' }).click()
  await expect(page.getByRole('radio', { name: /CLZ-1001/ })).toBeChecked()
  await expect(page.locator('#help-message')).toBeFocused()   // no subject box while adding: the message first
  await expect(page.getByText('You have an open request')).toBeVisible()
  await expect(page.getByText('With our support team')).toBeVisible()
  await expect(page.getByText(/^Sent /)).toBeVisible()
  await expect(page.getByLabel(subjectBox)).toBeHidden()
  await page.getByLabel('Your message').fill('Any news on the refund?')
  await page.getByRole('button', { name: 'Add to CLZ-1001' }).dblclick()
  await expect(page.getByRole('heading', { name: 'Added to CLZ-1001' })).toBeVisible()
  await expect(page.getByText("Sent. CLZ-1001 is back with our support team. We'll reply here and by email.")).toBeVisible()
  expect(adds(api)).toHaveLength(1)   // the sending guard: one request for two taps
  expect(api.tickets).toHaveLength(1)
  expect(t.messages.filter((m) => !m.fromSupport).map((m) => m.body)).toEqual(['My booking SB12 was cancelled by the salon.', 'Any news on the refund?'])
  await page.getByRole('button', { name: 'See it in My requests' }).click()
  await expect(page).toHaveURL(/\/help\/requests\/t1001$/)
})

test('"It\'s about something else": the subject box only then; what was typed stays when switching and on reload', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.newTicket('CUSTOMER', 'Booking refund', 'My booking SB12 was cancelled by the salon.')
  await page.goto('/help?write=1')
  await expect(page.getByRole('radio', { name: /CLZ-1001/ })).toBeChecked()
  await page.getByLabel('Your message').fill('The offer price was not given at the salon.')
  await page.getByRole('radio', { name: /It's about something else/ }).check()
  await page.getByLabel(subjectBox).fill('Offer price')
  await page.getByRole('radio', { name: /CLZ-1001/ }).check()
  await expect(page.getByLabel(subjectBox)).toBeHidden()   // never sent with an add
  await expect(page.getByLabel('Your message')).toHaveValue('The offer price was not given at the salon.')
  await page.getByRole('radio', { name: /It's about something else/ }).check()
  await expect(page.getByLabel(subjectBox)).toHaveValue('Offer price')
  await page.reload()
  await expect(page.getByLabel('Your message')).toHaveValue('The offer price was not given at the salon.')
  await expect(page.getByRole('radio', { name: /It's about something else/ })).toBeChecked()
  await page.getByRole('button', { name: 'Send to support' }).click()
  await expect(page.getByRole('heading', { name: 'Sent: ticket CLZ-1002' })).toBeVisible()
  expect(api.tickets[1].subject).toBe('Offer price')
})

test('several open: newest first, none chosen, Send says why; "Show 1 more" moves the focus to the new card', async ({ page, context, api }) => {
  await signedIn(context, api)
  for (let i = 1; i <= 5; i++) {
    const t = api.newTicket('CUSTOMER', `Question ${i}`, `Question number ${i} for support.`)
    t.createdAt = new Date(Date.now() - (6 - i) * 3600_000).toISOString()
  }
  api.supportReplies(api.tickets[3], 'Which booking was it?')   // WAITING is still open
  api.supportRepliesAndResolves(api.tickets[0], 'Done.')        // resolved: not in the open list
  await page.goto('/help?write=1')
  await expect(page.getByText('You have 4 open requests')).toBeVisible()
  const radios = page.getByRole('radio')
  await expect(radios).toHaveCount(4)
  await expect(radios.nth(0)).toHaveAccessibleName(/CLZ-1005/)
  await expect(radios.nth(1)).toHaveAccessibleName(/CLZ-1004.*We replied/)
  await page.getByLabel('Your message').fill('About my booking yesterday.')
  await expect(page.getByLabel(subjectBox)).toBeHidden()
  const send = page.getByRole('button', { name: 'Send to support' })
  await expect(send).toBeDisabled()
  await expect(send).toHaveAttribute('aria-describedby', 'help-send-hint')
  await expect(page.locator('#help-send-hint')).toHaveText(/First tap the request this is about/)
  await page.getByRole('button', { name: 'Show 1 more' }).click()
  await expect(page.getByRole('radio', { name: /CLZ-1002/ })).toBeFocused()
  await page.getByRole('radio', { name: /CLZ-1002/ }).check()
  await page.getByRole('button', { name: 'Add to CLZ-1002' }).click()
  await expect(page.getByRole('heading', { name: 'Added to CLZ-1002' })).toBeVisible()
})

test('open requests sent at the same moment come in the backend\'s order (created_at DESC, then id), from the fake backend and on screen', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/help')
  const older = api.newTicket('CUSTOMER', 'Older', 'Sent an hour before the other two.')
  const first = api.newTicket('CUSTOMER', 'Same moment A', 'Sent at the same moment as B.')
  const second = api.newTicket('CUSTOMER', 'Same moment B', 'Sent at the same moment as A.')
  const at = new Date(Date.now() - 3600_000).toISOString()
  older.createdAt = new Date(Date.now() - 2 * 3600_000).toISOString()
  first.createdAt = at
  second.createdAt = at
  await expect.poll(() => api.calls.some((c) => c.auth)).toBe(true)
  const auth = api.calls.filter((c) => c.auth).at(-1)!.auth!
  const ids = await page.evaluate(async (a) => {
    const r = await fetch('http://api.test/api/v1/helpdesk/tickets?open=true', { headers: { Authorization: a } })
    return ((await r.json()) as { id: string }[]).map((x) => x.id)
  }, auth)
  // TicketStore.openOfRequester: the same moment, the lower id first; then the older one
  expect(first.id < second.id).toBe(true)
  expect(ids.filter((id) => [older.id, first.id, second.id].includes(id))).toEqual([first.id, second.id, older.id])
  // and the picker shows them in that order
  await page.goto('/help?write=1')
  const radios = page.getByRole('radio')
  await expect(radios.nth(0)).toHaveAccessibleName(new RegExp(first.number))
  await expect(radios.nth(1)).toHaveAccessibleName(new RegExp(second.number))
  await expect(radios.nth(2)).toHaveAccessibleName(new RegExp(older.number))
})

test("another app's request or a quiet one is listed (with its label) but never chosen for them", async ({ page, context, api }) => {
  await signedIn(context, api)
  api.newTicket('PARTNER', 'Payout for my salon', 'My payout for last week has not arrived yet.')
  await page.goto('/help?write=1')
  await expect(page.getByRole('radio', { name: /CLZ-1001/ })).not.toBeChecked()
  await expect(page.getByText('From the Clozest Partner app')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Send to support' })).toBeDisabled()

  // This app's, but nobody wrote on it for 8 days: not chosen either
  api.tickets[0].app = 'CUSTOMER'
  api.tickets[0].lastMessageAt = new Date(Date.now() - 8 * 86_400_000).toISOString()
  await page.reload()
  await expect(page.getByRole('radio', { name: /CLZ-1001/ })).not.toBeChecked()
})

test('a link that filled the subject (a screen) never chooses for them; an error link starts a new request', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.newTicket('CUSTOMER', 'Booking refund', 'My booking SB12 was cancelled by the salon.')
  await page.goto('/help?about=My%20bookings&keep=1&write=1&from=bookings')
  await expect(page.getByRole('radio', { name: /CLZ-1001/ })).not.toBeChecked()
  await expect(page.getByRole('button', { name: 'Send to support' })).toBeDisabled()

  await page.evaluate(() => localStorage.removeItem('ad.helpDraft.u1'))
  await page.goto('/help?about=A%20problem%20in%20the%20app&text=The%20app%20said%3A%20Something%20went%20wrong&write=1')
  await expect(page.getByRole('radio', { name: /It's about something else/ })).toBeChecked()
  await expect(page.getByLabel(subjectBox)).toHaveValue('A problem in the app')
  await page.getByRole('button', { name: 'Send to support' }).click()
  await expect(page.getByRole('heading', { name: 'Sent: ticket CLZ-1002' })).toBeVisible()
  expect(api.tickets[0].messages).toHaveLength(1)   // nothing went into the open request
})

test('adding with a link\'s subject: "About: …" (the screen goes as about, never as words), Remove takes it off', async ({ page, context, api }) => {
  await signedIn(context, api)
  const t = api.newTicket('CUSTOMER', 'Bad haircut', 'The barber cut it too short.')
  await page.goto('/help?about=My%20bookings&keep=1&write=1&from=bookings')
  await page.getByRole('radio', { name: /CLZ-1001/ }).check()
  await expect(page.getByText('About: My bookings')).toBeVisible()
  await page.locator('#help-files').setInputFiles({ name: 'cut.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0]) })
  await expect(page.getByText(/Attached/)).toBeVisible()
  await expect(page.getByText('Words are optional with a file.')).toBeVisible()
  await page.getByRole('button', { name: 'Add to CLZ-1001' }).click()
  await expect(page.getByRole('heading', { name: 'Added to CLZ-1001' })).toBeVisible()
  const last = t.messages.at(-1)!
  expect(last.body).toBe('')
  expect(last.about).toBe('bookings')
  expect(last.files).toHaveLength(1)

  const u = api.newTicket('CUSTOMER', 'Offer price', 'The offer price was not given.')
  api.tickets[0].status = 'RESOLVED'
  await page.goto('/help?about=My%20bookings&keep=1&write=1&from=bookings')
  await page.getByRole('radio', { name: /CLZ-1002/ }).check()
  await page.getByRole('button', { name: 'Remove "My bookings"' }).click()
  await expect(page.getByText('About: My bookings')).toBeHidden()
  await page.getByLabel('Your message').fill('Still waiting on this.')
  await page.getByRole('button', { name: 'Add to CLZ-1002' }).click()
  await expect(page.getByRole('heading', { name: 'Added to CLZ-1002' })).toBeVisible()
  expect(u.messages.at(-1)!.about ?? null).toBeNull()
})

test('resolved by support while the form is open: the warning comes into view with the focus, and the new subject names it', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.setViewportSize({ width: 360, height: 640 })
  const t = api.newTicket('CUSTOMER', 'Booking refund', 'My booking SB12 was cancelled by the salon.')
  await page.goto('/help?write=1')
  await expect(page.getByRole('radio', { name: /CLZ-1001/ })).toBeChecked()
  await page.getByLabel('Your message').fill('Also, the salon was rude.')
  api.supportRepliesAndResolves(t, 'Refunded.')
  await page.getByRole('button', { name: 'Add to CLZ-1001' }).click()
  const warning = page.locator('#help-fellback')
  await expect(warning).toHaveText('CLZ-1001 is resolved now, so this will go as a new request. What you wrote is kept.')
  await expect(warning).toBeFocused()
  await expect(warning).toBeInViewport()
  expect(t.messages.filter((m) => !m.fromSupport)).toHaveLength(1)
  await expect(page.getByLabel(subjectBox)).toHaveValue('About CLZ-1001: Booking refund')
  await expect(page.getByLabel('Your message')).toHaveValue('Also, the salon was rude.')
  await page.getByRole('button', { name: 'Send to support' }).click()
  await expect(page.getByRole('heading', { name: 'Sent: ticket CLZ-1002' })).toBeVisible()
  expect(api.tickets[1].subject).toBe('About CLZ-1001: Booking refund')
})

test('409 TICKET_CLOSED (the re-check could not be read): a new request with the words kept', async ({ page, context, api }) => {
  await signedIn(context, api)
  const t = api.newTicket('CUSTOMER', 'Booking refund', 'My booking SB12 was cancelled by the salon.')
  await page.goto('/help?write=1')
  await expect(page.getByRole('radio', { name: /CLZ-1001/ })).toBeChecked()
  await page.getByLabel('Your message').fill('One more detail here.')
  t.status = 'RESOLVED'
  t.resolvedAt = new Date(Date.now() - 8 * 86_400_000).toISOString()
  api.failMyRequests = 1   // the check before adding answers 503, so the add itself meets the closed request
  await page.getByRole('button', { name: 'Add to CLZ-1001' }).click()
  await expect(page.locator('#help-fellback')).toHaveText(/CLZ-1001 is resolved now/)
  await expect(page.getByLabel('Your message')).toHaveValue('One more detail here.')
  expect(t.messages).toHaveLength(1)
})

test('not theirs any more: the re-check (404) and the add itself (404) both turn it into a new request, saying so', async ({ page, context, api }) => {
  await signedIn(context, api)
  const t = api.newTicket('CUSTOMER', 'Booking refund', 'My booking SB12 was cancelled by the salon.')
  await page.goto('/help?write=1')
  await expect(page.getByRole('radio', { name: /CLZ-1001/ })).toBeChecked()
  await page.getByLabel('Your message').fill('One more detail here.')
  t.owner = 'someone-else'
  await page.getByRole('button', { name: 'Add to CLZ-1001' }).click()
  await expect(page.locator('#help-fellback')).toHaveText("We couldn't find CLZ-1001, so this will go as a new request. What you wrote is kept.")

  // The add's own 404 (the re-check couldn't be read)
  t.owner = api.user.id
  await page.evaluate(() => localStorage.removeItem('ad.helpDraft.u1'))
  await page.goto('/help?write=1')
  await expect(page.getByRole('radio', { name: /CLZ-1001/ })).toBeChecked()
  await page.getByLabel('Your message').fill('One more detail here.')
  api.failMyRequests = 1
  t.owner = 'someone-else'
  await page.getByRole('button', { name: 'Add to CLZ-1001' }).click()
  await expect(page.locator('#help-fellback')).toHaveText(/We couldn't find CLZ-1001/)
  await expect(page.getByLabel('Your message')).toHaveValue('One more detail here.')
})

test("another account's open request is never offered", async ({ page, context, api }) => {
  await signedIn(context, api)
  api.addOthersTicket()
  await page.goto('/help?write=1')
  await expect(page.getByLabel(subjectBox)).toBeVisible()
  await expect(page.getByRole('radio')).toHaveCount(0)
})

test('a lost answer with a photo: read again, found sent, never sent twice (no "already sent")', async ({ page, context, api }) => {
  await signedIn(context, api)
  const t = api.newTicket('CUSTOMER', 'Bad haircut', 'The barber cut it too short.')
  await page.goto('/help?write=1')
  await expect(page.getByRole('radio', { name: /CLZ-1001/ })).toBeChecked()
  await page.locator('#help-files').setInputFiles({ name: 'cut.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0]) })
  await expect(page.getByText(/Attached/)).toBeVisible()
  await page.getByLabel('Your message').fill('Here is the photo.')
  api.loseNextAddAnswer = true
  await page.getByRole('button', { name: 'Add to CLZ-1001' }).click()
  await expect(page.getByRole('heading', { name: 'Added to CLZ-1001' })).toBeVisible()
  expect(t.messages.filter((m) => m.body === 'Here is the photo.')).toHaveLength(1)
  expect(adds(api)).toHaveLength(1)
})

test('20 messages in an hour: the add is refused with the reason and the words kept', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.newTicket('CUSTOMER', 'Booking refund', 'My booking SB12 was cancelled by the salon.')
  api.addedThisHour = 20
  await page.goto('/help?write=1')
  await expect(page.getByRole('radio', { name: /CLZ-1001/ })).toBeChecked()
  await page.getByLabel('Your message').fill('One more thing.')
  await page.getByRole('button', { name: 'Add to CLZ-1001' }).click()
  await expect(page.getByText(/You've written a lot in the last hour.*What you wrote is kept here/)).toBeVisible()
  await expect(page.getByLabel('Your message')).toHaveValue('One more thing.')
})

test('a slow list: never blocks writing; the new-request form after a moment, the picker (nothing chosen) when it comes', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.newTicket('CUSTOMER', 'Booking refund', 'My booking SB12 was cancelled by the salon.')
  api.openDelayMs = 5_000
  await page.goto('/help?write=1')
  // Checking: no subject box beside a greyed Send
  await expect(page.locator('#help-send-hint')).toHaveText('Checking your open requests…')
  await expect(page.getByLabel(subjectBox)).toBeHidden()
  await expect(page.getByLabel(subjectBox)).toBeVisible({ timeout: 4_000 })   // after about 2 s
  await page.getByLabel(subjectBox).fill('Bookings page')
  await page.getByLabel('Your message').fill('The app shows an error on bookings.')
  // The list comes after they typed: it stays a new request, the subject stays and Send stays ready
  await expect(page.getByRole('radio', { name: /CLZ-1001/ })).toBeVisible({ timeout: 8_000 })
  await expect(page.getByRole('radio', { name: /CLZ-1001/ })).not.toBeChecked()
  await expect(page.getByRole('radio', { name: /It's about something else/ })).toBeChecked()
  await expect(page.getByLabel(subjectBox)).toHaveValue('Bookings page')
  await expect(page.getByRole('button', { name: 'Send to support' })).toBeEnabled()
  await expect(page.getByLabel('Your message')).toHaveValue('The app shows an error on bookings.')
})

test('My requests can\'t be read (503): the normal new-request form, which still sends', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.newTicket('CUSTOMER', 'Booking refund', 'My booking SB12 was cancelled by the salon.')
  api.failMyRequests = 20
  await page.goto('/help?write=1')
  await expect(page.getByLabel(subjectBox)).toBeVisible({ timeout: 6_000 })
  await expect(page.getByRole('radio')).toHaveCount(0)
  await page.getByLabel('Your message').fill('The app shows an error on bookings.')
  await page.getByRole('button', { name: 'Send to support' }).click()
  await expect(page.getByRole('heading', { name: 'Sent: ticket CLZ-1002' })).toBeVisible()
})

test('offline at Send: says so at once, sends nothing, keeps the words', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.newTicket('CUSTOMER', 'Booking refund', 'My booking SB12 was cancelled by the salon.')
  await page.goto('/help?write=1')
  await expect(page.getByRole('radio', { name: /CLZ-1001/ })).toBeChecked()
  await page.getByLabel('Your message').fill('Any news on the refund?')
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Add to CLZ-1001' }).click()
  await expect(page.getByText("You're offline. What you wrote is kept: send it when you're connected.")).toBeVisible()
  expect(adds(api)).toHaveLength(0)
  await context.setOffline(false)
  await page.getByRole('button', { name: 'Add to CLZ-1001' }).click()
  await expect(page.getByRole('heading', { name: 'Added to CLZ-1001' })).toBeVisible()
})

test('two tabs sending the same words to the same request: kept once', async ({ page, context, api }) => {
  await signedIn(context, api)
  const t = api.newTicket('CUSTOMER', 'Booking refund', 'My booking SB12 was cancelled by the salon.')
  const other = await context.newPage()
  for (const p of [page, other]) {
    await p.goto('/help?write=1')
    await expect(p.getByRole('radio', { name: /CLZ-1001/ })).toBeChecked()
    await p.getByLabel('Your message').fill('Any news on the refund?')
  }
  await page.getByRole('button', { name: 'Add to CLZ-1001' }).click()
  await expect(page.getByRole('heading', { name: 'Added to CLZ-1001' })).toBeVisible()
  await other.getByRole('button', { name: 'Add to CLZ-1001' }).click()
  await expect(other.getByRole('heading', { name: 'Added to CLZ-1001' })).toBeVisible()
  expect(t.messages.filter((m) => m.body === 'Any news on the refund?')).toHaveLength(1)
})

for (const width of [360, 390]) {
  test(`at ${width} px, a long Telugu subject wraps in full and nothing runs off the screen`, async ({ page, context, api }) => {
    await signedIn(context, api)
    api.user.language = 'te'
    await context.addInitScript(() => localStorage.setItem('language', 'te'))
    await page.setViewportSize({ width, height: 640 })
    const long = 'నిన్న సాయంత్రం బుక్ చేసిన హెయిర్‌కట్ అపాయింట్‌మెంట్ సెలూన్ వాళ్లు చెప్పకుండానే రద్దు చేశారు, డబ్బులు తిరిగి రాలేదు'
    api.newTicket('CUSTOMER', long, 'సెలూన్ నా బుకింగ్ రద్దు చేసింది.')
    api.newTicket('PARTNER', 'ఆఫర్ ధర', 'ఆఫర్ ధర ఇవ్వలేదు.')
    await page.goto('/help?write=1')
    await expect(page.getByText(long)).toBeVisible()
    await expect(page.getByText(text('te', 'help.somethingElse'), { exact: true })).toBeVisible()
    await expect(page.getByText(text('te', 'help.sourcePartner'))).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBe(0)
    if (width === 360) await shot(page, 'several-te-360')
    await page.getByRole('radio', { name: /CLZ-1001/ }).check()
    await expect(page.getByRole('button', { name: text('te', 'help.addToNumber', { number: 'CLZ-1001' }) })).toBeVisible()
    for (const box of await page.getByRole('radio').all()) {
      const r = await box.locator('xpath=ancestor::label').boundingBox()
      expect(r!.x + r!.width).toBeLessThanOrEqual(width)
      expect(r!.height).toBeGreaterThanOrEqual(48)
    }
    const attach = await page.getByRole('button', { name: new RegExp(text('te', 'help.addFile')) }).boundingBox()
    expect(attach!.height).toBeGreaterThanOrEqual(44)
    if (width === 360) await shot(page, 'chosen-te-360')
  })
}

test('English at 360 x 640: one open request, chosen; the confirmation', async ({ page, context, api }) => {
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

test('round 3: a re-read that hangs never blocks: after a few seconds Send works again, and the second tap is kept once', async ({ page, context, api }) => {
  await signedIn(context, api)
  const t = api.newTicket('CUSTOMER', 'Booking refund', 'My booking SB12 was cancelled by the salon.')
  await page.goto('/help?write=1')
  await expect(page.getByRole('radio', { name: /CLZ-1001/ })).toBeChecked()
  await page.getByLabel('Your message').fill('Any news on the refund?')
  api.loseNextAddAnswer = true
  api.oneDelayMs = 20_000
  await page.getByRole('button', { name: 'Add to CLZ-1001' }).click()
  await expect(page.getByText(/What you wrote is kept here/)).toBeVisible({ timeout: 10_000 })
  await expect(page.getByLabel('Your message')).toHaveValue('Any news on the refund?')
  api.oneDelayMs = 0
  await page.getByRole('button', { name: 'Add to CLZ-1001' }).click()
  await expect(page.getByRole('heading', { name: 'Added to CLZ-1001' })).toBeVisible()
  expect(t.messages.filter((m) => m.body === 'Any news on the refund?')).toHaveLength(1)
})

test('round 3: several open and none chosen: Write to us puts the focus on the first request card', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.newTicket('CUSTOMER', 'Question one', 'Question number one for support.')
  api.newTicket('CUSTOMER', 'Question two', 'Question number two for support.')
  await page.goto('/help')
  await page.getByRole('button', { name: 'Write to us' }).click()
  await expect(page.getByRole('radio').first()).toBeFocused()
})

test('round 3: a screen key the backend would refuse is never sent', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/help?write=1&from=Bookings%20Page')
  await page.getByLabel('Your message').fill('The app shows an error on bookings.')
  await page.getByRole('button', { name: 'Send to support' }).click()
  await expect(page.getByRole('heading', { name: 'Sent: ticket CLZ-1001' })).toBeVisible()
  expect(api.tickets[0].messages[0].about ?? null).toBeNull()
})

test('round 3: a request resolved over a week ago offers a new request instead of "Write again", carrying its subject', async ({ page, context, api }) => {
  await signedIn(context, api)
  const t = api.newTicket('CUSTOMER', 'Booking refund', 'My booking SB12 was cancelled by the salon.')
  t.status = 'RESOLVED'
  t.resolvedAt = new Date(Date.now() - 8 * 86_400_000).toISOString()
  await page.goto(`/help/requests/${t.id}`)
  await expect(page.getByText(/^Resolved on .*Need more help\? Start a new request/)).toBeVisible()
  await expect(page.getByLabel('Write again (opens it again)')).toBeHidden()
  await page.getByRole('button', { name: 'Start a new request' }).click()
  await expect(page).toHaveURL(/\/help\?write=1$/)
  await expect(page.getByLabel(subjectBox)).toHaveValue('About CLZ-1001: Booking refund')
  await expect(page.getByLabel('Your message')).toBeFocused()
})

test('round 3: opened again 3 times today (429 TOO_MANY_REOPENS) on My request: the reason, and a new request with the words', async ({ page, context, api }) => {
  await signedIn(context, api)
  const t = api.newTicket('CUSTOMER', 'Booking refund', 'My booking SB12 was cancelled by the salon.')
  t.status = 'RESOLVED'
  t.resolvedAt = new Date().toISOString()
  t.reopens = [0, 1, 2].map(() => new Date().toISOString())
  await page.goto(`/help/requests/${t.id}`)
  await page.getByLabel('Write again (opens it again)').fill('It happened again today.')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByText(/opened again several times today/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start a new request' })).toBeFocused()
  await page.getByRole('button', { name: 'Start a new request' }).click()
  await expect(page.getByLabel('Your message')).toHaveValue('It happened again today.')
  await expect(page.getByRole('radio', { name: /It's about something else/ }).or(page.getByLabel(subjectBox))).toBeVisible()
})

test('round 3: a request whose message support moved says where it went', async ({ page, context, api }) => {
  await signedIn(context, api)
  const t = api.newTicket('CUSTOMER', 'Booking refund', 'My booking SB12 was cancelled by the salon.')
  const u = api.newTicket('CUSTOMER', 'My payout', 'Different problem: my payout did not come.')
  api.movedTo[t.id] = [{ ticketId: u.id, number: u.number, at: new Date().toISOString() }]
  await page.goto(`/help/requests/${t.id}`)
  await expect(page.getByText(/Our team moved some of your messages to CLZ-1002/)).toBeVisible()
  await page.getByRole('link', { name: 'Open it' }).click()
  await expect(page).toHaveURL(new RegExp(`/help/requests/${u.id}$`))
})

test('round 3: resolved meanwhile, "Not needed? Discard" (keyboard, one confirm) clears only this draft, never a sent message', async ({ page, context, api }) => {
  await signedIn(context, api)
  const t = api.newTicket('CUSTOMER', 'Booking refund', 'My booking SB12 was cancelled by the salon.')
  await page.goto('/help?write=1')
  await expect(page.getByRole('radio', { name: /CLZ-1001/ })).toBeChecked()
  await page.getByLabel('Your message').fill('Also, the salon was rude.')
  api.supportRepliesAndResolves(t, 'Refunded.')
  await page.getByRole('button', { name: 'Add to CLZ-1001' }).click()
  await expect(page.locator('#help-fellback')).toBeFocused()
  // The next stop with Tab, at least 44 px tall
  await page.keyboard.press('Tab')
  const discard = page.getByRole('button', { name: 'Not needed? Discard' })
  await expect(discard).toBeFocused()
  expect((await discard.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  // One confirm: "Keep it" keeps everything
  await page.keyboard.press('Enter')
  await expect(page.getByText("Discard what you wrote here? Nothing you've already sent is changed.")).toBeFocused()
  await page.getByRole('button', { name: 'Keep it' }).click()
  await expect(discard).toBeFocused()   // back where they were
  await expect(page.getByLabel('Your message')).toHaveValue('Also, the salon was rude.')
  // Esc closes the confirm the same way
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Keep it' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Keep it' })).toBeHidden()
  await expect(discard).toBeFocused()
  // Discard: the words, the subject and the saved draft go; nothing sent is touched, nothing new is sent
  await discard.click()
  await page.getByRole('button', { name: 'Discard', exact: true }).click()
  await expect(page.getByLabel('Your message')).toHaveValue('')
  await expect(page.getByLabel('Your message')).toBeFocused()
  await expect(page.getByLabel(subjectBox)).toHaveValue('')
  await expect(discard).toBeHidden()
  // Nothing is kept now: the warning no longer says so
  await expect(page.locator('#help-fellback')).toHaveText('CLZ-1001 is resolved now, so this will go as a new request.')
  expect(api.tickets).toHaveLength(1)
  expect(t.messages.map((m) => m.body)).toEqual(['My booking SB12 was cancelled by the salon.', 'Refunded.'])
  await page.reload()
  await expect(page.getByLabel('Your message')).toHaveValue('')
})

test('round 3: "Start a new request" never replaces an unsent Need help draft: it stays, and they are asked', async ({ page, context, api }) => {
  await signedIn(context, api)
  const t = api.newTicket('CUSTOMER', 'Booking refund', 'My booking SB12 was cancelled by the salon.')
  t.status = 'RESOLVED'
  t.resolvedAt = new Date(Date.now() - 8 * 86_400_000).toISOString()
  await page.goto(`/help/requests/${t.id}`)
  await page.evaluate(
    ([key]) => localStorage.setItem(key, JSON.stringify({ subject: 'My payout', message: 'My payout for last week has not come yet.' })),
    [`ad.helpDraft.${api.user.id}`],
  )
  await page.getByRole('button', { name: 'Start a new request' }).click()
  await expect(page).toHaveURL(/\/help\?write=1$/)
  // Their draft is kept, and the choice is theirs
  await expect(page.getByText("You had started a message before: it's kept below.")).toBeVisible()
  await expect(page.getByLabel('Your message')).toHaveValue('My payout for last week has not come yet.')
  await expect(page.getByLabel(subjectBox)).toHaveValue('My payout')
  await expect(page.getByLabel('Your message')).toBeFocused()
  // "Keep mine" keeps it as it is
  await page.getByRole('button', { name: 'Keep mine' }).click()
  await expect(page.getByText("You had started a message before: it's kept below.")).toBeHidden()
  await expect(page.getByLabel('Your message')).toHaveValue('My payout for last week has not come yet.')
  // Back again: this time they start the new one
  await page.goto(`/help/requests/${t.id}`)
  await page.getByRole('button', { name: 'Start a new request' }).click()
  await page.getByRole('button', { name: /Start a new one about .About CLZ-1001: Booking refund./ }).click()
  await expect(page.getByLabel(subjectBox)).toHaveValue('About CLZ-1001: Booking refund')
  await expect(page.getByLabel('Your message')).toHaveValue('')
  // Handed over once: a later visit to Need help doesn't ask again
  await page.goto('/help?write=1')
  await expect(page.getByText("You had started a message before: it's kept below.")).toBeHidden()
})

test('round 3: words typed on a closed request are never lost: a reload at every step, Keep mine, then Start a new one', async ({ page, context, api }) => {
  await signedIn(context, api)
  const t = api.newTicket('CUSTOMER', 'Booking refund', 'My booking SB12 was cancelled by the salon.')
  t.status = 'RESOLVED'
  t.resolvedAt = new Date().toISOString()
  t.reopens = [0, 1, 2].map(() => new Date().toISOString())   // a 4th reopen today is refused (429)
  await page.goto(`/help/requests/${t.id}`)
  await page.evaluate(
    ([key]) => localStorage.setItem(key, JSON.stringify({ subject: 'My payout', message: 'My payout for last week has not come yet.' })),
    [`ad.helpDraft.${api.user.id}`],
  )
  const words = 'It happened again today.'
  const box = page.getByLabel('Write again (opens it again)')
  const refused = async () => {
    await page.getByRole('button', { name: 'Send' }).click()
    await expect(page.getByText(/opened again several times today/)).toBeVisible()
  }
  await box.fill(words)
  await refused()
  // Refused: their words are shown, not sent
  await expect(page.getByText("What you wrote here (not sent yet):")).toBeVisible()
  await expect(page.getByText(words, { exact: true })).toBeVisible()
  // 1. Reload on the request: the words are still in its box
  await page.reload()
  await expect(box).toHaveValue(words)
  await refused()
  await page.getByRole('button', { name: 'Start a new request' }).click()
  const asked = page.getByText("You had started a message before: it's kept below.")
  await expect(asked).toBeVisible()
  // 2. Reload while asked: still asked, their draft still there
  await page.reload()
  await expect(asked).toBeVisible()
  await expect(page.getByLabel('Your message')).toHaveValue('My payout for last week has not come yet.')
  // 3. Keep mine: theirs stays and gets the focus; a reload doesn't ask again
  await page.getByRole('button', { name: 'Keep mine' }).click()
  await expect(page.getByLabel('Your message')).toBeFocused()
  await page.reload()
  await expect(asked).toBeHidden()
  await expect(page.getByLabel('Your message')).toHaveValue('My payout for last week has not come yet.')
  // 4. The words typed on the closed request are still on its page
  await page.goto(`/help/requests/${t.id}`)
  await expect(box).toHaveValue(words)
  // 5. This time "Start a new one": the words move into Need help and survive a reload
  await refused()
  await page.getByRole('button', { name: 'Start a new request' }).click()
  await page.getByRole('button', { name: /Start a new one about/ }).click()
  await expect(page.getByLabel('Your message')).toHaveValue(words)
  await expect(page.getByLabel('Your message')).toBeFocused()
  await page.reload()
  await expect(asked).toBeHidden()
  await expect(page.getByLabel('Your message')).toHaveValue(words)
  await expect(page.getByLabel(subjectBox)).toHaveValue('About CLZ-1001: Booking refund')
  // 6. Sent: then (and only then) the closed request's own draft goes
  await page.getByRole('button', { name: 'Send to support' }).click()
  await expect(page.getByRole('heading', { name: /^Sent: ticket CLZ-100\d$/ })).toBeVisible()
  await page.goto(`/help/requests/${t.id}`)
  await expect(box).toHaveValue('')
})

test('an add says which app it was sent from, so support names the right screen', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.newTicket('CUSTOMER', 'Booking refund', 'My booking SB12 was cancelled by the salon.')
  await page.goto('/help?write=1')
  await expect(page.getByRole('radio', { name: /CLZ-1001/ })).toBeChecked()
  await page.getByLabel('Your message').fill('Any news on the refund?')
  await page.getByRole('button', { name: 'Add to CLZ-1001' }).click()
  await expect(page.getByRole('heading', { name: 'Added to CLZ-1001' })).toBeVisible()
  expect(adds(api)[0].body).toMatchObject({ app: 'CUSTOMER' })
})
