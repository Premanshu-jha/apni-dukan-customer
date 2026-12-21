import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, signedIn, test } from './helpers'

/**
 * "How was your visit?" for a walk-in at a salon whose phone number has this account (backend api.md "How was your visit?
 * at once"; BookingService.mineOrAsked): the link /bookings/{id}?rate=1 opens that visit read-only (no number, no code, no
 * Move, no Cancel), rating works, and only that account may open it (404 "No such booking." for anyone else). Scenarios
 * WV1 to WV11.
 */

function text(lang: string, key: string): string {
  const [area, name] = key.split('.')
  return (JSON.parse(readFileSync(join(process.cwd(), 'src/i18n', lang, `${area}.json`), 'utf8')) as Record<string, string>)[name]
}

test('WV1 the message in the bell opens the visit: salon, services, date; nothing to change; stars ready; rating saved', async ({ page, context, api }) => {
  await signedIn(context, api)
  const w = api.walkInVisit('w1')
  await page.goto('/notifications')
  await expect(page.getByText('How was your visit?', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /How was your visit\?/ }).click()
  await expect(page).toHaveURL(/\/bookings\/w1\?rate=1$/)

  await expect(page.getByRole('heading', { name: 'Your visit' })).toBeVisible()
  await expect(page.getByText("The salon added this visit when you walked in. You can rate it here. It can't be changed or cancelled.")).toBeVisible()
  await expect(page.getByText('Shine Unisex Salon', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('Haircut').first()).toBeVisible()
  await expect(page.getByText('Done', { exact: true })).toBeVisible()
  // No booking number, start code, Move, Cancel, earlier-time switch or "Pay at the salon" on a visit that is over
  await expect(page.getByText('K7M2QX')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Cancel|Move/ })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /Move|Running late/ })).toHaveCount(0)
  await expect(page.getByText('Pay at the salon.')).toHaveCount(0)
  await expect(page.getByText('Tell me if an earlier time opens')).toHaveCount(0)

  await expect(page.getByRole('radio', { name: '1 star' })).toBeFocused()
  await page.getByRole('radio', { name: '5 stars' }).click()
  await page.getByRole('button', { name: 'Send rating' }).click()
  await expect(page.getByText('Thanks! The salon sees your rating.')).toBeVisible()
  const sent = api.calls.find((c) => c.path === `/api/v1/bookings/${w.id}/rating`)!
  expect(sent.body).toEqual({ stars: 5, tags: [], comment: null })
  // Only a read and the rating: nothing that changes the visit
  expect(api.calls.some((c) => /\/(cancel|reschedule|earlier-alert|keep-barber)$/.test(c.path))).toBe(false)
  expect((api.walkInVisits[0].rating as { stars: number }).stars).toBe(5)
})

test('WV1b the walk-in carries the barber the salon put on it (as the backend gives it): the page shows the visit as before, with no "With {barber}" line and nothing broken', async ({ page, context, api }) => {
  await signedIn(context, api)
  const w = api.walkInVisit('w1')
  expect(w.barber).toMatchObject({ name: 'Suresh', photoUrl: null })
  await page.goto('/bookings/w1?rate=1')
  await expect(page.getByRole('heading', { name: 'Your visit' })).toBeVisible()
  await expect(page.getByText(/With Suresh/)).toHaveCount(0)
  await expect(page.getByText('Shine Unisex Salon').first()).toBeVisible()
  await expect(page.getByRole('radio')).toHaveCount(5)
})

test('WV2 the rating can be changed afterwards, like any visit', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.walkInVisit('w1')
  await page.goto('/bookings/w1?rate=1')
  await page.getByRole('radio', { name: '4 stars' }).click()
  await page.getByRole('button', { name: 'Send rating' }).click()
  await page.getByRole('button', { name: 'Change rating' }).click()
  await page.getByRole('radio', { name: '2 stars' }).click()
  await page.getByRole('button', { name: 'Save rating' }).click()
  await expect(page.getByLabel('2 out of 5 stars')).toBeVisible()
})

test('WV3 the visit is in My bookings, Past, read-only (never in Upcoming); it opens the visit page, which stays when the message in the bell is gone', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.walkInVisit('w1')
  api.inbox.length = 0   // the "How was your visit?" message is gone
  api.completedVisit('b9')
  await page.goto('/bookings')
  await expect(page.locator('a[href="/bookings/w1"]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Past' }).click()
  await expect(page.locator('a[data-index]')).toHaveCount(2)
  const card = page.locator('a[href="/bookings/w1"]')
  await expect(card).toContainText('Shine Unisex Salon')
  await expect(card).toContainText('Rate your visit')
  await card.click()
  await expect(page.getByRole('heading', { name: 'Your visit' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Cancel|Move/ })).toHaveCount(0)
  await page.getByRole('radio', { name: '4 stars' }).click()
  await page.getByRole('button', { name: 'Send rating' }).click()
  await expect(page.getByText('Thanks! The salon sees your rating.')).toBeVisible()
  // Someone else's walk-in is in nobody else's list
  api.walkInVisit('w2', { mine: false })
  await page.goto('/bookings')
  await page.getByRole('button', { name: 'Past' }).click()
  await expect(page.locator('a[href="/bookings/w2"]')).toHaveCount(0)
})

test("WV4 someone else's walk-in (another number), or one that isn't there: one plain answer and the way back", async ({ page, context, api }) => {
  await signedIn(context, api)
  api.walkInVisit('w2', { mine: false })
  for (const id of ['w2', 'nothing-here']) {
    await page.goto(`/bookings/${id}?rate=1`)
    await expect(page.getByText("We can't show this here. It isn't on this phone number, or it is gone. If a message sent you here, sign in with the phone number you gave the salon.")).toBeVisible()
    await expect(page.getByRole('radio')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Back to My bookings' })).toBeVisible()
  }
  await page.getByRole('link', { name: 'Back to My bookings' }).click()
  await expect(page).toHaveURL(/\/bookings$/)
})

test('WV5 the move page of a walk-in visit goes back to the visit; nothing but a read is ever sent for it', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.walkInVisit('w1')
  await page.goto('/bookings/w1/move')
  await expect(page).toHaveURL(/\/bookings\/w1$/)
  await expect(page.getByRole('heading', { name: 'Your visit' })).toBeVisible()
  // The backend answers 404 "No such booking." to a cancel, move, keep-barber or earlier-alert on it (BookingService.mine
  // takes bookings only), so the app never sends one: only reads of the visit, and the rating
  const calls = api.calls.filter((c) => c.path.includes('/bookings/w1'))
  expect(calls.length).toBeGreaterThan(0)
  expect(calls.every((c) => c.method === 'GET')).toBe(true)
})

test('WV6 a salon the account works in: the backend gives no `rateUntil`, so the visit shows with no stars', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.worksAt = 's1'
  api.walkInVisit('w1')
  await page.goto('/bookings/w1?rate=1')
  await expect(page.getByRole('heading', { name: 'Your visit' })).toBeVisible()
  await expect(page.getByText('Shine Unisex Salon').first()).toBeVisible()
  await expect(page.getByRole('radio')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Send rating' })).toHaveCount(0)
  // The words of a rating refused anyway (an older server, or the account joined the salon while the form was open) stay
  await expect(page.getByText(/rate the salon you work in/)).toHaveCount(0)
})

test('WV6b rated that salon in the last 30 days: the visit opens with no stars (the backend gives no `rateUntil`)', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.ratedSalonsRecently.add('s1')
  api.walkInVisit('w1')
  await page.goto('/bookings/w1?rate=1')
  await expect(page.getByRole('heading', { name: 'Your visit' })).toBeVisible()
  await expect(page.getByText('Shine Unisex Salon').first()).toBeVisible()
  await expect(page.getByRole('radio')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Send rating' })).toHaveCount(0)
})

test('WV6c rated that salon meanwhile (another phone) while the form is open: the refusal is said in plain words, and the visit stays', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.walkInVisit('w1')
  await page.goto('/bookings/w1?rate=1')
  await page.getByRole('radio', { name: '3 stars' }).click()
  api.ratedSalonsRecently.add('s1')
  await page.getByRole('button', { name: 'Send rating' }).click()
  await expect(page.getByText('You rated this salon in the last 30 days. You can rate it again later.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Your visit' })).toBeVisible()
})

test('WV7 14 days after it ended it can no longer be rated: the visit shows with no form', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.walkInVisit('w1', { endedMinutesAgo: 15 * 24 * 60 })
  await page.goto('/bookings/w1?rate=1')
  await expect(page.getByRole('heading', { name: 'Your visit' })).toBeVisible()
  await expect(page.getByText('Shine Unisex Salon', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('radio')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Send rating' })).toHaveCount(0)
})

test("WV8 the backend closes it while the form is open: the words say so, the form goes", async ({ page, context, api }) => {
  await signedIn(context, api)
  const w = api.walkInVisit('w1')
  await page.goto('/bookings/w1?rate=1')
  await page.getByRole('radio', { name: '4 stars' }).click()
  // The 14 days pass on the server while the form is on screen
  w.rateUntil = new Date(Date.now() - 1000).toISOString()
  await page.getByRole('button', { name: 'Send rating' }).click()
  await expect(page.getByText("Visits can be rated for 14 days. This one can't be rated any more.")).toBeVisible()
  await expect(page.getByRole('button', { name: 'Send rating' })).toHaveCount(0)
})

test('WV9 Something wrong with this visit? opens the chat with the visit linked as a booking is: the backend takes a walk-in visit id for that account', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.walkInVisit('w1')
  await page.goto('/bookings/w1')
  const link = page.getByRole('link', { name: /Something wrong with this visit\?/ })
  const href = (await link.getAttribute('href'))!
  expect(href).toContain('topic=SALON_PROBLEM')
  expect(href).toContain('booking=w1')
  await link.click()
  // The visit is picked above the words, and goes with the message (support gets the visit card and the salon's phone)
  await expect(page.getByText('Shine Unisex Salon').first()).toBeVisible()
  await page.getByRole('textbox', { name: 'Type a message' }).fill('The barber was rude')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByText(/· Sent$/)).toBeVisible()
  expect(api.chat.received).toHaveLength(1)
  expect(api.chat.received[0]).toMatchObject({ topic: 'SALON_PROBLEM', bookingId: 'w1' })
  expect(api.chat.lines[0].visit).toMatchObject({ bookingId: 'w1', bookingNo: null, salonName: 'Shine Unisex Salon', barberName: 'Suresh' })
})

test('WV9b a bad rating of a walk-in visit: Tell Clozest links the visit too, with the words naming it', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.walkInVisit('w1')
  await page.goto('/bookings/w1?rate=1')
  await page.getByRole('radio', { name: '1 star' }).click()
  await page.getByRole('button', { name: 'Send rating' }).click()
  const href = (await page.getByRole('link', { name: 'Tell Clozest' }).getAttribute('href'))!
  expect(href).toContain('booking=w1')
  expect(decodeURIComponent(href.replace(/\+/g, ' '))).toContain('text=About my visit at Shine Unisex Salon on ')
})

test('WV10 the messages the account may now get from salons it walked into: come-back and birthday open the salon', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.inbox.unshift(
    { id: 'n2', type: 'BOOKING_COME_BACK', title: 'Time for your next Haircut?', body: "It's been 20 days since your Haircut at Shine Unisex Salon. Book your next visit in a few taps.", url: '/salons/s1', sentAt: new Date().toISOString(), read: false },
    { id: 'n3', type: 'BOOKING_BIRTHDAY', title: 'Happy birthday!', body: 'Wishes from Shine Unisex Salon, on Clozest.', url: '/salons/s1', sentAt: new Date().toISOString(), read: false },
  )
  await page.goto('/notifications')
  await expect(page.getByText('Time for your next Haircut?')).toBeVisible()
  await page.getByRole('button', { name: /Happy birthday!/ }).click()
  await expect(page).toHaveURL(/\/salons\/s1$/)
  await expect(page.getByText('Shine Unisex Salon').first()).toBeVisible()
})

for (const lang of ['en', 'hi', 'te', 'ta', 'kn', 'mr'] as const) {
  test(`WV11 ${lang}: the visit page fits a 360 px phone with the text at 130%, its words in the language`, async ({ page, context, api }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await signedIn(context, api)
    api.walkInVisit('w1')
    await context.addInitScript((l) => {
      localStorage.setItem('language', l)
      document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '130%' })
    }, lang)
    await page.goto('/bookings/w1?rate=1')
    await expect(page.getByRole('heading', { name: text(lang, 'bookings.visitTitle') })).toBeVisible()
    await expect(page.getByText(text(lang, 'bookings.walkInNote'))).toBeVisible()
    await expect(page.getByText(text(lang, 'ratings.howWasVisit'), { exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
    // The five stars still share the card: each a full tap target (44 px) wide
    for (const star of await page.getByRole('radio').all()) expect((await star.boundingBox())!.width).toBeGreaterThanOrEqual(44)
    // The plain answer for a visit that isn't theirs, in the language
    await page.goto('/bookings/nothing-here?rate=1')
    await expect(page.getByText(text(lang, 'bookings.notFoundHere'))).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  })
}
