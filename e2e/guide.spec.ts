import { addDays, istInstant, todayIst } from './mockApi'
import { expect, signedIn, test, languageKept } from './helpers'
import type { Page } from '@playwright/test'

/** The Help button in the title bar (exact: "Need help with this booking?" is a link too). */
const help = (page: Page) => page.getByRole('link', { name: /^Help/ })
const chatReads = (calls: { method: string; path: string }[]) =>
  calls.filter((c) => c.method === 'GET' && c.path === '/api/v1/helpdesk/chat/state').length
const box = (page: Page) => page.getByRole('textbox', { name: 'Type a message' })

test('Help is at the top right of every screen, says where it came from, and is not on the help screens', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.setViewportSize({ width: 360, height: 640 })
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(addDays(todayIst(), 1), '10:00')))

  for (const path of ['/', '/bookings', '/profile', '/salons/s1', '/places', '/notifications', '/bookings/b1']) {
    await page.goto(path)
    const button = help(page)
    await expect(button).toBeVisible()
    // Fully on screen on a small phone, and never on top of the bell
    const box = (await button.boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(360)
    expect(box.height).toBeGreaterThanOrEqual(44)
  }
  await page.goto('/')
  const bell = (await page.getByRole('link', { name: 'Messages' }).boundingBox())!
  const button = (await help(page).boundingBox())!
  expect(button.x + button.width).toBeLessThanOrEqual(bell.x)

  // A salon's page: Help knows the screen, and the chat sends it along (a key, never words)
  await page.goto('/salons/s1')
  await help(page).click()
  await expect(page).toHaveURL(/\/help\?about=Salon/)
  await expect(page.getByRole('heading', { name: 'Chat with us' })).toBeVisible()
  await expect(help(page)).toHaveCount(0)
  await page.getByRole('link', { name: 'Start chat' }).click()
  await box(page).fill('A question about this salon')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect.poll(() => api.chat.received[0]?.about).toMatch(/^salons\//)

  // A booking's page: that booking
  await page.goto('/bookings/b1')
  await help(page).click()
  await page.getByRole('link', { name: /Start chat|Open chat/ }).click()
  await box(page).fill('A question about this booking')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect.poll(() => api.chat.received[1]?.about).toMatch(/^bookings\//)

  // Not on the chat or the old addresses of My requests (they lead to the chat)
  await page.goto('/help/requests')
  await expect(page).toHaveURL(/\/help\/chat/)
  await expect(help(page)).toHaveCount(0)
})

test('a long salon name wraps under the title bar without pushing Help off a 360 px screen', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.setViewportSize({ width: 360, height: 640 })
  api.salonName = 'Shine Unisex Salon and Spa for Men, Women and Kids, Sector 62 Branch'
  await page.goto('/salons/s1')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Shine Unisex Salon and Spa')
  const box = (await help(page).boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(360)
})

test('signed out, Help goes to the public Contact page, and nothing asks for requests', async ({ page, api, context }) => {
  await languageKept(context)
  await page.goto('/signin')
  await expect(help(page)).toBeVisible()
  await help(page).click()
  await expect(page).toHaveURL(/\/contact$/)
  await expect(help(page)).toHaveCount(0)
  await page.goto('/signin/recover')
  await help(page).click()
  await expect(page).toHaveURL(/\/contact$/)
  expect(chatReads(api.calls)).toBe(0)
})

test('"Support replied": a count on Help until the reply is read; one read, not one per screen', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.chat.mine('My booking was cancelled by the salon.', { at: new Date(Date.now() - 600_000).toISOString() })
  api.chat.readSeq = 1
  api.chat.supportWrites('We have noted it.')
  await page.goto('/profile')
  await expect(page.getByRole('link', { name: 'Help Support replied to you (1)' })).toBeVisible()
  // Moving around the app doesn't ask again (cached for 2 minutes; no polling)
  await page.getByRole('link', { name: 'Bookings' }).click()
  await expect(page.getByRole('link', { name: 'Help Support replied to you (1)' })).toBeVisible()
  await page.getByRole('link', { name: 'You', exact: true }).click()
  await expect(help(page)).toBeVisible()
  expect(chatReads(api.calls)).toBe(1)

  // Help shows the reply itself, with the way in
  await help(page).click()
  await expect(page.getByText('New reply')).toBeVisible()
  await expect(page.getByText('We have noted it.')).toBeVisible()
  await page.getByRole('link', { name: 'Open chat' }).click()
  await expect(page.getByText('We have noted it.')).toBeVisible()
  await expect.poll(() => api.chat.readSeq).toBe(2)
  await page.goto('/profile')
  await expect(help(page)).toHaveAccessibleName('Help')

  // A new reply later brings it back
  api.chat.supportWrites('And the refund is on its way.')
  await page.reload()
  await expect(page.getByRole('link', { name: 'Help Support replied to you (1)' })).toBeVisible()
})

test('a reply that also solves the request: the count shows until it is read', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.chat.mine('My booking was cancelled by the salon.', { at: new Date(Date.now() - 600_000).toISOString() })
  api.chat.readSeq = 1
  api.chat.supportWrites('The refund is done. Closing this.', { resolves: true })
  await page.goto('/profile')
  await expect(page.getByRole('link', { name: 'Help Support replied to you (1)' })).toBeVisible()
  await help(page).click()
  await page.getByRole('link', { name: 'Open chat' }).click()
  await expect(page.getByText('The refund is done. Closing this.')).toBeVisible()
  await expect(page.getByText(/Solved on/)).toBeVisible()
  await page.goto('/profile')
  await expect(help(page)).toHaveAccessibleName('Help')
})

test('with the email pending, Help and the chat work all the same', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.user = { ...api.user, email: null, emailVerified: false }
  const session = api.savedSession()
  await context.addInitScript((s) => {
    if (localStorage.getItem('e2e.pending')) return
    localStorage.setItem('e2e.pending', '1')
    localStorage.setItem('ad.session', s)
  }, session)
  await page.goto('/profile')
  await expect(help(page)).toBeVisible()
  await help(page).click()
  await expect(page.getByRole('heading', { name: 'Chat with us' })).toBeVisible()
  await page.getByRole('link', { name: 'Start chat' }).click()
  await box(page).fill('Hello, I have no email yet')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByText(/· Sent$/)).toBeVisible()
})

test('a Help button never replaces what was already typed in the chat', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/help/chat')
  await box(page).fill('Half written about the refund')
  await page.goto('/salons/s1')
  await help(page).click()
  await page.getByRole('link', { name: /Start chat|Open chat/ }).click()
  // The draft opens at once, as it was
  await expect(box(page)).toHaveValue('Half written about the refund')
})

test('the answers: search, read, and "Take me there"; nothing found offers to ask us', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/help')
  // The chat first, then the answers, then Contact
  const chat = (await page.getByRole('link', { name: 'Start chat' }).boundingBox())!
  const contact = (await page.getByRole('link', { name: 'Contact', exact: true }).boundingBox())!
  const quick = (await page.getByRole('link', { name: /^Common questions/ }).boundingBox())!
  expect(chat.y).toBeLessThan(quick.y)
  expect(quick.y).toBeLessThan(contact.y)
  await page.getByRole('link', { name: /^Common questions/ }).click()
  await expect(page.getByRole('heading', { name: 'How do I…?' })).toBeVisible()

  await page.getByRole('button', { name: 'What if I miss a booking?' }).click()
  await expect(page.getByText(/3 within 60 days stop online booking for 30 days/)).toBeVisible()

  await page.getByLabel('Search the answers').fill('free cancel')
  await expect(page.getByText(/Cancelling is free until 1 hour before the start/)).toBeVisible()
  await page.getByRole('button', { name: 'Take me there →' }).first().click()
  await expect(page).toHaveURL(/\/bookings$/)

  await page.goto('/help/answers')
  await page.getByLabel('Search the answers').fill('zzzz')
  await expect(page.getByText('No answer for that yet.')).toBeVisible()
  await page.getByRole('button', { name: 'Ask us instead' }).click()
  await expect(box(page)).toHaveValue('zzzz')
  await box(page).fill('')

  // "No salons near me": tell us the area, the chat starts with the same words as Home's "Let us know"
  await page.goto('/help/answers')
  await page.getByRole('button', { name: 'There are no salons near me. What can I do?' }).click()
  await page.getByRole('button', { name: 'Tell us your area →' }).click()
  await expect(box(page)).toHaveValue(/^Please add salons near me/)

  // The language answer opens Profile at the language
  await page.goto('/help/answers')
  await page.getByRole('button', { name: 'How do I change the language?' }).click()
  await page.getByRole('button', { name: 'Take me there →' }).click()
  await expect(page).toHaveURL(/\/profile#language$/)
  await expect(page.locator('#language')).toBeInViewport()
})

test('the answers in Hindi; a Hindi reader may search in English', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.addInitScript(() => localStorage.setItem('language', 'hi'))
  await page.goto('/help/answers')
  await expect(page.getByRole('heading', { name: 'यह कैसे करें…?' })).toBeVisible()
  await page.getByRole('searchbox').fill('cancel')
  await expect(page.getByRole('button', { name: 'कब तक मुफ़्त में कैंसल कर सकते हैं?' })).toBeVisible()
})

test('an error screen offers to write to us, with the error already written in', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salonGone = true
  await page.goto('/salons/s1')
  await expect(page.getByText('This salon is not on Apni Dukan right now.')).toBeVisible()
  await expect(page.getByText('Still not working?')).toBeVisible()
  await page.getByRole('link', { name: 'Write to us' }).click()
  await page.getByRole('link', { name: 'Start chat' }).click()
  await expect(box(page)).toHaveValue(/On the screen \/salons\/s1 I see: "This salon is not on Apni Dukan right now\."/)
})

test('Profile: Help is the first card, Write to support opens the chat, the answers link opens the answers', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/profile')
  const helpCard = (await page.getByText('Need help?', { exact: true }).boundingBox())!
  const name = (await page.getByText('Riya Sharma').boundingBox())!
  expect(helpCard.y).toBeLessThan(name.y)
  await page.getByRole('link', { name: 'Write to support' }).click()
  await expect(box(page)).toBeVisible()
  await page.goto('/profile')
  await page.getByRole('link', { name: 'Common questions' }).click()
  await expect(page.getByRole('heading', { name: 'How do I…?' })).toBeVisible()
})

test('How booking works on Home for someone who never booked: the real rules, Got it stays gone', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/')
  const card = page.getByRole('region', { name: 'How booking works' })
  await expect(card).toBeVisible()
  // One line until tapped, so the search box and the salons stay on the first screen
  await expect(card.getByText('Pick a salon and tick services')).toBeHidden()
  await card.getByRole('button', { name: 'How booking works' }).click()
  await expect(card.getByRole('button', { name: 'How booking works' })).toHaveAttribute('aria-expanded', 'true')
  await expect(card.getByText('Pick a salon and tick services')).toBeVisible()
  await expect(card.getByText('At the salon, show your code and pay there')).toBeVisible()
  await expect(card).toContainText('Free to cancel until 1 hour before the start, and for 10 minutes after booking.')
  await expect(card).toContainText('3 in 60 days stop online booking for 30 days')
  // Above the salons
  const cardBox = (await card.boundingBox())!
  const firstSalon = (await page.getByText('Shine Unisex Salon').first().boundingBox())!
  expect(cardBox.y).toBeLessThan(firstSalon.y)
  await card.getByRole('button', { name: 'Got it' }).click()
  await expect(card).toBeHidden()
  await page.reload()
  await expect(page.getByText('Shine Unisex Salon').first()).toBeVisible()
  await expect(page.getByRole('region', { name: 'How booking works' })).toBeHidden()
})

test('How booking works is not shown to someone who has booked', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(addDays(todayIst(), 1), '10:00')))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Your booking' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'How booking works' })).toBeHidden()
})

test('first-time hints on the list and Pick a time: once per account; the salon page and the booking need none', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/')
  const listHint = page.getByRole('note').filter({ hasText: 'Tap a salon to see its photos, prices and free times.' })
  // One note at a time: it waits while How booking works stands above it
  await expect(page.locator('#salon-list a[data-salon]').first()).toBeVisible()
  await expect(listHint).toHaveCount(0)
  await page.getByRole('region', { name: 'How booking works' }).getByRole('button', { name: 'Got it' }).click()
  await expect(listHint).toBeVisible()
  await listHint.getByRole('button', { name: 'Got it' }).click()
  await expect(listHint).toBeHidden()
  await page.reload()
  await expect(page.locator('#salon-list a[data-salon]').first()).toBeVisible()
  await expect(listHint).toBeHidden()

  await page.goto('/salons/s1')
  await page.getByLabel(/Haircut/).check()
  await expect(page.getByRole('note')).toHaveCount(0)
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await expect(page.getByRole('note').filter({ hasText: 'Tap a day, then a free time.' })).toBeVisible()
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  await page.getByRole('button', { name: /^11:30 AM to / }).click()
  await page.getByRole('button', { name: /Continue with/ }).click()
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page).toHaveURL(/\/bookings\/b1/)
  await expect(page.getByText("You're booked!")).toBeVisible()
  await expect(page.getByRole('note')).toHaveCount(0)
  // Kept for this account only (another account on the phone still gets them)
  expect(await page.evaluate(() => localStorage.getItem('ad.guide.u1.hint.list'))).toBe('1')
})

test('"Tell me if an earlier time opens" is on screen without scrolling on a small phone', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto('/salons/s1')
  await page.getByLabel(/Haircut/).check()
  await page.getByLabel(/Beard trim/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  await page.getByRole('button', { name: /^11:30 AM to / }).click()
  await page.getByRole('button', { name: /Continue with/ }).click()
  await expect(page.getByRole('switch', { name: 'Tell me if an earlier time opens' })).toBeInViewport({ ratio: 1 })
  await expect(page.getByText('Tell me if an earlier time opens')).toBeInViewport({ ratio: 1 })
})

test('after a finished visit, once: come-back reminders and offer messages switched right there', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.completedVisit('b9')
  await page.goto('/')
  const tip = page.getByRole('region', { name: 'Want a reminder for next time?' })
  await expect(tip).toBeVisible()
  await expect(page.getByRole('region', { name: 'How booking works' })).toBeHidden()
  // One line, and "Book now" on the first screen; nothing is asked of the server until it is opened
  const line = tip.getByRole('button', { name: 'Want a reminder for next time?' })
  await expect(line).toHaveAttribute('aria-expanded', 'false')
  expect((await tip.boundingBox())!.height).toBeLessThan(60)
  await expect(tip.getByRole('switch')).toHaveCount(0)
  expect(api.calls.some((c) => c.path.includes('/salon-preferences'))).toBe(false)
  // What it opens isn't on the page yet, so nothing is named that isn't there
  await expect(line).not.toHaveAttribute('aria-controls')
  await line.click()
  await expect(page.locator(`#${await line.getAttribute('aria-controls')}`)).toBeVisible()
  await tip.getByRole('switch', { name: 'Come-back reminders' }).click()
  await expect(tip.getByRole('switch', { name: 'Come-back reminders' })).toHaveAttribute('aria-checked', 'false')
  await page.goto('/bookings/b9')
  await expect(page.getByRole('region', { name: 'Want a reminder for next time?' })).toBeVisible()
  await page.getByRole('region', { name: 'Want a reminder for next time?' }).getByRole('button', { name: 'Got it' }).press('Enter')
  // The button is gone: the focus is on the page's title, not at the top of everything
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Want to book again?' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Want a reminder for next time?' })).toBeHidden()
})

test('a first-timer on their current location is asked, once, to save it as Home; Save as Home takes the location there', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/')
  const offer = page.getByRole('region', { name: 'At home right now?' })
  // Not while How booking works is on Home (one tip at a time): it comes once that is put away
  await expect(page.getByRole('region', { name: 'How booking works' })).toBeVisible()
  await expect(page.getByText('Shine Unisex Salon').first()).toBeVisible()
  await expect(offer).toBeHidden()
  await page.getByRole('region', { name: 'How booking works' }).getByRole('button', { name: 'Got it' }).click()
  await page.reload()
  await expect(offer).toBeVisible()
  // Save as Home: a new Home, already at the phone's location (no tap on Use current location)
  await offer.getByRole('link', { name: 'Save as Home' }).click()
  await expect(page).toHaveURL(/\/places\/new$/)
  await expect(page.getByRole('button', { name: 'Home' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText(/GPS was accurate to about/)).toBeVisible()
  await expect(page.getByText('Drag the pin onto your exact building, or tap the map where it is.')).toBeVisible()
  await page.goto('/')
  await page.getByRole('region', { name: 'At home right now?' }).getByRole('button', { name: 'Not now' }).click()
  await page.reload()
  await expect(page.getByText('Shine Unisex Salon').first()).toBeVisible()
  await expect(offer).toBeHidden()
})

test('Save as Home is not offered once a Home is saved, nor for a rough location', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.completedVisit('b9')   // has booked: How booking works is not on Home
  api.places = [{ id: '00000000-0000-4000-8000-000000000001', kind: 'HOME', name: null, addressLine: 'Flat 4B', area: 'Kondapur', city: 'Hyderabad', pincode: '500084', latitude: 17.4651, longitude: 78.3644, updatedAt: '2026-11-01T10:00:00Z', createdAt: '2026-11-01T10:00:00Z' }]
  await page.goto('/')
  await expect(page.getByText('Shine Unisex Salon').first()).toBeVisible()
  await expect(page.getByRole('region', { name: 'At home right now?' })).toBeHidden()
  api.places = []
  // A laptop's guess (worse than 1 km): not offered (it is not where home is)
  await page.evaluate(() => localStorage.setItem('ad.location', JSON.stringify({ lat: 28.7, lng: 77.1, accuracy: 5000, at: Date.now() })))
  await page.reload()
  await expect(page.getByText(/only accurate to about 5 km/)).toBeVisible()
  await expect(page.getByRole('region', { name: 'At home right now?' })).toBeHidden()
})

test("a salon's shared link opened signed out: sign-in says why, then the salon opens", async ({ page, api, context }) => {
  await languageKept(context)
  await page.goto('/salons/s1')
  await expect(page).toHaveURL(/\/signin$/)
  await expect(page.getByText('Sign in to book at the salon you opened.', { exact: false })).toBeVisible()
  api.user = { ...api.user, name: 'Riya Sharma', email: 'riya@example.com', emailVerified: true }
  await page.getByLabel('Mobile number').fill('+91 98480 12345')
  await page.getByRole('button', { name: 'Send code' }).click()
  await page.getByLabel('Code').fill('123456')
  await expect(page).toHaveURL(/\/salons\/s1$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Shine Unisex Salon' })).toBeVisible()
})

test('a new customer from a shared link: the policy and the name first, then the salon', async ({ page, api, context }) => {
  await languageKept(context)
  expect(api.user.name).toBeNull()
  await page.goto('/salons/s1')
  await page.getByLabel('Mobile number').fill('+91 98480 12345')
  await page.getByRole('button', { name: 'Send code' }).click()
  await page.getByLabel('Code').fill('123456')
  await expect(page).toHaveURL(/\/welcome\/agree$/)
  await page.getByRole('checkbox', { name: /I am 18 or older/ }).check()
  await page.getByRole('button', { name: 'Agree and continue' }).click()
  await expect(page).toHaveURL(/\/welcome\/name$/)
  // Help while giving the name goes to Contact (Need help needs a finished account)
  await expect(help(page)).toHaveAttribute('href', '/contact')
  await page.getByLabel('Your name').fill('Riya Sharma')
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page).toHaveURL(/\/salons\/s1$/)
})

test('plain sign-in (no link) says nothing about a salon', async ({ page, context }) => {
  await languageKept(context)
  await page.goto('/signin')
  await expect(page.getByLabel('Mobile number')).toBeVisible()
  await expect(page.getByText('Sign in to book at the salon you opened.', { exact: false })).toBeHidden()
})

/** Opens an address inside the running app (no reload), as a link tapped in the installed app does. */
async function openInApp(page: Page, path: string) {
  await page.evaluate((p) => {
    window.history.pushState({}, '', p)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, path)
}

/** Signs in on the sign-in screen as the complete user (code 123456). */
async function signInHere(page: Page) {
  await page.getByLabel('Mobile number').fill('+91 98480 12345')
  await page.getByRole('button', { name: 'Send code' }).click()
  await page.getByLabel('Code').fill('123456')
}

test('a salon link opened with a session that has ended (refused at start-up): sign-in still lands on that salon', async ({ page, context, api }) => {
  await languageKept(context)
  await signedIn(context, api)
  for (const t of api.refreshTokens.keys()) api.refreshTokens.set(t, 'revoked')
  await page.goto('/salons/s1')
  await expect(page).toHaveURL(/\/signin$/)
  await expect(page.getByText('Sign in to book at the salon you opened.', { exact: false })).toBeVisible()
  await signInHere(page)
  await expect(page).toHaveURL(/\/salons\/s1$/)
})

test("the session ends while a salon's page is open (signed out in another tab): the next person starts at Home", async ({ page, context, api }) => {
  await languageKept(context)
  await signedIn(context, api)
  await page.goto('/salons/s1')
  await expect(page.getByRole('heading', { level: 1, name: 'Shine Unisex Salon' })).toBeVisible()
  const other = await context.newPage()
  await other.goto('/profile')
  await other.getByRole('button', { name: 'Sign out', exact: true }).click()
  await expect(other).toHaveURL(/\/signin$/)
  await expect(page).toHaveURL(/\/signin$/)
  await expect(page.getByText('Sign in to book at the salon you opened.', { exact: false })).toBeHidden()
  await signInHere(page)
  await expect(page).toHaveURL(/\/$/)
})

test('signed out in this tab, then a salon link opened inside the app: the next sign-in starts at Home', async ({ page, context, api }) => {
  await languageKept(context)
  await signedIn(context, api)
  await page.goto('/profile')
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await expect(page).toHaveURL(/\/signin$/)
  await openInApp(page, '/salons/s1')
  await expect(page).toHaveURL(/\/signin$/)
  await expect(page.getByText('Sign in to book at the salon you opened.', { exact: false })).toBeHidden()
  await signInHere(page)
  await expect(page).toHaveURL(/\/$/)
})

test('a shared phone: a salon link opened signed out but never signed in is forgotten after 30 minutes', async ({ page, api, context }) => {
  await languageKept(context)
  api.user = { ...api.user, name: 'Riya Sharma', email: 'riya@example.com', emailVerified: true }
  await page.goto('/salons/s1')
  await expect(page.getByText('Sign in to book at the salon you opened.', { exact: false })).toBeVisible()
  // The phone is put down; the next person picks it up 31 minutes later
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('ad.returnTo')!) as { path: string; at: number }
    localStorage.setItem('ad.returnTo', JSON.stringify({ ...saved, at: saved.at - 31 * 60_000 }))
  })
  await page.reload()
  await expect(page.getByLabel('Mobile number')).toBeVisible()
  await expect(page.getByText('Sign in to book at the salon you opened.', { exact: false })).toBeHidden()
  await signInHere(page)
  await expect(page).toHaveURL(/\/$/)
  expect(await page.evaluate(() => localStorage.getItem('ad.returnTo'))).toBeNull()
})

test('signed out in this tab, then any other screen: the next sign-in still starts at Home', async ({ page, context, api }) => {
  await languageKept(context)
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(addDays(todayIst(), 1), '10:00')))
  await page.goto('/profile')
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await expect(page).toHaveURL(/\/signin$/)
  await openInApp(page, '/bookings/b1')
  await expect(page).toHaveURL(/\/signin$/)
  await expect(page.getByText('Sign in to book at the salon you opened.', { exact: false })).toBeHidden()
  await page.getByLabel('Mobile number').fill('+91 98480 12345')
  await page.getByRole('button', { name: 'Send code' }).click()
  await page.getByLabel('Code').fill('123456')
  await expect(page).toHaveURL(/\/$/)
})

/** A city with price tabs: twelve salons in three groups. */
function withTabs(api: import('./mockApi').MockApi) {
  const first = api.salons[0]
  api.salons = Array.from({ length: 12 }, (_, i) => ({ ...first, id: i === 0 ? 's1' : `t${i}`, name: i === 0 ? first.name : `Salon ${i}`, distanceKm: 0.4 + i / 10, distanceMetres: 400 + i * 100, priceGroup: ['POCKET', 'MID', 'HIGHER'][i % 3] }))
}

/** Signed in with a name but the email still pending: Home's Verify email banner shows (a brand-new customer). */
async function newCustomer(context: import('@playwright/test').BrowserContext, api: import('./mockApi').MockApi) {
  await signedIn(context, api)
  api.user = { ...api.user, email: null, emailVerified: false }
  const session = api.savedSession()
  await context.addInitScript((s) => {
    if (localStorage.getItem('e2e.pending')) return
    localStorage.setItem('e2e.pending', '1')
    localStorage.setItem('ad.session', s)
  }, session)
}

for (const lang of ['en', 'hi'] as const) {
  test(`a new customer's first screen at 360×640 (${lang}): the search box and the first salon, under the greeting and ONE banner (How booking works behind "1 more thing")`, async ({ page, context, api }) => {
    // Afternoon: "Good afternoon, Riya" is the longest greeting, so the screen is checked at its fullest
    await page.clock.setFixedTime(new Date(istInstant(todayIst(), '14:00')))
    await newCustomer(context, api)
    if (lang === 'hi') await context.addInitScript(() => localStorage.setItem('language', 'hi'))
    await page.setViewportSize({ width: 360, height: 640 })
    withTabs(api)
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('lang', lang)
    await expect(page.getByRole('link', { name: lang === 'hi' ? 'अभी वेरिफ़ाई करें' : 'Verify now' })).toBeVisible()
    // One banner above the salons (the email, the most important); How booking works waits behind "1 more thing"
    await expect(page.locator('#how-it-works')).toBeHidden()
    await expect(page.getByRole('button', { name: lang === 'hi' ? '1 और बात' : '1 more thing' })).toBeVisible()
    const search = page.getByRole('searchbox')
    await expect(search).toBeInViewport({ ratio: 1 })
    // The list's own hint waits while a note stands above it
    await expect(page.getByRole('note')).toHaveCount(0)
    await expect(page.getByRole('tab')).toHaveCount(4)
    // At least 64 px of the first salon above the tab bar, with the price tabs a real city has
    await expect(page.locator('a[data-index="0"]')).toBeVisible()
    const tabs = (await page.locator('nav').last().boundingBox())!
    const first = (await page.locator('a[data-index="0"]').boundingBox())!
    expect(first.y + 64).toBeLessThanOrEqual(tabs.y)
    expect((await search.boundingBox())!.y + 48).toBeLessThanOrEqual(tabs.y)
    // No "Save as Home" on top of it while How booking works shows
    await expect(page.getByRole('region', { name: lang === 'hi' ? 'अभी घर पर हैं?' : 'At home right now?' })).toHaveCount(0)
  })
}

test('Confirm booking shows the rules under Book now, also for someone who came from a salon link', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/salons/s1')
  await page.getByLabel(/Haircut/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  await page.getByRole('button', { name: /^11:30 AM to / }).click()
  await page.getByRole('button', { name: /Continue with/ }).click()
  const rules = page.getByText('Free to cancel until 1 hour before. 3 missed or late-cancelled bookings in 60 days pause online booking for 30 days.')
  await expect(rules).toBeVisible()
  const button = (await page.getByRole('button', { name: 'Book now' }).boundingBox())!
  expect((await rules.boundingBox())!.y).toBeGreaterThan(button.y)
})

test('online booking paused: "Missed by mistake? Write to us" opens the chat with until when written in', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.blockedUntil = istInstant(addDays(todayIst(), 20), '09:30')
  await page.goto('/salons/s1')
  await page.getByLabel(/Haircut/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  await page.getByRole('button', { name: /^11:30 AM to / }).click()
  await page.getByRole('button', { name: /Continue with/ }).click()
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page.getByText(/Online booking is paused for you/)).toBeVisible()
  await page.getByRole('link', { name: 'Missed by mistake? Write to us' }).click()
  await expect(page).toHaveURL(/\/help\/chat/)
  await expect(box(page)).toHaveValue(/Online booking is paused for me until .*9:30 AM\. I think a booking was marked missed by mistake\./)
})

test('the "missed" answer says it is automatic, and Take me there opens the chat about a missed booking', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/help/answers')
  await page.getByRole('button', { name: 'What if I miss a booking?' }).click()
  await expect(page.getByText(/is marked missed automatically\. Show your code as soon as you arrive\./)).toBeVisible()
  await page.getByRole('button', { name: 'Take me there →' }).click()
  await expect(page).toHaveURL(/\/help\/chat/)
  await expect(box(page)).toBeVisible()
})

test('"Take me there" opens each screen: saved addresses, Profile at the messages, deleting the account', async ({ page, context, api }) => {
  await signedIn(context, api)
  for (const [question, url] of [
    ['How do I save my Home or Work address?', /\/places$/],
    ['How do offer messages work?', /\/profile#messages$/],
    ['How do I delete my account?', /\/profile\/delete$/],
  ] as const) {
    await page.goto('/help/answers')
    await page.getByRole('button', { name: question }).click()
    await page.getByRole('button', { name: 'Take me there →' }).click()
    await expect(page).toHaveURL(url)
  }
  await expect(page.getByRole('heading', { name: 'Delete account' })).toBeVisible()
})

test('Help says "मदद" in Hindi, on Home and in the title bars', async ({ page, context, api }) => {
  await signedIn(context, api)
  await context.addInitScript(() => localStorage.setItem('language', 'hi'))
  for (const path of ['/', '/bookings', '/profile']) {
    await page.goto(path)
    await expect(page.getByRole('link', { name: /^मदद/ })).toBeVisible()
  }
})

test('/help when the chat can not be read (offline, server down): the card, the answers and Contact still show', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.route('**/api/v1/helpdesk/chat/**', (route) => route.abort('internetdisconnected'))
  await page.goto('/help')
  await expect(page.getByRole('link', { name: 'Start chat' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Contact', exact: true })).toBeVisible()
  await page.getByRole('link', { name: /^Common questions/ }).click()
  await page.getByRole('button', { name: 'Until when can I cancel for free?' }).click()
  await expect(page.getByText(/Cancelling is free until 1 hour before the start/)).toBeVisible()
})

test("a salon's booking steps (/book, /confirm) open when the session ended are not kept for the next person", async ({ page, context, api }) => {
  await languageKept(context)
  await signedIn(context, api)
  for (const step of ['book', 'confirm'] as const) {
    await page.goto('/salons/s1')
    await page.getByLabel(/Haircut/).check()
    await page.getByRole('button', { name: 'Pick a time' }).click()
    if (step === 'confirm') {
      await page.getByRole('button', { name: 'Tomorrow' }).click()
      await page.getByRole('button', { name: /^11:30 AM to / }).click()
      await page.getByRole('button', { name: /Continue with/ }).click()
    }
    await expect(page).toHaveURL(new RegExp(`/salons/s1/${step}$`))
    const other = await context.newPage()
    await other.goto('/profile')
    await other.getByRole('button', { name: 'Sign out', exact: true }).click()
    // The sign-out is saved before that tab closes (closing it at once can beat the save, and then this tab never hears)
    await expect(other).toHaveURL(/\/signin$/)
    await other.close()
    await expect(page).toHaveURL(/\/signin$/)
    expect(await page.evaluate(() => localStorage.getItem('ad.returnTo'))).toBeNull()
    await signInHere(page)
    await expect(page).toHaveURL(/\/$/)
  }
})
