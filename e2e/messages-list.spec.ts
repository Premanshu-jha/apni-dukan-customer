import type { Page } from '@playwright/test'
import { expect, signedIn, test } from './helpers'
import type { MockApi } from './mockApi'

/** The messages the server shows in the list since e703b395: "I can't find the salon", a strike removed, the account. */
const message = (page: Page, title: string) => page.getByRole('button', { name: new RegExp(title) })
const sign = (page: Page, title: string) => message(page, title).locator('[aria-hidden]').first()

function booking(api: MockApi) {
  const b = api.makeBooking('b1', ['v1'], new Date(Date.now() + 20 * 60_000).toISOString()) as Record<string, any>
  api.bookings = [b]
  return b
}

test('about a booking: its sign, and a tap opens that booking', async ({ page, context, api }) => {
  await signedIn(context, api)
  const b = booking(api)
  api.way.send(b)
  api.tell('CANT_FIND_NO_ANSWER', b)
  api.way.answer(b, 'COMING_OUT')
  api.tell('CANT_FIND_NOT_COUNTED', b)
  api.tell('STRIKE_REMOVED', b)
  for (const [title, icon] of [["The salon hasn't answered yet", '!'], ['The salon is coming out', '✓'], ["This doesn't count as missed", '✓'], ["It doesn't count any more", '✓']]) {
    await page.goto('/notifications')
    await expect(sign(page, title)).toHaveText(icon)
    await message(page, title).click()
    await expect(page).toHaveURL(/\/bookings\/b1$/)
  }
  expect(api.inbox.every((m) => m.read)).toBe(true)
})

test('about the account: a tap opens You, where the number and the email stand', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.tell('ACCOUNT_MOVED', '4321')
  api.tell('EMAIL_ADDED', 'r…@example.com')
  for (const [title, icon] of [['Your account moved to a new number', '!'], ['Email added to your account', '✉']]) {
    await page.goto('/notifications')
    await expect(sign(page, title)).toHaveText(icon)
    await message(page, title).click()
    await expect(page).toHaveURL(/\/profile$/)
    await expect(page.getByText('riya@example.com')).toBeVisible()
  }
})

test('a kind this app doesn’t know yet: read as sent, a plain sign; a tap opens its page, or only marks it read', async ({ page, context, api }) => {
  await signedIn(context, api)
  booking(api)
  const sentAt = new Date().toISOString()
  api.inbox = [
    { id: 'x1', type: 'SOMETHING_NEW', title: 'Something new', body: 'With no page of its own.', url: null, sentAt, read: false },
    { id: 'x2', type: 'BOOKING_SOMETHING_NEW', title: 'News of your booking', body: 'With a page.', url: '/bookings/b1', sentAt, read: false },
  ]
  await page.goto('/notifications')
  await expect(sign(page, 'Something new')).toHaveText('•')
  await expect(page.getByText('With no page of its own.')).toBeVisible()
  await message(page, 'Something new').click()
  await expect.poll(() => api.inbox[0].read).toBe(true)
  await expect(page).toHaveURL(/\/notifications$/)
  await message(page, 'News of your booking').click()
  await expect(page).toHaveURL(/\/bookings\/b1$/)
})
