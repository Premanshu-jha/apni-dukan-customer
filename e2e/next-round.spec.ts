import type { BrowserContext, Page } from '@playwright/test'
import { expect, minutesAfter, phoneClock, signedIn, test } from './helpers'
import { pinClock } from './clock'
import { SALON, type MockApi } from './mockApi'

/** The next round, December 2026: a far salon and "Tell me when one opens"; a phone with a wrong clock; sharing after a rating. */

const MIN = 60_000
test.use({ viewport: { width: 360, height: 740 }, permissions: ['geolocation', 'clipboard-read', 'clipboard-write'] })

const tell = (page: Page) => page.getByRole('link', { name: 'Tell me when one opens near me' })
const words = (page: Page) => page.getByRole('textbox', { name: 'Type a message' })
const send = (page: Page) => page.getByRole('button', { name: 'Send', exact: true })
const PROMISE = "We'll write to you here when a salon opens near you."
const PLACE = 'Your message has your location, to about 100 m.'
const HELLO = /What can we help you with\?/
const ASKED = "You've asked us. We'll write to you in the chat when a salon opens near you."
const far = (km: number, more = {}) => ({ ...SALON, distanceKm: km, distanceMetres: km * 1000, ...more })

test.describe('the nearest salon is far', () => {
  test('said with the city and the km, asked in the chat, and the button then says so', async ({ page, context, api }) => {
    api.salons = [far(24.3), far(31, { id: 's7', name: 'Second' })]
    await signedIn(context, api)
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'All 2 salons you can book right now in Hyderabad' })).toBeVisible()
    await expect(page.getByText('The nearest salon in Hyderabad that you can book right now is about 24 km away.')).toBeVisible()
    // One way to ask, above the cards, on the first screen
    await expect(tell(page)).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('link', { name: 'Ask us to add a salon' })).toHaveCount(0)
    await tell(page).click()
    await expect(words(page)).toHaveValue(/^Please tell me when a salon opens near me\.\nLocation: 28\.627, 77\.372$/)
    await expect(page.getByText(PLACE)).toBeInViewport({ ratio: 1 })
    await expect(page.getByText(PROMISE)).toBeVisible()
    await expect(page.getByRole('button', { name: 'My booking' })).toHaveCount(0)
    // Not sent yet: nothing is said to be asked
    await page.goBack()
    await expect(tell(page)).toBeVisible()
    await tell(page).click()
    await send(page).click()
    await expect(page.getByText(/· Sent$/)).toBeVisible()
    // The promise stands under her message, in place of "We've got your message"
    await expect(page.getByText(PROMISE)).toHaveCount(1)
    expect(api.chat.received.map(({ about, topic, readyWords }) => ({ about, topic, readyWords }))).toEqual([{ about: 'salons/tell-me', topic: null, readyWords: true }])
    // A request of its own: the chat has none for her next message, and still doesn't ask what it can help with right under the promise
    expect(api.chat.tellMe()).toEqual([{ number: 'CLZ-1001', status: 'WAITING' }])
    await expect(page.getByText(HELLO)).toHaveCount(0)
    await expect(page.getByText(PLACE)).toHaveCount(0)
    await page.goto('/')
    await expect(page.getByRole('link', { name: ASKED })).toBeVisible()
    await expect(tell(page)).toHaveCount(0)
    await page.getByRole('link', { name: ASKED }).click()
    await expect(page.getByText(PROMISE)).toBeVisible()
    await expect(words(page)).toHaveValue('')
    // One opens near her: nothing of it is left
    api.salons = [far(1.2), far(24.3, { id: 's7', name: 'Second' })]
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'All 2 salons you can book right now in Hyderabad' })).toBeVisible()
    await expect(page.getByText(/km away/)).toHaveCount(0)
    await expect(page.getByRole('link', { name: ASKED })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Ask us to add a salon' })).toBeVisible()
  })

  test('without internet the message waits, and the button says that; sent by itself later, it says she has asked', async ({ page, context, api }) => {
    api.salons = [far(24.3)]
    await signedIn(context, api)
    await page.goto('/')
    await tell(page).click()
    await expect(words(page)).toHaveValue(/Location/)
    await context.setOffline(true)
    await send(page).click()
    await expect(page.getByText('Waiting for internet')).toBeVisible()
    await page.getByRole('button', { name: 'Back' }).click()
    await expect(page.getByText('The nearest salon in Hyderabad that you can book right now is about 24 km away.')).toBeVisible()
    await expect(page.getByRole('link', { name: "Your message to us hasn't gone yet. Open the chat." })).toBeVisible()
    await context.setOffline(false)
    await expect(page.getByRole('link', { name: ASKED })).toBeVisible()
    expect(api.chat.received).toHaveLength(1)
  })

  test('what she had typed and not sent stays, with the request under it', async ({ page, context, api }) => {
    api.salons = [far(24.3)]
    await signedIn(context, api)
    await page.goto('/help/chat')
    await words(page).fill('How do I pay?')
    await page.goto('/')
    await tell(page).click()
    await expect(words(page)).toHaveValue(/^How do I pay\?\n\nPlease tell me when a salon opens near me\./)
  })

  test('with a filter or words on, nothing is said of the nearest', async ({ page, context, api }) => {
    api.salons = [far(24.3)]
    await signedIn(context, api)
    await page.goto('/')
    await expect(tell(page)).toBeVisible()
    await page.getByRole('searchbox', { name: 'Search salons' }).fill('Shine')
    await expect(tell(page)).toHaveCount(0)
    await expect(page.getByText(/The nearest salon/)).toHaveCount(0)
  })

  test('with a price tab or a filter on, nothing is said of the nearest', async ({ page, context, api }) => {
    api.salons = Array.from({ length: 12 }, (_, i) => far(24 + i, { id: `f${i}`, name: `Far ${i}`, priceGroup: i % 2 ? 'MID' : 'POCKET', womenStaff: true }))
    await signedIn(context, api)
    await page.goto('/')
    await expect(page.getByText(/^The nearest salon in Hyderabad/)).toBeVisible()
    await page.getByRole('tab', { name: /Mid-range/ }).click()
    await expect(page.getByText('Shows usual prices, not quality.')).toBeVisible()
    await expect(page.getByText(/The nearest salon/)).toHaveCount(0)
    await expect(tell(page)).toHaveCount(0)
    await page.getByRole('tab', { name: 'All' }).click()
    await expect(tell(page)).toBeVisible()
    await page.getByRole('button', { name: /^Filter/ }).click()
    const sheet = page.getByRole('dialog')
    await sheet.getByRole('button', { name: 'Women staff' }).click()
    await sheet.getByRole('button', { name: /^Show/ }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByText('Far 0', { exact: true })).toBeVisible()
    await expect(page.getByText(/The nearest salon/)).toHaveCount(0)
    await expect(tell(page)).toHaveCount(0)
  })

  // Sneha, F1: the server's list leaves a paused salon out and doesn't say so
  test('a paused salon next door: never "no salon", "all salons" or "the nearest" as if it weren’t there', async ({ page, context, api }) => {
    api.salons = [far(1), far(24.3, { id: 's7', name: 'Second' })]
    api.salonPausedUntil = new Date(Date.now() + 3 * 60 * MIN).toISOString()
    await signedIn(context, api)
    await page.goto('/')
    await expect(page.getByText('The nearest salon in Hyderabad that you can book right now is about 24 km away.')).toBeVisible()
    await expect(page.getByRole('heading', { name: '1 salon you can book right now in Hyderabad' })).toBeVisible()
    await page.getByRole('searchbox', { name: 'Search salons' }).fill('Shine')
    await expect(page.getByText('No salon named ‘Shine’ in Hyderabad that you can book right now')).toBeVisible()
    await page.getByRole('button', { name: 'Clear search' }).last().click()
    api.salons = [far(1), far(24.3, { id: 's7', name: 'Second', elsewhere: true })]
    await page.goto('/')
    await expect(page.getByRole('heading', { name: "There's no salon in Hyderabad you can book right now. The nearest one you can book is about 24 km away." })).toBeVisible()
    api.salons = [far(1)]
    await page.reload()
    await expect(page.getByText('No salon near you that you can book right now')).toBeVisible()
    api.salonPausedUntil = null
    await page.reload()
    await expect(page.getByText('Shine Unisex Salon')).toBeVisible()
  })

  // Sneha, F2
  test('written over with a question, it goes as a question: nothing is promised, and she hasn’t asked to be told', async ({ page, context, api }) => {
    api.salons = [far(24.3)]
    await signedIn(context, api)
    await page.goto('/')
    await tell(page).click()
    await expect(page.getByText(PROMISE)).toBeVisible()
    await words(page).fill('How do I change my number?')
    await expect(page.getByText(PROMISE)).toHaveCount(0)
    await expect(page.getByText(PLACE)).toHaveCount(0)
    await send(page).click()
    await expect(page.getByText(/· Sent$/)).toBeVisible()
    await expect(page.getByText(PROMISE)).toHaveCount(0)
    expect(api.chat.received.map(({ about, readyWords }) => ({ about, readyWords }))).toEqual([{ about: null, readyWords: false }])
    expect(api.chat.tellMe()).toEqual([])
    await page.goto('/')
    await expect(tell(page)).toBeVisible()
  })

  // Sneha, F4 and L1
  test('another phone knows her request by its words; told, or ended by itself, it is over and can be asked again', async ({ page, context, api }) => {
    api.salons = [far(24.3)]
    await signedIn(context, api)
    await page.goto('/')
    await tell(page).click()
    await send(page).click()
    await expect(page.getByText(/· Sent$/)).toBeVisible()
    // (As on a phone that never sent it)
    const kept = await page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.startsWith('ad.tellMe.'))!
      const value = localStorage.getItem(key)!
      localStorage.removeItem(key)
      return { key, value }
    })
    await page.reload()
    await expect(page.getByText(PROMISE)).toBeVisible()
    await expect(page.getByText(HELLO)).toHaveCount(0)
    await page.evaluate(({ key, value }) => localStorage.setItem(key, value), kept)
    // A question of hers goes to a request of its own, and stays apart
    await words(page).fill('How do I pay?')
    await send(page).click()
    await expect(page.getByText("We've got your message.", { exact: false })).toBeVisible()
    await page.goto('/')
    await expect(page.getByRole('link', { name: ASKED })).toBeVisible()
    api.chat.endTellMe('A salon opened near you: Royal Cuts.')
    await page.getByRole('link', { name: ASKED }).click()
    await expect(page.getByText('A salon opened near you: Royal Cuts.')).toBeVisible()
    await page.getByRole('button', { name: 'Back' }).click()
    await expect(tell(page)).toBeVisible()
    await tell(page).click()
    await send(page).click()
    await expect(page.getByText(PROMISE)).toBeVisible()
    // Ended by itself after 12 months: no word from us, nothing promised any more
    api.chat.endTellMe(null)
    await page.reload()
    await expect(page.getByText(/^Solved/).last()).toBeVisible()
    await expect(page.getByText(PROMISE)).toHaveCount(0)
    await page.goto('/')
    await expect(tell(page)).toBeVisible()
  })

  // Sneha, F5: in Tamil with large text the box ends above the place
  test('Tamil, text at 130%: that her location is in the message stands above the box, in sight', async ({ page, context, api }) => {
    api.salons = [far(24.3)]
    await signedIn(context, api)
    await context.addInitScript(() => localStorage.setItem('language', 'ta'))
    await page.goto('/')
    await page.getByRole('link', { name: 'அருகில் சலூன் வந்தால் சொல்லுங்கள்' }).click()
    await page.locator('html').evaluate((el) => { el.style.fontSize = '130%' })
    const line = page.locator('#chat-place')
    await expect(line).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('textbox')).toHaveAttribute('aria-describedby', 'chat-place')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  })

  test('a location known only roughly: no distance is claimed', async ({ page, context, api }) => {
    api.salons = [far(24.3)]
    await signedIn(context, api, { location: false })
    await context.setGeolocation({ latitude: 28.627, longitude: 77.372, accuracy: 20_000 })
    await page.goto('/')
    await page.getByRole('button', { name: 'Allow location' }).click()
    await expect(page.getByRole('heading', { name: '1 salon you can book right now in Hyderabad' })).toBeVisible()
    await expect(page.getByText(/The nearest salon/)).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Ask us to add a salon' })).toBeVisible()
  })

  test('no bookable salon anywhere: "Tell me when one opens" first, and no "sooner"', async ({ page, context, api }) => {
    api.salons = []
    await signedIn(context, api)
    await page.goto('/')
    await expect(page.getByText('No salon near you that you can book right now')).toBeVisible()
    await expect(page.getByText("We're adding salons area by area.", { exact: true })).toBeVisible()
    await expect(page.getByText(/sooner/)).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Look near another place' })).toHaveCount(0)
    await tell(page).click()
    await words(page).fill('Please tell me when a salon opens near me.\nSector 62, Noida\nLocation: 28.627, 77.372')
    await send(page).click()
    await expect(page.getByText(/· Sent$/)).toBeVisible()
    expect(api.chat.received[0]).toMatchObject({ message: 'Please tell me when a salon opens near me.\nSector 62, Noida\nLocation: 28.627, 77.372', about: 'salons/tell-me', readyWords: false })
    // She wrote something: our team looks at it
    expect(api.chat.tellMe()).toEqual([{ number: 'CLZ-1001', status: 'OPEN' }])
    await page.goto('/')
    await expect(page.getByRole('link', { name: ASKED })).toBeVisible()
  })
})

test.describe('a phone whose clock is wrong', () => {
  async function atTheDoor(context: BrowserContext, api: MockApi, startsIn: number) {
    await signedIn(context, api)
    const b = api.makeBooking('b1', ['v1'], new Date(Date.now() + startsIn * MIN).toISOString()) as Record<string, any>
    api.bookings = [b]
    return b
  }

  test('20 minutes fast, the salon still waits: the start code and "I can\'t find the salon" are there', async ({ page, context, api }) => {
    const b = await atTheDoor(context, api, -2)
    await phoneClock(context, api, 20 * MIN)
    await page.goto(`/bookings/${b.id}`)
    await expect(page.getByRole('img', { name: `Start code ${String(b.startCode).split('').join(' ')}` })).toBeVisible()
    await expect(page.getByRole('button', { name: "I can't find the salon" })).toBeVisible()
    await expect(page.getByText(`We'll tell the salon. Your time is kept until ${minutesAfter(b.startsAt, 10)}.`)).toBeVisible()
    await expect(page.getByText(/^The salon kept this until/)).toHaveCount(0)
    await page.goto('/')
    await expect(page.getByRole('button', { name: "I can't find the salon" })).toBeVisible()
  })

  test('15 minutes slow: a cancel that is late is said to be late', async ({ page, context, api }) => {
    const b = await atTheDoor(context, api, 50)
    b.lateCancelFrom = new Date(Date.now() - 10 * MIN).toISOString()
    await phoneClock(context, api, -15 * MIN)
    await page.goto(`/bookings/${b.id}`)
    await expect(page.getByText(/^Free to cancel until/)).toHaveCount(0)
    await page.getByRole('button', { name: 'Cancel booking' }).click()
    await expect(page.getByText(/counts as a late cancel|late cancel/).first()).toBeVisible()
  })

  // Sneha, F3: the phone was 20 minutes fast and puts itself right with the booking on the screen
  test('put right while the app is open: a cancel that is late is said to be late at once, and one new token is asked for', async ({ page, context, api }) => {
    test.setTimeout(90_000)
    const b = await atTheDoor(context, api, 50)
    b.lateCancelFrom = new Date(Date.now() - 10 * MIN).toISOString()
    await phoneClock(context, api, 20 * MIN)
    await page.goto(`/bookings/${b.id}`)
    await expect(page.getByRole('button', { name: 'Cancel booking' })).toBeVisible()
    await expect(page.getByText(/^Free to cancel until/)).toHaveCount(0)
    const refreshes = () => api.calls.filter((c) => c.path.endsWith('/auth/refresh')).length
    const before = refreshes()
    api.phoneAheadBy = 0
    await page.evaluate(pinClock, -20 * MIN)
    await page.getByRole('button', { name: 'Cancel booking' }).click()
    await expect(page.getByRole('dialog').getByText(/late cancel/).first()).toBeVisible()
    // The answer is lost on the way: asked again with the same token inside the server's 30 seconds, and she stays signed in
    api.loseAnswers = /auth\/refresh$/
    await expect.poll(refreshes, { timeout: 35_000 }).toBe(before + 1)
    api.loseAnswers = null
    await expect.poll(refreshes, { timeout: 10_000 }).toBe(before + 2)
    await expect(page.getByRole('dialog').getByText(/late cancel/).first()).toBeVisible()
    const swaps = api.calls.filter((c) => c.path.endsWith('/auth/refresh')).slice(-2).map((c) => (c.body as { refreshToken: string }).refreshToken)
    expect(swaps[0]).toBe(swaps[1])
    expect([api.graceUsed, api.reused]).toEqual([1, 0])
    await page.reload()
    await expect(page.getByRole('button', { name: 'Cancel booking' })).toBeVisible()
  })

  test('45 minutes slow: Confirm warns that a cancel is late after the free minutes', async ({ page, context, api }) => {
    await signedIn(context, api)
    // 11:30 at 11 o'clock; on the phone it is 10:15
    await phoneClock(context, api, -45 * MIN)
    await page.goto('/salons/s1')
    await page.getByLabel(/Haircut/).check()
    await page.getByRole('button', { name: 'Pick a time' }).click()
    await page.getByRole('button', { name: /^11:30 AM/ }).click()
    await page.getByRole('button', { name: 'Continue with 11:30 AM' }).click()
    await expect(page.getByText('This time starts within the hour, so the booking can\'t be moved. Cancelling more than 10 minutes after booking counts as a late cancel.')).toBeVisible()
  })

  test.describe('in another time zone', () => {
    test.use({ timezoneId: 'America/New_York' })
    test('and its time set by hand to India\'s: the times are India\'s and today is today', async ({ page, context, api }) => {
      const b = await atTheDoor(context, api, 10)
      await phoneClock(context, api, 10.5 * 60 * MIN)
      await page.goto('/')
      await expect(page.getByText(minutesAfter(b.startsAt, 0)).first()).toBeVisible()
      await expect(page.getByText('Today').first()).toBeVisible()
      await expect(page.getByRole('heading', { name: /^Good morning/ })).toBeVisible()
      await expect(page.getByRole('button', { name: "I can't find the salon" })).toBeVisible()
    })
  })
})

test.describe('sharing after a rating', () => {
  for (const stars of [4, 5]) {
    test(`${stars} stars: "Know somebody who'd like …" under the thanks, once`, async ({ page, context, api }) => {
      await context.addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined }))
      await signedIn(context, api)
      const b = api.completedVisit('b9')
      await page.goto(`/bookings/${b.id}`)
      const ask = page.getByText(`Know somebody who'd like ${SALON.name}?`)
      await expect(ask).toHaveCount(0)
      await page.getByRole('radio', { name: `${stars} stars` }).click()
      await page.getByRole('button', { name: 'Send rating' }).click()
      await expect(ask).toBeVisible()
      await page.getByRole('button', { name: 'Share' }).click()
      await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible()
      expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('https://clozest.in/salons/s1')
      await page.reload()
      await expect(page.getByText('Your rating')).toBeVisible()
      await expect(ask).toHaveCount(0)
    })
  }

  // Kabir: after a bad visit the next thing she wants is help
  test('3 stars or fewer: not asked; and it goes when 5 stars become 2', async ({ page, context, api }) => {
    await signedIn(context, api)
    const b = api.completedVisit('b9')
    await page.goto(`/bookings/${b.id}`)
    const ask = page.getByText(/Know somebody/)
    const rate = async (stars: number, button: string) => {
      await page.getByRole('radio', { name: `${stars} stars` }).click()
      await page.getByRole('button', { name: button }).click()
      await expect(page.getByText('Thanks! The salon sees your rating.')).toBeVisible()
    }
    await rate(3, 'Send rating')
    await expect(ask).toHaveCount(0)
    await expect(page.getByText(/Something went wrong\?/)).toHaveCount(0)
    await page.getByRole('button', { name: 'Change rating' }).click()
    await rate(5, 'Save rating')
    await expect(ask).toBeVisible()
    await page.getByRole('button', { name: 'Change rating' }).click()
    await rate(2, 'Save rating')
    await expect(ask).toHaveCount(0)
    await expect(page.getByText(/Something went wrong\?/)).toBeVisible()
  })

  test('a salon that has left Clozest is not offered for sharing', async ({ page, context, api }) => {
    await signedIn(context, api)
    const b = api.completedVisit('b9')
    api.salonGone = true
    await page.goto(`/bookings/${b.id}`)
    await page.getByRole('radio', { name: '5 stars' }).click()
    await page.getByRole('button', { name: 'Send rating' }).click()
    await expect(page.getByText('Thanks! The salon sees your rating.')).toBeVisible()
    await expect(page.getByText(/Know somebody/)).toHaveCount(0)
  })
})
