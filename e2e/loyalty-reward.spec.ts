import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { addDays, istInstant, SERVICES, todayIst } from './mockApi'
import { expect, languageKept, signedIn, test } from './helpers'
import type { Page } from '@playwright/test'
import type { MockApi } from './mockApi'

/**
 * A Pro loyalty reward the customer has earned at the salon, on the free times and the confirm screen (backend
 * docs/grow-pro/api.md §4.3): `reward {percent}` and each start's `rewardTotalPaise` come from the backend, priced as
 * POST /bookings prices it, and are shown as they are. docs/scenarios.md L1–L15.
 */

const tomorrow = () => addDays(todayIst(), 1)

/** A text of the app in a language, from its own files, with its blanks filled. */
function text(lang: string, key: string, fill: Record<string, string | number> = {}): string {
  const [area, name] = key.split('.')
  const raw = (JSON.parse(readFileSync(join(process.cwd(), 'src/i18n', lang, `${area}.json`), 'utf8')) as Record<string, string>)[name]
  return Object.entries(fill).reduce((s, [k, v]) => s.replace(`{${k}}`, String(v)), raw)
}

/**
 * Continue to Confirm and wait for its own read of the free times (Confirm reads them again on opening), so a price
 * changed by the test afterwards is one Confirm has not seen.
 */
async function continueToConfirm(page: Page, api: MockApi, time: string) {
  const reads = () => api.calls.filter((c) => c.path.includes('/availability')).length
  const before = reads()
  await page.getByRole('button', { name: `Continue with ${time}` }).click()
  await expect(page).toHaveURL(/\/confirm$/)
  // The times screen can still be drawn for a moment after the address changes: Confirm's own button first
  await expect(page.getByRole('button', { name: 'Book now' })).toBeVisible()
  await expect.poll(reads).toBeGreaterThan(before)
  await page.waitForLoadState('networkidle')
}

async function toTimes(page: Page, services: RegExp[] = [/Haircut/]) {
  await page.goto('/salons/s1')
  for (const s of services) await page.getByLabel(s).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('button', { name: 'Tomorrow' }).click()
}

test('the reward on the times it lowers, not on those where the offer is lower; the booking charges what Confirm showed', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.loyaltyReward = 50
  // 60% off the haircut tomorrow 13:00–16:00: ₹80 there, below the reward's ₹100
  api.offers = [{ id: 'of1', percentOff: 60, allServices: false, serviceIds: ['v1'], startsOn: tomorrow(), endsOn: tomorrow(), from: '13:00', until: '16:00' }]
  await toTimes(page)
  await expect(page.getByText('Your loyalty reward: 50% off', { exact: true })).toBeVisible()
  const ten = page.getByRole('button', { name: /^10:00 AM to 10:30 AM ?, ₹100 with your reward, instead of ₹200$/ })
  await expect(ten.locator('s')).toHaveText('₹200')
  await expect(ten).toContainText('₹100')
  // The offer's times: no reward price (it lowers nothing there)
  const one = page.getByRole('button', { name: /^1:00 PM to 1:30 PM$/ })
  await expect(one).not.toContainText('₹')

  await ten.click()
  await page.getByRole('button', { name: 'Continue with 10:00 AM' }).click()
  await expect(page).toHaveURL(/\/confirm$/)
  // The times screen can still be drawn for a moment after the address changes: Confirm's own button first
  await expect(page.getByRole('button', { name: 'Book now' })).toBeVisible()
  // The service's own line and the total: each ₹200 crossed out beside ₹100
  await expect(page.locator('s', { hasText: '₹200' })).toHaveCount(2)
  await expect(page.getByText('Your loyalty reward: 50% off', { exact: true })).toBeVisible()
  await expect(page.getByText('Usual prices above; your reward is in the total.')).toHaveCount(0)
  await expect(page.getByText("The salon's offer price at this time.")).toHaveCount(0)
  const total = page.locator('div').filter({ hasText: /^Total · about/ }).last()
  await expect(total).toContainText('₹100')
  await page.getByRole('button', { name: 'Book now' }).click()

  await expect(page).toHaveURL(/\/bookings\/b1/)
  expect(api.bookings[0].totalPricePaise).toBe(10000)
  await expect(page.getByText('Booked with your loyalty reward: 50% off.')).toBeVisible()
  await expect(page.getByText("Booked at the salon's offer price.")).toHaveCount(0)
  // Held by this booking: the next free times show none
  expect(api.loyaltyReward).toBeNull()
})

test('at a time where it lowers nothing, Confirm says the reward is kept; with two services each takes the lower price', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.loyaltyReward = 50
  api.offers = [{ id: 'of1', percentOff: 60, allServices: false, serviceIds: ['v1'], startsOn: tomorrow(), endsOn: tomorrow(), from: '13:00', until: '16:00' }]
  // Haircut alone at 1 PM: the offer's ₹80 is below the reward's ₹100, so the reward stays
  await toTimes(page)
  await page.getByRole('button', { name: /^1:00 PM to / }).click()
  await page.getByRole('button', { name: 'Continue with 1:00 PM' }).click()
  await expect(page.getByText("The salon's offer price at this time.")).toBeVisible()
  await expect(page.getByText("Your loyalty reward (50% off) stays for a later booking: it doesn't lower the price at the time you picked.")).toBeVisible()
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page).toHaveURL(/\/bookings\/b1/)
  expect(api.bookings[0].totalPricePaise).toBe(8000)
  expect(api.loyaltyReward).toBe(50)   // kept
  await expect(page.getByText(/loyalty reward/)).toHaveCount(0)

  // Haircut and beard trim at 3:45 PM: the haircut at its offer (₹80), the trim with the reward (₹50): ₹130 in all
  await toTimes(page, [/Haircut/, /Beard trim/])
  // An offer is in this time's price: the total alone, nothing crossed out on the time (no 30-day line on that screen)
  const t = page.getByRole('button', { name: /^3:45 PM to 4:30 PM ₹130$/ })
  await expect(t.locator('s')).toHaveCount(0)
  await t.click()
  await page.getByRole('button', { name: 'Continue with 3:45 PM' }).click()
  await expect(page).toHaveURL(/\/confirm$/)
  // The times screen can still be drawn for a moment after the address changes: Confirm's own button first
  await expect(page.getByRole('button', { name: 'Book now' })).toBeVisible()
  // Crossed out: the backend's total with the haircut at its 30-day lowest (₹200) and the trim at what is paid (₹50)
  await expect(page.locator('s', { hasText: '₹250' })).toBeVisible()
  await expect(page.getByText('Lowest in the 30 days before this offer: ₹200')).toBeVisible()
  // The trim is the reward's line: ₹100 crossed out, ₹50, and no 30-day line for it
  await expect(page.locator('li', { hasText: 'Beard trim' }).locator('s')).toHaveText('₹100')
  await expect(page.locator('li', { hasText: 'Beard trim' })).not.toContainText('Lowest')
  await expect(page.getByText('Your loyalty reward: 50% off', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page).toHaveURL(/\/bookings\/b2/)
  expect(api.bookings[1].totalPricePaise).toBe(13000)
  await expect(page.getByText('Booked with your loyalty reward: 50% off.')).toBeVisible()
})

test('no reward: no line and no prices on the times, Confirm as before', async ({ page, context, api }) => {
  await signedIn(context, api)
  await toTimes(page)
  await expect(page.getByRole('button', { name: /^10:00 AM to 10:30 AM$/ })).toBeVisible()
  await expect(page.getByText(/loyalty reward/)).toHaveCount(0)
  await expect(page.getByRole('main').getByText(/₹/)).toHaveCount(0)
  await page.getByRole('button', { name: /^10:00 AM to / }).click()
  await page.getByRole('button', { name: 'Continue with 10:00 AM' }).click()
  await expect(page).toHaveURL(/\/confirm$/)
  // The times screen can still be drawn for a moment after the address changes: Confirm's own button first
  await expect(page.getByRole('button', { name: 'Book now' })).toBeVisible()
  await expect(page.locator('s')).toHaveCount(0)
  await expect(page.getByText(/loyalty reward/)).toHaveCount(0)
})

test('signed out: the times open only after sign-in, and nothing of a reward is read before', async ({ page, context, api }) => {
  await languageKept(context)
  api.loyaltyReward = 50
  await page.goto('/salons/s1/book')
  await expect(page).toHaveURL(/\/signin$/)
  await expect(page.getByText(/loyalty reward/)).toHaveCount(0)
  expect(api.calls.some((c) => c.path.includes('/availability'))).toBe(false)
})

test('moving a booking that holds a reward: the times show its own reward (struck price), and no loyalty rule line (Sneha M5, backend 823f1d6)', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '10:00'), undefined, 50))
  api.loyaltyReward = null
  api.loyaltyRule = { every: 6, percent: 50, count: 3 }
  await page.goto('/bookings/b1')
  await expect(page.getByText('Booked with your loyalty reward: 50% off.')).toBeVisible()
  await page.getByRole('button', { name: 'Move to another time' }).click()
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  // The reward the booking holds, on the times it lowers: ₹200 struck, ₹100
  await expect(page.getByText('Your loyalty reward: 50% off', { exact: true })).toBeVisible()
  const five = page.getByRole('button', { name: /^5:15 PM to 5:45 PM ?, ₹100 with your reward, instead of ₹200$/ })
  await expect(five.locator('s')).toHaveText('₹200')
  // No rule while moving (loyalty null): no count, no How it works
  await expect(page.getByText(/ of \d+ visits$/)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'How it works' })).toHaveCount(0)
  expect(api.calls.filter((c) => c.path.includes('/availability')).every((c) => c.path.includes('moving=b1'))).toBe(true)
  await five.click()
  await page.getByRole('button', { name: 'Move to 5:15 PM' }).click()
  await expect(page).toHaveURL(/\/bookings\/b1$/)
  // Priced again at the new time, the reward still lowers it: kept by the booking
  expect(api.bookings[0].totalPricePaise).toBe(10000)
})

test('moving a booking without a reward: none shows, even with one earned (the booking keeps its own pricing)', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '10:00')))
  api.loyaltyReward = 50
  await page.goto('/bookings/b1')
  await page.getByRole('button', { name: 'Move to another time' }).click()
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  await expect(page.getByRole('button', { name: /^5:15 PM to 5:45 PM$/ })).toBeVisible()
  await expect(page.getByText('Your loyalty reward: 50% off', { exact: true })).toHaveCount(0)
})

for (const lang of ['en', 'te', 'hi'] as const) {
  test(`${lang}: the reward's prices fit a 360px phone with text at 130%`, async ({ page, context, api }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await signedIn(context, api)
    await context.addInitScript((l) => {
      localStorage.setItem('language', l)
      // The phone's text size at 130%: every rem grows with it
      document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '130%' })
    }, lang)
    api.loyaltyReward = 50
    // The longest prices: haircut and hair colour ("from" ₹800), from ₹1,000, with the reward from ₹500
    await page.goto('/salons/s1')
    await page.locator('input[type="checkbox"]').nth(0).check()
    await page.locator('input[type="checkbox"]').nth(2).check()
    await page.getByRole('button', { name: text(lang, 'salon.pickTime') }).click()
    await expect(page).toHaveURL(/\/book$/)
    await expect(page.getByText(text(lang, 'salon.rewardLine', { percent: 50 }), { exact: true })).toBeVisible()
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('20.8px')
    const chips = page.locator('button[aria-pressed]').filter({ has: page.locator('s') })
    expect(await chips.count()).toBeGreaterThan(0)
    for (const c of await chips.all()) {
      // Nothing cut off or pushed past the chip, and the chip inside the screen
      const outside = await c.evaluate((el) => {
        const box = el.getBoundingClientRect()
        const out = [...el.querySelectorAll('span:not(.sr-only), s')].filter((x) => {
          const r = x.getBoundingClientRect()
          return r.left < box.left - 0.5 || r.right > box.right + 0.5
        }).map((x) => `${x.textContent} ${Math.round(x.getBoundingClientRect().width)} in ${Math.round(box.width)}`)
        return box.right <= window.innerWidth ? out : [...out, 'chip past the screen']
      })
      expect(outside).toEqual([])
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)

    await chips.first().click()
    const [before] = text(lang, 'salon.continueWithPrice').split('{time}')
    await page.getByRole('button', { name: new RegExp(`^${before}.* · .*₹`) }).click()
    await expect(page).toHaveURL(/\/confirm$/)
    await expect(page.getByRole('button', { name: text(lang, 'salon.bookNow') })).toBeVisible()
    await expect(page.getByText(text(lang, 'salon.rewardLine', { percent: 50 }), { exact: true })).toBeVisible()
    // Each service's own line shows the reward: its price crossed out
    await expect(page.locator('li s')).toHaveCount(2)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  })
}

test('the price changed after Confirm showed it (an offer started): nothing booked, the new price shown, booked once confirmed again', async ({ page, context, api }) => {
  await signedIn(context, api)
  await toTimes(page)
  await page.getByRole('button', { name: /^10:00 AM to / }).click()
  await continueToConfirm(page, api, '10:00 AM')
  const total = page.locator('div').filter({ hasText: /^Total · about/ }).last()
  await expect(total).toContainText('₹200')
  // The salon publishes 25% off the haircut tomorrow while Confirm is open
  api.offers = [{ id: 'of1', percentOff: 25, allServices: false, serviceIds: ['v1'], startsOn: tomorrow(), endsOn: tomorrow(), from: null, until: null }]
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page.getByRole('alert')).toContainText('The price changed just now. It is now ₹150. Check it, then tap Book now again.')
  expect(api.bookings).toHaveLength(0)
  // While the prices are read again Book now is only busy (aria-disabled), never disabled: the focus stays on it
  const bookNow = page.getByRole('button', { name: 'Book now' })
  await expect(bookNow).not.toHaveAttribute('disabled')
  await expect(bookNow).toBeFocused()
  expect(api.priceChangedAnswers).toBe(1)
  // Read again: the total on screen is the new one, with the offer
  await expect(total).toContainText('₹150')
  await expect(page.getByText("The salon's offer price at this time.")).toBeVisible()
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page).toHaveURL(/\/bookings\/b1/)
  expect(api.bookings[0].totalPricePaise).toBe(15000)
  const sent = api.calls.filter((c) => c.method === 'POST' && c.path === '/api/v1/bookings').map((c) => (c.body as { expectedPricePaise: number }).expectedPricePaise)
  expect(sent).toEqual([20000, 15000])
  // The same attempt: nothing was booked by the first try
  const keys = api.calls.filter((c) => c.method === 'POST' && c.path === '/api/v1/bookings').map((c) => c.idempotencyKey)
  expect(new Set(keys).size).toBe(1)
})

test('a fixed price became “from” meanwhile, the same amount: nothing booked until it is seen and confirmed again', async ({ page, context, api }) => {
  await signedIn(context, api)
  await toTimes(page)
  await page.getByRole('button', { name: /^10:00 AM to / }).click()
  await continueToConfirm(page, api, '10:00 AM')
  const haircut = SERVICES[0]
  try {
    haircut.priceIsFrom = true
    await page.getByRole('button', { name: 'Book now' }).click()
    await expect(page.getByRole('alert')).toContainText('It is now from ₹200.')
    expect(api.bookings).toHaveLength(0)
    await expect(page.locator('div').filter({ hasText: /^Total · about/ }).last()).toContainText('from ₹200')
    await page.getByRole('button', { name: 'Book now' }).click()
    await expect(page).toHaveURL(/\/bookings\/b1/)
    const sent = api.calls.filter((c) => c.method === 'POST' && c.path === '/api/v1/bookings').map((c) => (c.body as { expectedPriceIsFrom: boolean }).expectedPriceIsFrom)
    expect(sent).toEqual([false, true])
  } finally {
    haircut.priceIsFrom = false
  }
})

test('the reward went meanwhile (used at the counter): Confirm showed ₹100, nothing booked at ₹200 until confirmed again', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.loyaltyReward = 50
  await toTimes(page)
  await page.getByRole('button', { name: /^10:00 AM to / }).click()
  await continueToConfirm(page, api, '10:00 AM')
  await expect(page.getByText('Your loyalty reward: 50% off', { exact: true })).toBeVisible()
  api.loyaltyReward = null
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page.getByRole('alert')).toContainText('It is now ₹200.')
  expect(api.bookings).toHaveLength(0)
  await expect(page.getByText('Your loyalty reward: 50% off', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page).toHaveURL(/\/bookings\/b1/)
  expect(api.bookings[0].totalPricePaise).toBe(20000)
})

// ---------- the salon's loyalty terms and the count toward it (Pooja's H2 (a); Arjun's availability `loyalty`, decided) ----------

test('the loyalty terms open the first time the count shows for a salon, and stay one tap away after', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.loyaltyRule = { every: 6, percent: 50, count: 2 }
  await toTimes(page)
  await expect(page.getByText('2 of 6 visits', { exact: true })).toBeVisible()
  // Pooja's round 8b: the offer sentence too (a condition that uses up the reward)
  const terms = "Loyalty at Shine Unisex Salon: every 6th visit 50% off. A visit counts once it is done, one a day. Visits, and a reward you've earned, count for 12 months after your last visit. With an offer, each service gets the lower price, and the reward is used when it lowers any service. If this reward ends at the salon, new visits don't count. If it starts again later, the visits in between still don't count. A reward you've earned can be used for 30 more days, as long as the salon takes bookings, then it ends. If the salon closes on Clozest, its rewards end."
  await expect(page.getByText(terms, { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'How it works' })).toHaveAttribute('aria-expanded', 'true')
  // The next time: closed, and one tap opens it again
  await toTimes(page)
  await expect(page.getByText('2 of 6 visits', { exact: true })).toBeVisible()
  await expect(page.getByText(terms, { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'How it works' }).click()
  await expect(page.getByText(terms, { exact: true })).toBeVisible()
  // The ordinal in English: 1st, 2nd, 3rd, 11th, 21st
  api.loyaltyRule = { every: 3, percent: 20, count: 0 }
  await toTimes(page)
  await page.getByRole('button', { name: 'How it works' }).click()
  await expect(page.getByText(/^Loyalty at Shine Unisex Salon: every 3rd visit 20% off\./)).toBeVisible()
})

for (const c of [{ name: 'null (the salon’s loyalty isn’t running)', missing: false }, { name: 'missing (an older backend)', missing: true }]) {
  test(`loyalty ${c.name}: nothing new shows`, async ({ page, context, api }) => {
    await signedIn(context, api)
    api.loyaltyRule = null
    api.loyaltyFieldMissing = c.missing
    await toTimes(page)
    await expect(page.getByRole('button', { name: /^10:00 AM/ })).toBeVisible()
    await expect(page.getByText(/ of \d+ visits$/)).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'How it works' })).toHaveCount(0)
  })
}

for (const lang of ['en', 'hi', 'te']) {
  test(`the loyalty count and terms at 360 px with 130% text in ${lang}: nothing past the edge`, async ({ page, context, api }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await context.addInitScript((l) => {
      localStorage.setItem('language', l)
      document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '130%' })
    }, lang)
    await signedIn(context, api)
    api.loyaltyRule = { every: 6, percent: 50, count: 5 }
    await page.goto('/salons/s1')
    await page.locator('input[type="checkbox"]').nth(0).check()
    await page.getByRole('button', { name: text(lang, 'salon.pickTime') }).click()
    await expect(page).toHaveURL(/\/book$/)
    const count = page.getByText(text(lang, 'salon.loyaltyProgress', { count: 5, every: 6 }), { exact: true })
    await expect(count).toBeVisible()
    const terms = page.getByText(/Shine Unisex Salon/).last()
    await expect(terms).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
    // The count, its button and the terms: inside the screen, nothing cut off
    for (const el of [count, page.getByRole('button', { name: text(lang, 'salon.loyaltyHow') }), terms]) {
      const box = (await el.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(360.5)
      expect(await el.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1)
    }
  })
}

// ---------- backend 97b396d (Arjun's fields for Kavya): myReward, countedSince, rewardEnds ----------

test('Ananya 13: the salon page names an earned reward before any service is picked; none, nothing', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.loyaltyReward = 50
  await page.goto('/salons/s1')
  await expect(page.getByText('You have 50% off your next booking here', { exact: true })).toBeVisible()
  api.loyaltyReward = null
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Shine Unisex Salon' }).first()).toBeVisible()
  await expect(page.getByText(/off your next booking here/)).toHaveCount(0)
})

test('the count says since when it counts (countedSince); without it, the count alone', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.loyaltyRule = { every: 6, percent: 50, count: 2, countedSince: '2026-11-15' }
  await toTimes(page)
  await expect(page.getByText('2 of 6 visits, counted since 15 Nov', { exact: true })).toBeVisible()
  api.loyaltyRule = { every: 6, percent: 50, count: 2 }
  await toTimes(page)
  await expect(page.getByText('2 of 6 visits', { exact: true })).toBeVisible()
})

test('Deepak: cancelling a booking whose reward has ended says it doesn’t come back; a reward still valid, nothing', async ({ page, context, api }) => {
  await signedIn(context, api)
  const b = api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '10:00'), undefined, 50)
  b.rewardEnds = new Date(Date.now() - 3_600_000).toISOString()
  api.bookings.push(b)
  await page.goto('/bookings/b1')
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  const sheet = page.getByRole('dialog', { name: 'Cancel this booking?' })
  await expect(sheet.getByText("If you cancel, your 50% reward doesn't come back: it has ended.")).toBeVisible()
  b.rewardEnds = new Date(Date.now() + 20 * 86_400_000).toISOString()
  await page.reload()
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  await expect(page.getByRole('dialog', { name: 'Cancel this booking?' })).toBeVisible()
  await expect(page.getByText(/reward doesn't come back/)).toHaveCount(0)
})

for (const lang of ['en', 'hi', 'te']) {
  test(`the earned-reward line and the cancel line at 360 px with 130% text in ${lang}: nothing past the edge`, async ({ page, context, api }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await context.addInitScript((l) => {
      localStorage.setItem('language', l)
      document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '130%' })
    }, lang)
    await signedIn(context, api)
    api.loyaltyReward = 50
    await page.goto('/salons/s1')
    await expect(page.getByText(text(lang, 'salon.myReward', { percent: 50 }), { exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
    const b = api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '10:00'), undefined, 50)
    b.rewardEnds = new Date(Date.now() - 3_600_000).toISOString()
    api.bookings.push(b)
    await page.goto('/bookings/b1')
    await page.getByRole('button', { name: text(lang, 'bookings.cancelBooking') }).click()
    await expect(page.getByText(text(lang, 'bookings.cancelRewardEnded', { percent: 50 }))).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  })
}

test('a reward that beats the offer on every service: each line crosses out its list price, the total crosses out nothing', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.loyaltyReward = 50
  api.offers = [{ id: 'of1', percentOff: 20, allServices: true, serviceIds: [], startsOn: tomorrow(), endsOn: tomorrow(), from: null, until: null }]
  await toTimes(page, [/Haircut/, /Beard trim/])
  await page.getByRole('button', { name: /^3:45 PM to / }).click()
  await page.getByRole('button', { name: 'Continue with 3:45 PM' }).click()
  await expect(page.getByRole('button', { name: 'Book now' })).toBeVisible()
  await expect(page.locator('li', { hasText: 'Haircut' }).locator('s')).toHaveText('₹200')
  await expect(page.locator('li', { hasText: 'Beard trim' }).locator('s')).toHaveText('₹100')
  // ₹240 is the offer's total, never crossed out beside ₹150
  await expect(page.locator('s')).toHaveCount(2)
  await expect(page.locator('s', { hasText: '₹240' })).toHaveCount(0)
})
