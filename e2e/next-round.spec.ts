import type { BrowserContext, Page } from '@playwright/test'
import { expect, minutesAfter, phoneClock, signedIn, test } from './helpers'
import { SALON, type MockApi } from './mockApi'

/** The next round, December 2026: a far salon and "Tell me when one opens"; a phone with a wrong clock; sharing after a rating. */

const MIN = 60_000
test.use({ viewport: { width: 360, height: 740 }, permissions: ['geolocation', 'clipboard-read', 'clipboard-write'] })

const tell = (page: Page) => page.getByRole('link', { name: 'Tell me when one opens' })
const words = (page: Page) => page.getByRole('textbox', { name: 'Type a message' })
const send = (page: Page) => page.getByRole('button', { name: 'Send', exact: true })
const PROMISE = "We'll write to you here when a salon opens near you."
const ASKED = "You've asked us. We'll write to you in the chat when a salon opens near you."
const far = (km: number, more = {}) => ({ ...SALON, distanceKm: km, distanceMetres: km * 1000, ...more })

test.describe('the nearest salon is far', () => {
  test('said with the city and the km, asked in the chat, and the button then says so', async ({ page, context, api }) => {
    api.salons = [far(24.3), far(31, { id: 's7', name: 'Second' })]
    await signedIn(context, api)
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'All 2 salons on Clozest in Hyderabad so far' })).toBeVisible()
    await expect(page.getByText('The nearest salon in Hyderabad is about 24 km away.')).toBeVisible()
    // One way to ask, above the cards, on the first screen
    await expect(tell(page)).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('link', { name: 'Ask us to add a salon' })).toHaveCount(0)
    await tell(page).click()
    await expect(words(page)).toHaveValue(/^Please tell me when a salon opens near me\.\nMy area: \nLocation: 28\.627, 77\.372$/)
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
    expect(api.chat.received.map(({ about, topic }) => ({ about, topic }))).toEqual([{ about: 'salons/tell-me', topic: null }])
    await page.goto('/')
    await expect(page.getByRole('link', { name: ASKED })).toBeVisible()
    await expect(tell(page)).toHaveCount(0)
    await page.getByRole('link', { name: ASKED }).click()
    await expect(page.getByText(PROMISE)).toBeVisible()
    await expect(words(page)).toHaveValue('')
    // One opens near her: nothing of it is left
    api.salons = [far(1.2), far(24.3, { id: 's7', name: 'Second' })]
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'All 2 salons on Clozest in Hyderabad so far' })).toBeVisible()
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
    await expect(page.getByText('The nearest salon in Hyderabad is about 24 km away.')).toBeVisible()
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

  test('a location known only roughly: no distance is claimed', async ({ page, context, api }) => {
    api.salons = [far(24.3)]
    await signedIn(context, api, { location: false })
    await context.setGeolocation({ latitude: 28.627, longitude: 77.372, accuracy: 20_000 })
    await page.goto('/')
    await page.getByRole('button', { name: 'Allow location' }).click()
    await expect(page.getByRole('heading', { name: '1 salon on Clozest in Hyderabad so far' })).toBeVisible()
    await expect(page.getByText(/The nearest salon/)).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Ask us to add a salon' })).toBeVisible()
  })

  test('no bookable salon anywhere: "Tell me when one opens" first, and no "sooner"', async ({ page, context, api }) => {
    api.salons = []
    await signedIn(context, api)
    await page.goto('/')
    await expect(page.getByText('No salons near you yet')).toBeVisible()
    await expect(page.getByText("We're adding salons area by area.", { exact: true })).toBeVisible()
    await expect(page.getByText(/sooner/)).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Look near another place' })).toHaveCount(0)
    await tell(page).click()
    await words(page).fill('Please tell me when a salon opens near me.\nMy area: Sector 62, Noida\nLocation: 28.627, 77.372')
    await send(page).click()
    await expect(page.getByText(/· Sent$/)).toBeVisible()
    expect(api.chat.received[0]).toMatchObject({ message: 'Please tell me when a salon opens near me.\nMy area: Sector 62, Noida\nLocation: 28.627, 77.372', about: 'salons/tell-me' })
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
  for (const stars of [2, 5]) {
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
