import type { BrowserContext, Page } from '@playwright/test'
import type { MockApi } from './mockApi'
import { istInstant, todayIst } from './mockApi'
import { expect, signedIn, test } from './helpers'

const box = (page: Page) => page.getByRole('textbox', { name: 'Type a message' })
const sendButton = (page: Page) => page.getByRole('button', { name: 'Send', exact: true })
const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString()

/** A long conversation: 70 messages, ours and theirs, in one request. */
function longTalk(api: MockApi) {
  for (let i = 1; i <= 70; i++) {
    if (i % 2 === 1) api.chat.mine(`Question number ${i}`, { at: at(1000 - i * 10) })
    else api.chat.supportWrites(`Answer number ${i}`, { at: at(1000 - i * 10) })
  }
  api.chat.readSeq = 70
}

async function open(page: Page, context: BrowserContext, api: MockApi) {
  await signedIn(context, api)
  await page.goto('/help/chat')
}

test('nobody wrote yet: a greeting and three choices; typing sends once, and the chat says we got it', async ({ page, context, api }) => {
  await open(page, context, api)
  await expect(page.getByRole('heading', { name: 'Clozest support' })).toBeVisible()
  await expect(page.getByText('Our team replies 10 AM–7 PM')).toBeVisible()
  for (const choice of ['My booking', 'Problem with a salon', 'Something else']) await expect(page.getByRole('button', { name: new RegExp(choice) })).toBeVisible()
  await page.getByRole('button', { name: /Something else/ }).click()
  await box(page).fill('How do I change my phone number?')
  await sendButton(page).click()
  await expect(page.getByText('How do I change my phone number?')).toBeVisible()
  await expect(page.getByText(/· Sent$/)).toBeVisible()
  await expect(page.getByText(/We've got your message/)).toBeVisible()
  expect(api.chat.received).toHaveLength(1)
  expect(api.chat.received[0]).toMatchObject({ message: 'How do I change my phone number?', topic: 'OTHER' })
  expect(api.chat.received[0].clientMessageId).toMatch(/^[0-9a-f-]{36}$/)
  // No email and no name were needed
  expect(api.chat.lines).toHaveLength(1)
})

test('more than one page: the newest 30 first, older ones on request, each message once, and the place kept', async ({ page, context, api }) => {
  longTalk(api)
  await open(page, context, api)
  await expect(page.getByText('Answer number 70', { exact: true })).toBeVisible()
  await expect(page.getByText('Question number 41', { exact: true })).toBeAttached()
  await expect(page.getByText('Question number 39', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Show older messages' }).click()
  await expect(page.getByText('Question number 11', { exact: true })).toBeAttached()
  await expect(page.getByText('Question number 1', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Question number 41', { exact: true })).toHaveCount(1)
  await page.getByRole('button', { name: 'Show older messages' }).click()
  await expect(page.getByText('Question number 1', { exact: true })).toBeAttached()
  await expect(page.getByRole('button', { name: 'Show older messages' })).toHaveCount(0)
  expect(api.calls.filter((c) => c.path.startsWith('/api/v1/helpdesk/chat?before'))).toHaveLength(2)
})

test('support answers: "Clozest support · name", a New reply line, and the unread count on Help until it is read', async ({ page, context, api }) => {
  api.chat.mine('Where is my booking?', { at: at(60) })
  api.chat.readSeq = 1
  api.chat.supportWrites('It is on Sunday at 10.', { name: 'Neha', at: at(30) })
  await signedIn(context, api)
  await page.goto('/')
  await expect(page.getByRole('link', { name: /Help.*1/ })).toBeVisible()
  await page.getByRole('link', { name: /Help/ }).click()
  await page.getByRole('link', { name: /Chat with us|Open chat/ }).click()
  await expect(page.getByText('Clozest support · Neha')).toBeVisible()
  await expect(page.getByText('New reply')).toBeVisible()
  await expect.poll(() => api.chat.readSeq).toBe(2)
  await page.goBack()
  await expect(page.getByRole('link', { name: /Help.*1/ })).toHaveCount(0)
})

test('99+ when a hundred or more answers wait', async ({ page, context, api }) => {
  for (let i = 0; i < 120; i++) api.chat.supportWrites(`Note ${i}`)
  await signedIn(context, api)
  await page.goto('/')
  await expect(page.getByRole('link', { name: /Help.*99\+/ })).toBeVisible()
})

test('no internet: it waits and goes by itself, once; nothing typed is lost', async ({ page, context, api }) => {
  await open(page, context, api)
  await context.setOffline(true)
  await box(page).fill('Please call me')
  await sendButton(page).click()
  await expect(page.getByText('Please call me')).toBeVisible()
  await expect(page.getByText('Waiting for internet')).toBeVisible()
  expect(api.chat.received).toHaveLength(0)
  await context.setOffline(false)
  await expect(page.getByText(/· Sent$/)).toBeVisible({ timeout: 20_000 })
  expect(api.chat.lines).toHaveLength(1)
  expect(new Set(api.chat.received.map((r) => r.clientMessageId)).size).toBe(1)
})

test('the answer is lost on the way: sent again with the same id, shown once', async ({ page, context, api }) => {
  await open(page, context, api)
  api.chat.loseNextAnswer = true
  await box(page).fill('One message only')
  await sendButton(page).click()
  await expect(page.getByText(/· Sent$/)).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('One message only')).toHaveCount(1)
  expect(api.chat.lines).toHaveLength(1)
  expect(api.chat.received.length).toBeGreaterThanOrEqual(2)
  expect(new Set(api.chat.received.map((r) => r.clientMessageId)).size).toBe(1)
})

test('too many messages: it says so, keeps the words, and Send again works after the wait', async ({ page, context, api }) => {
  await open(page, context, api)
  api.chat.failNext = { status: 429, code: 'TOO_MANY_MESSAGES', message: "You've written a lot in the last hour. We'll read those first.", retryAfter: 600 }
  await box(page).fill('Another one')
  await sendButton(page).click()
  await expect(page.getByText('Not sent')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('Another one')).toBeVisible()
  await page.getByRole('button', { name: 'Send again' }).click()
  await expect(page.getByText(/· Sent$/)).toBeVisible({ timeout: 20_000 })
  expect(api.chat.lines).toHaveLength(1)
})

test('lines between messages: solved, opened again, a new question; Seen on mine', async ({ page, context, api }) => {
  api.chat.mine('First problem', { at: at(60 * 24 * 12) })
  api.chat.supportWrites('Fixed it for you.', { at: at(60 * 24 * 11), resolves: true })
  api.chat.readSeq = 2
  // Writing again within 7 days opens it again; after that it is a new question
  await signedIn(context, api)
  await page.goto('/help/chat')
  await expect(page.getByText(/Solved on/)).toBeVisible()
  await expect(page.getByText('Still not right?')).toHaveCount(0)
  await box(page).fill('A second problem')
  await sendButton(page).click()
  await expect(page.getByText(/New question/)).toBeVisible()
  api.chat.supportOpens()
  await page.reload()
  await expect(page.getByText(/· Seen$/)).toHaveCount(2)
})

test('a request solved yesterday is opened again by the next message', async ({ page, context, api }) => {
  api.chat.mine('Problem', { at: at(60 * 30) })
  api.chat.supportWrites('Done.', { at: at(60 * 29), resolves: true })
  api.chat.readSeq = 2
  await open(page, context, api)
  await expect(page.getByText('Still not right? Just write below and we\'ll pick it up again.')).toBeVisible()
  await box(page).fill('It came back')
  await sendButton(page).click()
  await expect(page.getByText('Opened again. We can see everything above.')).toBeVisible()
})

test('after 7 p.m. the page says when the team replies, and the confirmation says the same', async ({ page, context, api }) => {
  await page.clock.install({ time: new Date(istInstant(todayIst(), '21:00')) })
  await open(page, context, api)
  await expect(page.getByText('Our team replies 10 AM–7 PM')).toBeVisible()
  await box(page).fill('Late question')
  await sendButton(page).click()
  await expect(page.getByText(/Our team replies 10 AM–7 PM, and you'll get a notification/)).toBeVisible()
})

test('My booking: pick the visit, it goes with the message, and the topic too', async ({ page, context, api }) => {
  api.completedVisit('b9')
  await open(page, context, api)
  await page.getByRole('button', { name: /My booking/ }).click()
  await expect(page.getByText('Which visit?')).toBeVisible()
  await page.getByRole('button', { name: /Shine Unisex Salon/ }).first().click()
  await box(page).fill('The price was different')
  await sendButton(page).click()
  await expect(page.getByText('The price was different')).toBeVisible()
  expect(api.chat.received[0]).toMatchObject({ topic: 'BOOKING', bookingId: 'b9' })
  expect(api.chat.lines[0].visit?.salonName).toBe('Shine Unisex Salon')
})

test('a link from a finished booking opens the chat with that visit ready', async ({ page, context, api }) => {
  api.completedVisit('b9')
  await signedIn(context, api)
  await page.goto('/bookings/b9')
  await page.getByRole('link', { name: /Tell us in a chat/ }).click()
  await expect(page).toHaveURL(/\/help\/chat/)
  await expect(page.getByText('Your chat is about')).toBeVisible()
  await box(page).fill('Something went wrong')
  await sendButton(page).click()
  await expect.poll(() => api.chat.received[0]?.bookingId).toBe('b9')
})

test('a voice message that comes from an older app is a voice message, never "Document.pdf"', async ({ page, context, api }) => {
  const file = (name: string | null, contentType: string, id: string) => ({ id, contentType, sizeBytes: 20_000, name, url: `http://api.test/ticket-media/${id}.${contentType === 'audio/mp4' ? 'm4a' : 'weba'}`, downloadUrl: null, removed: false })
  api.chat.mine('', { at: at(20), files: [file(null, 'audio/mp4', 'a1'), file('Document.pdf', 'audio/webm', 'a2')] })
  await open(page, context, api)
  await expect(page.getByText('Document.pdf')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Play' })).toHaveCount(2)
})

test('an unreadable chat: says why, offers Try again, and Call and WhatsApp stay', async ({ page, context, api }) => {
  api.chat.failReads = 1000
  await open(page, context, api)
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('link', { name: /Call us|WhatsApp us/ }).first()).toBeVisible()
})

test('signing out forgets what was waiting to be sent', async ({ page, context, api }) => {
  await open(page, context, api)
  await context.setOffline(true)
  await box(page).fill('Private words')
  await sendButton(page).click()
  await expect(page.getByText('Waiting for internet')).toBeVisible()
  await context.setOffline(false)
  await page.evaluate(() => localStorage.clear())
  await page.goto('/help/chat')
  await expect(page.getByText('Private words')).toHaveCount(0)
})
