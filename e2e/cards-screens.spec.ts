import { API, type MockApi } from './mockApi'
import { birthdayCard, onMessage, takenOff, visitCard, type MockCard } from './cardsMock'
import { expect, signedIn, test } from './helpers'
import type { Page } from '@playwright/test'

const DAY = 24 * 3600_000

function send(api: MockApi, card: MockCard, title = 'Time for your next Haircut?') {
  api.cards.cards.push(card)
  api.inbox.push({
    id: `m-${card.id}`, type: card.kind === 'BIRTHDAY' ? 'BOOKING_BIRTHDAY' : 'BOOKING_COME_BACK', title, body: `From ${card.salon.name}.`,
    url: card.kind === 'BIRTHDAY' ? `/salons/s1?card=${card.id}` : `/salons/s1?services=v1&card=${card.id}`,
    sentAt: new Date(Date.now() - DAY / 12).toISOString(), read: false, card: onMessage(card),
  })
}

const told = (api: MockApi) => api.cards.seen.map((x) => `${x.id} ${x.what}`).sort()
const viewer = (page: Page) => page.getByRole('dialog').first()

test('a reminder: small picture, the salon page with the card first, then the card large', async ({ page, context, api }) => {
  await signedIn(context, api)
  send(api, visitCard())
  await page.goto('/notifications')
  const row = page.getByRole('button', { name: /Time for your next Haircut/ })
  await expect(row.locator('[data-card]')).toBeVisible()
  await row.click()

  const first = page.getByRole('button', { name: /^Card from the salon\. Photo 1 of / })
  await expect(first).toContainText('From the salon')
  await expect(page.getByLabel(/Haircut/)).toBeChecked()
  const video = page.getByRole('link', { name: "Watch the salon's video. Opens YouTube" })
  await expect(video).toHaveAttribute('href', 'https://youtu.be/k3XvR8mNq2s')
  await expect(video).toHaveAttribute('target', '_blank')

  await first.click()
  const card = viewer(page)
  await expect(card.getByRole('heading', { name: 'Your chair is waiting.' })).toBeVisible()
  await expect(card.getByText('From Shine Unisex Salon')).toBeVisible()
  await expect(card.getByRole('link', { name: /Watch the video.*Opens YouTube/ })).toHaveAttribute('target', '_blank')
  await expect(card.getByRole('link', { name: 'Call the salon' })).toHaveAttribute('href', 'tel:+919876500000')
  // The video opens outside; this screen stays, so Back from there is this card
  await context.route('https://youtu.be/**', (route) => route.fulfill({ body: 'video', contentType: 'text/html' }))
  const [other] = await Promise.all([context.waitForEvent('page'), card.getByRole('link', { name: /Watch the video/ }).click()])
  await other.close()
  await expect(card.getByRole('button', { name: 'Book', exact: true })).toBeVisible()

  await card.getByRole('button', { name: 'Book', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Pick a time' })).toBeEnabled()

  // Once each, however often it was on the screen
  await first.click()
  await expect.poll(() => told(api)).toEqual(['c1 LINK', 'c1 OPENED', 'c1 SHOWN'])
  await page.goBack()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('a birthday wish opens large, with Share and no Book, link or Call; Close goes back to Messages', async ({ page, context, api }) => {
  await signedIn(context, api)
  send(api, birthdayCard(), 'Happy birthday!')
  await page.goto('/notifications')
  await page.getByRole('button', { name: /Happy birthday/ }).click()
  const card = viewer(page)
  await expect(card.getByRole('heading', { name: 'Happy birthday!' })).toBeVisible()
  await expect(card.getByRole('button', { name: 'Share' })).toBeEnabled()
  await expect(card.getByRole('button', { name: 'See the salon' })).toBeVisible()
  await expect(card.getByRole('button', { name: 'Book', exact: true })).toHaveCount(0)
  await expect(card.getByRole('link')).toHaveCount(0)
  const [file] = await Promise.all([page.waitForEvent('download'), card.getByRole('button', { name: 'Share' }).click()])
  expect(file.suggestedFilename()).toBe('clozest-card.png')
  await card.getByRole('button', { name: 'Close' }).click()
  await expect(page).toHaveURL(/\/notifications$/)
})

test('Stop messages from the card, and Undo', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.visitedS1 = true
  send(api, birthdayCard(), 'Happy birthday!')
  await page.goto('/salons/s1?card=c2')
  const card = viewer(page)
  await card.getByRole('button', { name: 'Stop messages from this salon' }).click()
  await expect(card.getByText("Stopped. Shine Unisex Salon won't send you reminders, wishes or offers. Booking messages still come.")).toBeVisible()
  await expect(card.getByRole('button', { name: 'Share' })).toHaveCount(0)
  const sent = () => api.calls.filter((c) => c.method === 'PUT' && c.path === '/api/v1/salons/s1/messages').map((c) => c.body)
  expect(sent()).toEqual([{ on: false }])
  await card.getByRole('button', { name: 'Undo' }).click()
  await expect(card.getByRole('button', { name: 'Share' })).toBeVisible()
  expect(sent()).toEqual([{ on: false }, { on: true }])
})

test('Tell us: the reasons, the thanks, and the chat', async ({ page, context, api }) => {
  await signedIn(context, api)
  send(api, visitCard())
  await page.goto('/salons/s1?card=c1&view=1')
  const card = viewer(page)
  await card.getByRole('button', { name: 'Tell us' }).click()
  const sheet = page.getByRole('dialog', { name: 'What is wrong?' })
  await expect(sheet.getByRole('button', { name: /It isn't my birthday/ })).toHaveCount(0)
  await sheet.getByRole('button', { name: 'Something else' }).click()
  await expect(page.getByText('Thank you. We got it.')).toBeVisible()
  expect(api.cards.reports).toEqual([{ id: 'c1', reason: 'SOMETHING_ELSE' }])
  await page.getByRole('button', { name: 'Back to the card' }).click()
  // He may be told again
  await page.getByRole('button', { name: 'Tell us more' }).click()
  await sheet.getByRole('button', { name: 'Something else' }).click()
  await expect(page.getByText('Thank you. We got it.')).toBeVisible()
  expect(api.cards.reports).toHaveLength(2)
  await page.getByRole('button', { name: 'Write more in the chat' }).click()
  await expect(page).toHaveURL(/\/help\/chat/)
})

test('a card that is not right to show is gone for her at once: See the salon', async ({ page, context, api }) => {
  await signedIn(context, api)
  send(api, visitCard())
  await page.goto('/salons/s1?card=c1&view=1')
  // The ads were read on Home: a card that isn't right takes that salon's ad with it, so they are read again
  await page.goto('/')
  const homes = () => api.featured.asked.filter((a) => a.startsWith('GET /featured?')).length
  await expect.poll(homes).toBe(1)
  // On to the card without a reload, so what Home read is still there
  const goTo = (path: string) => page.evaluate((to) => {
    history.pushState(null, '', to)
    dispatchEvent(new PopStateEvent('popstate'))
  }, path)
  await goTo('/salons/s1?card=c1&view=1')
  await viewer(page).getByRole('button', { name: 'Tell us' }).click()
  await page.getByRole('button', { name: /isn't right to show/ }).click()
  await expect(page.getByText('Thank you. We got it.')).toBeVisible()
  expect(api.cards.reports).toEqual([{ id: 'c1', reason: 'NOT_RIGHT' }])
  await page.getByRole('button', { name: 'See the salon' }).click()
  await goTo('/')
  await expect.poll(homes).toBeGreaterThan(1)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test("It isn't my birthday opens the birthday in You", async ({ page, context, api }) => {
  await signedIn(context, api)
  send(api, birthdayCard(), 'Happy birthday!')
  await page.goto('/salons/s1?card=c2')
  await viewer(page).getByRole('button', { name: 'Tell us' }).click()
  await page.getByRole('button', { name: /It isn't my birthday/ }).click()
  await expect(page).toHaveURL(/\/profile#birthday$/)
  await expect(page.getByRole('group', { name: 'Birthday' })).toBeInViewport()
  expect(api.cards.reports).toHaveLength(0)
})

test('a card that was taken off: only the message, and no picture in the list', async ({ page, context, api }) => {
  await signedIn(context, api)
  send(api, takenOff(birthdayCard()), 'Happy birthday!')
  await page.goto('/notifications')
  const row = page.getByRole('button', { name: /Happy birthday/ })
  await expect(row.locator('[data-card]')).toHaveCount(0)
  await row.click()
  const card = viewer(page)
  await expect(card.getByText("This card isn't available now.")).toBeVisible()
  await expect(card.getByText('They still wish you a happy birthday.')).toBeVisible()
  await card.getByRole('button', { name: 'See the salon' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Card from the salon/ })).toHaveCount(0)
  expect(told(api)).toEqual([])
})

test("no internet for the card: it says so, Call still works from the salon's number, and Try again", async ({ page, context, api }) => {
  await signedIn(context, api)
  send(api, visitCard())
  await context.route(`${API}/api/v1/me/cards/c1`, (route) => route.abort())
  await page.goto('/salons/s1?card=c1&view=1')
  const card = viewer(page)
  await expect(card.getByText("The picture didn't load. Check your internet.")).toBeVisible()
  await expect(card.getByRole('button', { name: 'Book', exact: true })).toBeVisible()
  await context.unroute(`${API}/api/v1/me/cards/c1`)
  await card.getByRole('button', { name: 'Try again' }).click()
  await expect(card.locator('[data-card]')).toBeVisible()
})

test('old messages, a card that is not there and an older server: the page as before', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.inbox.push({ id: 'old', type: 'BOOKING_COME_BACK', title: 'Time for your next Haircut?', body: 'x', url: '/salons/s1?services=v1', sentAt: new Date().toISOString(), read: false })
  await page.goto('/notifications')
  await expect(page.locator('[data-card]')).toHaveCount(0)
  await page.goto('/salons/s1?card=gone&view=1')
  await expect(page.getByRole('heading', { name: 'Services' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test("the salon's page shows Call only while the salon shows its number", async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/salons/s1')
  await expect(page.getByRole('heading', { name: 'Services' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Call the salon' })).toHaveCount(0)
  api.salonPhone = '9848012345'
  await page.reload()
  await expect(page.getByRole('link', { name: 'Call the salon' })).toHaveAttribute('href', 'tel:9848012345')
})
