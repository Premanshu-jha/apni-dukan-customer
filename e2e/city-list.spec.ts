import type { Page } from '@playwright/test'
import { expect, signedIn, test } from './helpers'
import type { MockApi } from './mockApi'

/** The city's salons on Home: C1 and C2 of design/city-and-profile (every salon, price tabs, search, filter, paging, states). */

type Group = 'POCKET' | 'MID' | 'HIGHER' | null
const GROUPS: Group[] = ['POCKET', 'MID', 'HIGHER']
/** `n` salons, each 100 m further: s000 nearest. Groups in turn, every tenth without one. */
function town(n: number, over: (i: number) => Record<string, unknown> = () => ({})) {
  return Array.from({ length: n }, (_, i) => ({
    id: `s${String(i).padStart(3, '0')}`, name: `Salon ${i}`, area: 'Yapral', addressLine: 'Main Road', city: 'Hyderabad',
    distanceKm: 0.1 * (i + 1), distanceMetres: 100 * (i + 1), category: i % 2 ? 'BEAUTY_PARLOUR' : 'MENS_SALON', priceGroup: i % 10 === 9 ? null : GROUPS[i % 3],
    rating: { count: 12, average: 4.6, tags: [] }, topServices: [{ name: 'Haircut', pricePaise: 20000, priceIsFrom: false }, { name: 'Beard trim', pricePaise: 10000, priceIsFrom: false }],
    openNow: true, today: { weekday: 3, open: '09:00', close: '21:00' }, ...over(i),
  }))
}
const cards = (page: Page) => page.locator('#salon-list a[data-salon]')
const tab = (page: Page, name: string) => page.getByRole('tab', { name })
const box = (page: Page) => page.getByRole('searchbox', { name: 'Search salons' })
const lastAsked = (api: MockApi) => new URLSearchParams(api.city.asked.at(-1))
/** Past the end of what is drawn, again and again, until the list stops growing. */
async function toTheEnd(page: Page, total: number) {
  await expect(async () => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await expect(cards(page)).toHaveCount(total, { timeout: 300 })
  }).toPass({ timeout: 15_000 })
}
const nothingRunsOff = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)

test.use({ viewport: { width: 360, height: 720 } })

test('every salon of the city, nearest first: the next 30 come by themselves when 10 are left, to the end', async ({ page, context, api }) => {
  api.salons = town(75)
  await signedIn(context, api)
  await page.goto('/')
  await expect(page.getByText('Nearest first. No salon can pay to move up.')).toBeVisible()
  await expect(cards(page)).toHaveCount(30)
  expect(api.city.asked).toHaveLength(1)
  // The 20th card: 10 left below it
  await cards(page).nth(18).scrollIntoViewIfNeeded()
  expect(api.city.asked).toHaveLength(1)
  await cards(page).nth(21).scrollIntoViewIfNeeded()
  await expect(cards(page)).toHaveCount(60)
  expect(lastAsked(api).get('cursor')).toBeTruthy()
  await toTheEnd(page, 75)
  expect(api.city.asked).toHaveLength(3)
  expect(await cards(page).evaluateAll((all) => all.map((a) => a.getAttribute('data-salon')))).toEqual(api.salons.map((s) => s.id))
  await expect(page.getByText("That's every salon you can book right now in Hyderabad.")).toBeVisible()
  await expect(page.getByRole('link', { name: 'Ask us to add a salon' })).toBeVisible()
  await expect(page.getByRole('button', { name: /more/i })).toHaveCount(0)
})

test('exactly 30 salons: one page, no second request, and the end is said', async ({ page, context, api }) => {
  api.salons = town(30)
  await signedIn(context, api)
  await page.goto('/')
  await toTheEnd(page, 30)
  await expect(page.getByText("That's every salon you can book right now in Hyderabad.")).toBeVisible()
  expect(api.city.asked).toHaveLength(1)
})

test('the card: when you can come, how far, two prices, the price group, the brand and the offer; closed is never green', async ({ page, context, api }) => {
  const day = '2026-12-23'
  const load = (level: string, date: string, time: string) => ({ date: day, level, nextFree: `${date}T${time}:00+05:30`, nextFreeTime: time })
  const offer = { percentOff: 20, startsOn: day, endsOn: day, id: 'o1', from: '14:00', until: '19:00', percentShown: 20, lower: true, moreServices: 0, service: { name: 'Haircut', price: { offerPricePaise: 12000, priceIsFrom: false } } }
  api.salons = town(12, (i) => [
    { priceGroup: 'MID', category: 'UNISEX_SALON', load: load('MANY', day, '17:00'), brand: { name: 'Mint & Rose', branches: 12 } },
    { load: load('FILLING', day, '17:45'), offer, offerFreeToday: true },
    { load: load('FULL', '2026-12-24', '10:00'), offer, offerFreeToday: false },
    { openNow: false, today: { weekday: 3, open: '18:00', close: '22:00' }, load: load('MANY', day, '18:00') },
    { openNow: false, closedToday: true, today: null, rating: { count: 0, average: null, tags: [] } },
  ][i] ?? {})
  await signedIn(context, api)
  await page.goto('/')
  const first = cards(page).nth(0)
  await expect(first).toContainText('Next free: 5:00 PM')
  await expect(first).toContainText('0.1 km · Yapral · Unisex')
  await expect(first).toContainText('Haircut ₹200')
  await expect(first).toContainText('Beard trim ₹100')
  await expect(first).toContainText('₹₹ Mid-range')
  await expect(first).toContainText('Mint & Rose · 12 branches')
  await expect(first.locator('[data-dot=good]')).toHaveCount(1)
  // No photo: the band with the first letters, no broken picture
  await expect(first.locator('[data-no-photo]')).toHaveText('S0')
  await expect(cards(page).nth(1)).toContainText('Filling fast · Next free: 5:45 PM')
  await expect(cards(page).nth(1)).toContainText('Haircut ₹120 today, 2:00 PM to 7:00 PM')
  // Beside the offer its usual price isn't said (two prices need the 30-day lowest beside them)
  await expect(cards(page).nth(1)).not.toContainText('₹200')
  await expect(cards(page).nth(2)).toContainText('Full today · Next free: Tomorrow 10:00 AM')
  await expect(cards(page).nth(2)).not.toContainText('₹120')
  await expect(cards(page).nth(3)).toContainText('Closed · Opens 6:00 PM')
  await expect(cards(page).nth(3).locator('[data-dot]')).toHaveCount(0)
  await expect(cards(page).nth(4)).toContainText('Closed today')
  await expect(cards(page).nth(4)).toContainText('New')
})

test('pictures: the small copy, lazily; if it is gone the whole one, then the letters', async ({ page, context, api }) => {
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  api.salons = town(12, (i) => [{ photoSmallUrl: png, photoUrl: 'data:image/png;base64,AAAA' }, { photoSmallUrl: 'data:image/png;base64,AAAA', photoUrl: png }, { photoUrl: 'data:image/png;base64,AAAA' }][i] ?? {})
  await signedIn(context, api)
  await page.goto('/')
  await expect(cards(page).nth(0).locator('img')).toHaveAttribute('src', png)
  await expect(cards(page).nth(0).locator('img')).toHaveAttribute('loading', 'lazy')
  await expect(cards(page).nth(1).locator('img')).toHaveAttribute('src', png)
  await expect(cards(page).nth(2).locator('[data-no-photo]')).toBeVisible()
})

test('a price tab: the cards All has already brought at once, then its own list; the arrows move; All stays read', async ({ page, context, api }) => {
  api.salons = town(75)
  await signedIn(context, api)
  await page.goto('/')
  await expect(cards(page)).toHaveCount(30)
  // Slow from here on: what shows at once is what the phone has
  let letGo = () => {}
  await context.route('**/api/v1/salons/list?*group=MID*', async (route) => {
    await new Promise<void>((go) => (letGo = go))
    await route.fallback()
  })
  await tab(page, '₹₹ Mid-range').click()
  await expect(tab(page, '₹₹ Mid-range')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByText('Shows usual prices, not quality.')).toBeVisible()
  const early = api.salons.slice(0, 30).filter((s) => s.priceGroup === 'MID').length
  await expect(cards(page)).toHaveCount(early)
  await expect.poll(() => { letGo(); return cards(page).count() }).toBe(api.salons.filter((s) => s.priceGroup === 'MID').length)
  expect(lastAsked(api).get('group')).toBe('MID')
  await expect(page.getByText("That's every salon you can book right now in Hyderabad.")).toHaveCount(0)
  await tab(page, '₹₹ Mid-range').press('ArrowRight')
  await expect(tab(page, '₹₹₹ Higher-priced')).toBeFocused()
  await expect(tab(page, '₹₹₹ Higher-priced')).toHaveAttribute('aria-selected', 'true')
  const before = api.city.asked.length
  await tab(page, 'All').click()
  await expect(cards(page)).toHaveCount(30)
  expect(api.city.asked).toHaveLength(before)
})

test('back from a salon: the same tab, the same card in the same place, by the arrow and by the phone’s Back; nothing is read again', async ({ page, context, api }) => {
  api.salons = town(75, (i) => (i === 37 ? { id: 's1' } : {}))
  await signedIn(context, api)
  await page.goto('/')
  const far = page.locator('a[data-salon="s1"]')
  await expect(cards(page)).toHaveCount(30)
  await cards(page).nth(25).scrollIntoViewIfNeeded()
  await expect(cards(page)).toHaveCount(60)
  for (const back of ['arrow', 'phone']) {
    await far.evaluate((el, at) => window.scrollBy(0, el.getBoundingClientRect().top - at), back === 'arrow' ? 180 : 330)
    const top = (await far.boundingBox())!.y
    const asked = api.city.asked.length
    await far.click()
    await expect(page.locator('#services-title')).toBeVisible()
    if (back === 'arrow') await page.getByRole('button', { name: 'Back' }).click()
    else await page.goBack()
    await expect(far).toBeVisible()
    await expect.poll(async () => Math.abs((await far.boundingBox())!.y - top)).toBeLessThan(3)
    expect(api.city.asked).toHaveLength(asked)
  }
})

test('few salons: how many there are, no tabs; one is "1 salon"; none in the city: the nearest ones; city not known', async ({ page, context, api }) => {
  api.salons = town(3)
  api.city.name = 'Karimnagar'
  await signedIn(context, api)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'All 3 salons you can book right now in Karimnagar' })).toBeVisible()
  await expect(page.getByRole('tablist')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Ask us to add a salon' })).toHaveCount(1)
  api.salons = town(1)
  await page.reload()
  await expect(page.getByRole('heading', { name: '1 salon you can book right now in Karimnagar' })).toBeVisible()
  api.salons = town(12, () => ({ elsewhere: true, distanceKm: 128.4, distanceMetres: 128_400 }))
  await page.reload()
  await expect(page.getByRole('heading', { name: "There's no salon in Karimnagar you can book right now. The nearest one you can book is about 128 km away." })).toBeVisible()
  // The way to be told stands right under the sentence, before the cards
  const ask = await page.getByRole('link', { name: 'Tell me when one opens near me' }).boundingBox()
  expect(ask!.y).toBeLessThan((await cards(page).first().boundingBox())!.y)
  await expect(cards(page).first()).toContainText('128.4 km')
  api.city.name = null
  await page.reload()
  await expect(page.getByRole('heading', { name: 'The nearest salon you can book right now is about 128 km away.' })).toBeVisible()
  // Near all the same (just over the border, or no city known): as before
  api.salons = town(12, () => ({ elsewhere: true, distanceKm: 3.1, distanceMetres: 3_100 }))
  await page.reload()
  await expect(page.getByRole('heading', { name: 'The nearest salons you can book right now:' })).toBeVisible()
  api.city.name = 'Karimnagar'
  await page.reload()
  await expect(page.getByRole('heading', { name: "There's no salon in Karimnagar you can book right now. The nearest ones you can book:" })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Ask us to add a salon' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Tell me when one opens near me' })).toHaveCount(0)
})

test('few salons and some just outside the city: the sentence counts both, and agrees with the cards', async ({ page, context, api }) => {
  const near = (n: number, out: number) => town(n + out, (i) => (i >= n ? { elsewhere: true, distanceMetres: 1500 + i, distanceKm: 1.5 } : {}))
  api.salons = near(3, 1)
  await signedIn(context, api)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'All 3 salons you can book right now in Hyderabad, and 1 just outside it.' })).toBeVisible()
  await expect(cards(page)).toHaveCount(4)
  api.salons = near(1, 2)
  await page.reload()
  await expect(page.getByRole('heading', { name: '1 salon you can book right now in Hyderabad, and 2 just outside it.' })).toBeVisible()
  // More of them than the first page holds
  api.salons = near(3, 40)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'All 3 salons you can book right now in Hyderabad, and more just outside it.' })).toBeVisible()
  await toTheEnd(page, 43)
  await expect(page.getByRole('heading', { name: 'All 3 salons you can book right now in Hyderabad, and 40 just outside it.' })).toBeAttached()
})

test('a tab tapped on a name’s results is asked for, page by page: 2 of 400 come at once, and none is said with how many are in All', async ({ page, context, api }) => {
  api.salons = town(400, (i) => ({ name: `Raju ${i}`, priceGroup: i === 20 || i === 390 ? 'HIGHER' : 'POCKET' }))
  api.salons.push(...town(1, () => ({ id: 'other', name: 'Nawab', distanceMetres: 90_000, priceGroup: 'MID' })))
  await signedIn(context, api)
  await page.goto('/')
  await box(page).fill('raju')
  await expect.poll(() => lastAsked(api).get('q')).toBe('raju')
  await expect(cards(page).first()).toContainText('Raju 0')
  const before = api.city.asked.length
  await tab(page, '₹₹₹ Higher-priced').click()
  await expect(cards(page)).toHaveCount(2)
  await expect(cards(page).nth(1)).toContainText('Raju 390')
  // One request, not one after another through everything found
  expect(api.city.asked.length - before).toBe(1)
  expect(lastAsked(api).get('stayInGroup')).toBe('true')
  expect(lastAsked(api).get('group')).toBe('HIGHER')
  await tab(page, '₹₹ Mid-range').click()
  await expect(page.getByText('No salons here with: ‘raju’.')).toBeVisible()
  await page.getByRole('button', { name: 'See 100+ in All' }).click()
  await expect(cards(page)).toHaveCount(30)
  // Another search opens where its salons are again
  await box(page).fill('nawab')
  await expect(cards(page)).toHaveCount(1)
  expect(lastAsked(api).get('stayInGroup')).toBeNull()
})

test('a name from a price tab: the tab moves and says where; clearing goes back; the filters are off and say so', async ({ page, context, api }) => {
  api.salons = town(40, (i) => (i === 35 ? { name: 'Nawab Lounge', priceGroup: 'HIGHER' } : i === 36 ? { name: 'Raju Hair', priceGroup: 'HIGHER' } : i === 37 ? { name: 'Raju Cuts', priceGroup: 'POCKET' } : {}))
  await signedIn(context, api)
  await page.goto('/')
  await tab(page, '₹₹ Mid-range').click()
  await box(page).fill('nawab')
  await expect(page.getByText('Found in ₹₹₹ Higher-priced')).toBeVisible()
  await expect(tab(page, '₹₹₹ Higher-priced')).toHaveAttribute('aria-selected', 'true')
  await expect(cards(page)).toHaveCount(1)
  // In several groups: All
  await box(page).fill('raju')
  await expect(page.getByText('Showing all price groups')).toBeVisible()
  await expect(tab(page, 'All')).toHaveAttribute('aria-selected', 'true')
  await expect(cards(page)).toHaveCount(2)
  // A tab tapped on these results shows only its own, and the line about the move goes
  await tab(page, '₹ Pocket-friendly').click()
  await expect(cards(page)).toHaveCount(1)
  await expect(cards(page)).toContainText('Raju Cuts')
  await expect(page.getByText('Showing all price groups')).toHaveCount(0)
  await tab(page, '₹₹ Mid-range').click()
  await expect(page.getByText('No salons here with: ‘raju’.')).toBeVisible()
  await page.getByRole('button', { name: 'See 2 in All' }).click()
  await expect(cards(page)).toHaveCount(2)
  // Clearing: the tab they were on
  await page.getByRole('button', { name: 'Clear search' }).click()
  await expect(tab(page, '₹₹ Mid-range')).toHaveAttribute('aria-selected', 'true')
  // With a filter on, a name leaves it out
  await page.getByRole('button', { name: 'Filter' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Spa & Wellness' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /^Show/ }).click()
  await box(page).fill('nawab')
  await expect(page.getByText('Filters are off while you search by name.')).toBeVisible()
  await expect(cards(page)).toHaveCount(1)
})

test('a service, by its chip: stays in the tab, its price first here and it first on the salon’s page, not ticked', async ({ page, context, api }) => {
  api.salons = town(12, (i) => (i === 1 ? { id: 's1' } : {}))
  await signedIn(context, api)
  await page.goto('/')
  await tab(page, '₹₹ Mid-range').click()
  await page.getByRole('button', { name: 'Beard' }).click()
  await expect.poll(() => lastAsked(api).get('qKind')).toBe('SERVICE')
  expect(lastAsked(api).get('group')).toBe('MID')
  await expect(tab(page, '₹₹ Mid-range')).toHaveAttribute('aria-selected', 'true')
  await expect(cards(page).first()).toContainText(/Beard trim ₹100.*Haircut ₹200/)
  await cards(page).first().click()
  await expect(page.locator('main ul label').first()).toContainText('Beard trim')
  await expect(page.locator('main ul input').first()).not.toBeChecked()
  // Back: the words are still there; the same chip again shows all
  await page.goBack()
  await expect(box(page)).toHaveValue('Beard')
  await page.getByRole('button', { name: 'Beard', exact: true }).click()
  await expect(box(page)).toHaveValue('')
})

test('nothing found: a name, a service, words for the chat', async ({ page, context, api }) => {
  api.salons = town(12)
  await signedIn(context, api)
  await page.goto('/')
  await box(page).fill('zzyzx')
  await expect(page.getByText('No salon named ‘zzyzx’ in Hyderabad that you can book right now')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Ask us to add this salon' })).toHaveAttribute('href', /zzyzx/)
  await box(page).fill('pedicure')
  await expect(page.getByText('No salon you can book right now in Hyderabad offers ‘pedicure’.')).toBeVisible()
  await page.locator('#salon-list').getByRole('button', { name: 'Clear search' }).click()
  await expect(cards(page)).toHaveCount(12)
})

test('the filter: kinds and women staff, the number on its button, kept after a salon, taken off one by one; none here and none in the city', async ({ page, context, api }) => {
  api.salons = town(12, (i) => (i === 1 ? { id: 's1', category: 'SPA_WELLNESS', womenStaff: true, priceGroup: 'MID' } : {}))
  await signedIn(context, api)
  await page.goto('/')
  await expect(cards(page)).toHaveCount(12)
  await page.getByRole('button', { name: 'Filter' }).click()
  const sheet = page.getByRole('dialog')
  // The first focus is on the title: no choice looks chosen
  await expect(sheet.getByRole('heading', { name: 'Show me' })).toBeFocused()
  await sheet.getByRole('button', { name: 'Women staff' }).click()
  await expect(sheet.getByText('A woman can serve you. The salon told us this.')).toBeVisible()
  await expect(sheet.getByRole('button', { name: 'Show 1 salon' })).toBeVisible()
  await sheet.getByRole('button', { name: 'Show 1 salon' }).click()
  await expect(cards(page)).toHaveCount(1)
  expect(lastAsked(api).get('womenStaff')).toBe('true')
  await cards(page).first().click()
  await page.goBack()
  await expect(cards(page)).toHaveCount(1)
  // None in this tab, some in All
  await tab(page, '₹ Pocket-friendly').click()
  await expect(page.getByText('No salons here with: Women staff.')).toBeVisible()
  await page.getByRole('button', { name: 'See 1 in All' }).click()
  await expect(cards(page)).toHaveCount(1)
  await page.getByRole('button', { name: 'Remove Women staff' }).click()
  await expect(cards(page)).toHaveCount(12)
  api.salons = town(12)
  await page.reload()
  await page.getByRole('button', { name: 'Filter' }).click()
  await sheet.getByRole('button', { name: 'Women staff' }).click()
  // None with these: said in words with "Clear all" under it, no button to an empty list
  await expect(sheet.getByText('No salons with these choices').last()).toBeVisible()
  await expect(sheet.getByRole('button', { name: /^Show/ })).toHaveCount(0)
  await sheet.getByRole('button', { name: 'Clear all' }).click()
  await expect(sheet.getByRole('button', { name: 'Show 12 salons' })).toBeVisible()
  await expect(sheet.getByRole('button', { name: 'Show 12 salons' })).toBeFocused()
  // A filter kept from before, and the last such salon gone since
  api.salons[0].womenStaff = true
  await page.reload()
  await page.getByRole('button', { name: 'Filter' }).click()
  await sheet.getByRole('button', { name: 'Women staff' }).click()
  await sheet.getByRole('button', { name: 'Show 1 salon' }).click()
  await expect(cards(page)).toHaveCount(1)
  api.salons = town(12)
  await page.reload()
  await expect(page.getByText('No salon you can book right now in Hyderabad has told us this.')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(cards(page)).toHaveCount(12)
})

test('over 100 salons, and a count that fails: the button still leads on', async ({ page, context, api }) => {
  api.salons = town(130)
  await signedIn(context, api)
  await page.goto('/')
  await page.getByRole('button', { name: 'Filter' }).click()
  await expect(page.getByRole('button', { name: 'Show 100+ salons' })).toBeVisible()
  await page.keyboard.press('Escape')
  await context.route('**/salons/list/count?*', (r) => r.abort())
  await page.getByRole('button', { name: 'Filter' }).click()
  await page.getByRole('dialog').getByRole('button', { name: "Men's Salon" }).click()
  await expect(page.getByRole('button', { name: 'Show salons' })).toBeVisible()
})

test('the next page fails: the cards stay, Try again asks for the same page', async ({ page, context, api }) => {
  api.salons = town(45)
  await signedIn(context, api)
  await page.goto('/')
  await expect(cards(page)).toHaveCount(30)
  api.city.failNextPages = 3
  await cards(page).last().scrollIntoViewIfNeeded()
  await expect(page.getByRole('alert')).toContainText("Couldn't load more.", { timeout: 15_000 })
  await expect(cards(page)).toHaveCount(30)
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(cards(page)).toHaveCount(45)
})

test('offline: the cards stay, with the time they were read; back online the next ones come', async ({ page, context, api }) => {
  api.salons = town(45)
  await signedIn(context, api)
  await page.goto('/')
  await expect(cards(page)).toHaveCount(30)
  await context.setOffline(true)
  await expect(page.getByText(/^You're offline\. This is from 11:\d\d\sAM and may be out of date\.$/)).toBeVisible()
  await cards(page).last().scrollIntoViewIfNeeded()
  await expect(page.getByRole('alert')).toContainText("Couldn't load more.")
  // A tab that was never read: what All had brought
  await tab(page, '₹₹ Mid-range').click()
  await expect(cards(page).first()).toBeVisible()
  await tab(page, 'All').click()
  await context.setOffline(false)
  await expect(page.getByText(/You're offline/)).toHaveCount(0)
  await cards(page).last().scrollIntoViewIfNeeded()
  await expect(cards(page)).toHaveCount(45)
})

test('a minute away reads nothing again; over 5 minutes offers Refresh, one page, from the top', async ({ page, context, api }) => {
  api.salons = town(75)
  await signedIn(context, api)
  await page.clock.install({ time: new Date('2026-12-26T16:41:00+05:30') })
  await page.goto('/')
  await expect(cards(page)).toHaveCount(30)
  await cards(page).nth(25).scrollIntoViewIfNeeded()
  await expect(cards(page)).toHaveCount(60)
  const back = () => page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')) })
  await page.clock.fastForward(61_000)
  await back()
  await expect(page.getByText(/This list is from/)).toHaveCount(0)
  expect(api.city.asked).toHaveLength(2)
  await page.clock.fastForward(5 * 60_000)
  await back()
  const note = page.getByText('This list is from 4:41 PM.')
  await expect(note).toBeAttached()
  expect(api.city.asked).toHaveLength(2)
  await expect(cards(page)).toHaveCount(60)
  await page.getByRole('button', { name: 'Refresh' }).click()
  await expect(note).toHaveCount(0)
  await expect(cards(page)).toHaveCount(30)
  expect(api.city.asked).toHaveLength(3)
  expect(lastAsked(api).has('cursor')).toBe(false)
})

test('limits: too many searches waits and searches again by itself; the day’s limit says so; a busy server is tried again', async ({ page, context, api }) => {
  api.salons = town(12)
  api.city.busyPages = 1
  await signedIn(context, api)
  await page.goto('/')
  await expect(cards(page)).toHaveCount(12, { timeout: 15_000 })
  api.city.limitSearches = { times: 1, retryAfter: 2 }
  await box(page).fill('salon 3')
  await expect(page.getByText('Too many searches. Wait a moment, we will search again for you.')).toBeVisible()
  await expect(cards(page)).toHaveCount(1, { timeout: 10_000 })
  api.city.pagesPerDay = 0
  await page.reload()
  await expect(page.getByText("You've looked at a lot of salons today. Try again tomorrow, or search for one by name.")).toBeVisible()
  api.city.pagesPerDay = 100
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(cards(page).first()).toBeVisible()
})

test('a limit that stays: the list is asked for once more after the wait, then the person decides', async ({ page, context, api }) => {
  api.salons = town(12)
  await signedIn(context, api)
  await page.goto('/')
  await expect(cards(page)).toHaveCount(12)
  api.city.limitSearches = { times: 1000, retryAfter: 1 }
  const before = api.city.asked.length
  await box(page).fill('salon 3')
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible({ timeout: 10_000 })
  await page.waitForTimeout(2500)
  expect(api.city.asked.length - before).toBe(2)
})

test('where they are is asked about to 100 m only: the list, its next pages, the count, Saved salons and "Ask us to add a salon"', async ({ page, context, api }) => {
  api.salons = town(40)
  await signedIn(context, api)
  await context.setGeolocation({ latitude: 28.627456, longitude: 77.372449, accuracy: 10 })
  await context.addInitScript(() => localStorage.setItem('ad.location', JSON.stringify({ lat: 28.627456, lng: 77.372449, accuracy: 10, at: Date.now() })))
  await page.goto('/')
  await expect(cards(page)).toHaveCount(30)
  await cards(page).last().scrollIntoViewIfNeeded()
  await expect(cards(page)).toHaveCount(40)
  await page.getByRole('button', { name: 'Filter' }).click()
  await page.getByRole('button', { name: 'Women staff' }).click()
  await expect.poll(() => api.city.counted.length).toBeGreaterThan(0)
  for (const q of [...api.city.asked, ...api.city.counted].map((x) => new URLSearchParams(x))) expect([q.get('lat'), q.get('lng')]).toEqual(['28.627', '77.372'])
  await page.keyboard.press('Escape')
  await expect(page.getByRole('link', { name: 'Ask us to add a salon' })).toHaveAttribute('href', /28\.627%2C(\+|%20)77\.372(?!\d)/)
  await page.goto('/')
  await expect(cards(page).first()).toBeVisible()
  await page.goto('/saved')
  await expect.poll(() => api.calls.filter((c) => c.path.includes('/me/saved-salons?lat=')).map((c) => c.path)).toEqual(['/api/v1/me/saved-salons?lat=28.627&lng=77.372'])
})

test('the 201st salon opened today: said in the server’s words; one opened before still opens, and so do bookings and Saved', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], new Date(Date.now() + 26 * 3600_000).toISOString()))
  api.salonsPerDay = 0
  await page.goto('/salons/s1')
  await expect(page.getByText("You've looked at a lot of salons today. Try again tomorrow.")).toBeVisible()
  await expect(page.getByText('wait a minute', { exact: false })).toHaveCount(0)
  await page.goto('/bookings/b1')
  await expect(page.getByRole('link', { name: 'Get directions' })).toBeVisible()
  await page.goto('/bookings/b1/way')
  await expect(page.getByText('Shop', { exact: false }).first()).toBeVisible()
  api.salonsPerDay = 1
  await page.goto('/salons/s1')
  await expect(page.getByRole('heading', { level: 1, name: 'Shine Unisex Salon' })).toBeVisible()
})

test('nothing read: offline says so, and the salons come with the internet; a point outside India', async ({ page, context, api }) => {
  api.salons = town(12)
  await signedIn(context, api)
  await context.route('**/salons/list?*', (r) => r.abort())
  await page.goto('/')
  await expect(page.getByText("You're offline or the server can't be reached. Try again.")).toBeVisible({ timeout: 15_000 })
  await context.unroute('**/salons/list?*')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(cards(page)).toHaveCount(12)
  await context.addInitScript(() => localStorage.setItem('ad.location', JSON.stringify({ lat: 51.5, lng: -0.1, accuracy: 30, at: Date.now() })))
  await page.reload()
  await expect(page.getByText('Clozest works only in India')).toBeVisible()
})

test('Change place: "Find my location again" is first; the line keeps "Change" whole beside a long place', async ({ page, context, api }) => {
  api.salons = town(12)
  await signedIn(context, api)
  await page.goto('/')
  const line = page.getByRole('link', { name: /Change where to find salons/ })
  await expect(line).toBeVisible()
  expect((await line.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await line.click()
  await expect(page.getByRole('heading', { name: 'Find salons near' })).toBeVisible()
  await expect(page.locator('main button').first()).toHaveText('Find my location again')
  await context.setGeolocation({ latitude: 17.5, longitude: 78.5, accuracy: 20 })
  await page.locator('main button').first().click()
  await expect(cards(page)).toHaveCount(12)
  expect(lastAsked(api).get('lat')).toBe('17.5')
})

test('walking about keeps the list; past 200 m it starts again from there', async ({ page, context, api }) => {
  api.salons = town(12)
  await signedIn(context, api)
  await page.goto('/')
  await expect(cards(page)).toHaveCount(12)
  // The phone answers with where it is now (a fix up to a minute old would do in real life)
  const find = async (latitude: number) => {
    await page.evaluate((lat) => {
      navigator.geolocation.getCurrentPosition = (found) => found({ coords: { latitude: lat, longitude: 77.372, accuracy: 20 } } as GeolocationPosition)
    }, latitude)
    await page.getByRole('link', { name: /Change where to find salons/ }).click()
    await page.locator('main button').first().click()
    await expect(cards(page)).toHaveCount(12)
  }
  await find(28.628)   // 111 m
  expect(api.city.asked).toHaveLength(1)
  // Saved salons too: read from the same point as the list, although this one would round to another
  await page.evaluate(() => { history.pushState(null, '', '/saved'); dispatchEvent(new PopStateEvent('popstate', { state: null })) })
  await expect.poll(() => api.calls.filter((c) => c.path.includes('/me/saved-salons?lat=')).at(-1)?.path).toContain('lat=28.627&')
  await page.goBack()
  await expect(cards(page)).toHaveCount(12)
  await find(28.63)   // 333 m
  await expect.poll(() => api.city.asked.length).toBe(2)
})

for (const lang of ['te', 'hi', 'ta']) {
  test(`long names, big prices, large text in ${lang} at 360: nothing runs off, tabs slide, touch areas stay`, async ({ page, context, api }) => {
    api.salons = town(12, (i) => (i === 0 ? {
      name: 'శ్రీ వెంకటేశ్వర యూనిసెక్స్ హెయిర్ అండ్ బ్యూటీ సెలూన్, యాప్రాల్ మెయిన్ రోడ్ బ్రాంచ్', area: 'Yapral', brand: { name: 'Sri Venkateswara Hair and Beauty', branches: 28 }, distanceKm: 1240.5,
      topServices: [{ name: "Women's haircut", pricePaise: 124900, priceIsFrom: false }, { name: 'Bridal make-up', pricePaise: 2500000, priceIsFrom: true }], rating: { count: 12400, average: 4.6, tags: [] },
    } : {}))
    await signedIn(context, api)
    api.user!.language = lang
    await context.addInitScript((l) => { localStorage.setItem('language', l); localStorage.setItem(`language:u1`, l) }, lang)
    await page.goto('/')
    await expect(cards(page)).toHaveCount(12)
    await page.addStyleTag({ content: 'html{font-size:130%}' })
    await nothingRunsOff(page)
    for (const t of await page.getByRole('tab').all()) expect((await t.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await page.getByRole('tab').last().click()
    await expect(page.getByRole('tab').last()).toBeInViewport()
    await page.locator('[data-filter-button]').click()
    await nothingRunsOff(page)
    await page.keyboard.press('Escape')
  })
}

test('one letter waits for a second; Hindi words are searched as the English ones salons use', async ({ page, context, api }) => {
  api.salons = town(12)
  await signedIn(context, api)
  await page.goto('/')
  await expect(cards(page)).toHaveCount(12)
  await box(page).fill('b')
  await expect(page.getByText('Type at least 2 letters to search')).toBeVisible()
  await box(page).fill('बियर्ड')
  await expect.poll(() => lastAsked(api).get('q')).toBe('beard')
  expect(api.city.asked.filter((a) => new URLSearchParams(a).get('q') === 'b')).toEqual([])
})
