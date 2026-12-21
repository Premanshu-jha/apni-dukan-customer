import type { Page } from '@playwright/test'
import { expect, signedIn, test } from './helpers'
import type { MockApi } from './mockApi'

/** Round 2026-12: a salon found by its name anywhere in the city, and the filters (kind of salon, level) with their count. */

test.beforeEach(({ api }) => {
  api.cityName = 'Hyderabad'
})

const box = (page: Page) => page.getByRole('searchbox', { name: 'Search salons' })
const cards = (page: Page) => page.locator('a[data-index]')

/** A salon of the city 5 km or more away, found by its name only. */
const far = (api: MockApi, id: string, name: string, km: number, over: Record<string, unknown> = {}) =>
  api.farSalons.push({ ...api.salons[1], id, name, area: 'Kukatpally', distanceKm: km, distanceMetres: km * 1000, searchServices: [], ...over })

test('a name search lists the near salons first, then the rest of the city under its own heading, never "within 2 km" above them', async ({ page, context, api }) => {
  await signedIn(context, api)
  far(api, 'f1', 'Shine Kukatpally', 6.4)
  far(api, 'f2', 'Shine Madhapur', 9.1)
  await page.goto('/')
  await box(page).fill('shine')
  await expect(page.getByRole('heading', { name: 'Near you' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Elsewhere in Hyderabad' })).toBeVisible()
  await expect(page.getByText('3 salons named ‘shine’ in Hyderabad')).toBeVisible()
  await expect(page.getByText(/within 2 km/)).toHaveCount(0)
  await expect(cards(page)).toHaveCount(3)
  await expect(cards(page).nth(0)).toContainText('Shine Unisex Salon')
  await expect(cards(page).nth(1)).toContainText('Shine Kukatpally')
  await expect(cards(page).nth(2)).toContainText('Shine Madhapur')
  expect(api.cityAsked).toBeLessThanOrEqual(1)
})

test('only far ones: said so, and none at all: the name is not in the city', async ({ page, context, api }) => {
  await signedIn(context, api)
  far(api, 'f1', 'Zen Spa Kukatpally', 7.2)
  await page.goto('/')
  await box(page).fill('zen')
  await expect(page.getByText('None near you, but here it is:')).toBeVisible()
  await expect(cards(page)).toHaveCount(1)
  await box(page).fill('qwerty')
  await expect(page.getByText('No salon named ‘qwerty’ in Hyderabad')).toBeVisible()
  await expect(page.getByText('Check the spelling, or type only the first word.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Ask us to add this salon' }).or(page.getByRole('button', { name: 'Ask us to add this salon' }))).toBeVisible()
})

test('a service search stays near you, and says how to find one salon anywhere in the city', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salons[0].searchServices = [{ name: 'Haircut', icon: 'HAIRCUT' }]
  await page.goto('/')
  await box(page).fill('haircut')
  await expect(page.getByText('Service searches show salons near you. To find one salon anywhere in Hyderabad, type its name.')).toBeVisible()
})

test('the filter: kind and level, the count on its button, the chips, kept after opening a salon, emptied by one tap', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salons[0].category = 'UNISEX_SALON'
  api.salons[0].level = 'PREMIUM'
  api.salons[1].category = 'MENS_SALON'
  api.salons[1].level = 'NEIGHBOURHOOD'
  await page.goto('/')
  await expect(cards(page)).toHaveCount(2)
  await expect(cards(page).nth(0)).toContainText('Premium · Unisex')
  await expect(cards(page).nth(1)).toContainText('Neighbourhood · Men')
  await page.getByRole('button', { name: 'Filter', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: 'Show me' })
  await sheet.getByRole('button', { name: "Men's Salon" }).click()
  await expect(sheet.getByRole('button', { name: 'Show 1 salon' })).toBeVisible()
  await sheet.getByRole('button', { name: 'Show 1 salon' }).click()
  await expect(cards(page)).toHaveCount(1)
  await expect(cards(page).first()).toContainText('Royal Cuts')
  await expect(page.getByRole('button', { name: "Remove Men's Salon" })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Filter, 1 on' })).toBeVisible()
  expect(api.calls.some((c) => c.path.includes('/salons?') && c.path.includes('category=MENS_SALON'))).toBe(true)
  // Kept after opening a salon and coming back
  await cards(page).first().click()
  await page.goBack()
  await expect(page.getByRole('button', { name: "Remove Men's Salon" })).toBeVisible()
  await expect(cards(page)).toHaveCount(1)
  // A level none of them has: said, with how many others are near
  await page.getByRole('button', { name: 'Filter, 1 on' }).click()
  await page.getByRole('dialog', { name: 'Show me' }).getByRole('button', { name: 'Big Brand' }).click()
  await page.getByRole('dialog', { name: 'Show me' }).getByRole('button', { name: /Show|Show me/ }).first().click()
  await expect(page.getByText(/No .* within 2 km/)).toBeVisible()
  await page.getByRole('button', { name: 'Show all salons' }).click()
  await expect(cards(page)).toHaveCount(2)
  await expect(page.getByRole('button', { name: /^Remove / })).toHaveCount(0)
})

test('the filter works at 360 px with large text in Telugu and nothing runs off the screen', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.addInitScript(() => localStorage.setItem('language', 'te'))
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/')
  await page.locator('html').evaluate((el) => { el.style.fontSize = '130%' })
  await expect(cards(page)).toHaveCount(2)
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
  expect(await wide()).toBe(false)
  await page.getByRole('button', { name: 'ఫిల్టర్' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(await wide()).toBe(false)
  const box = await page.getByRole('dialog').boundingBox()
  expect(box!.x).toBeGreaterThanOrEqual(0)
  expect(box!.x + box!.width).toBeLessThanOrEqual(360)
})

test('the filter: the new number is announced, and the focus stays when Clear all or the last chip takes itself away (Ananya M1 and Low)', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salons[0].category = 'UNISEX_SALON'
  api.salons[1].category = 'MENS_SALON'
  await page.goto('/')
  await expect(cards(page)).toHaveCount(2)
  // The number can't be had yet: the button says what it does ("Show salons"), not the sheet's title ("Show me") again
  await page.route('**/salons/count**', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: 'SERVICE_BUSY', message: 'Busy' }) }))
  await page.getByRole('button', { name: 'Filter', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: 'Show me' })
  await expect(sheet.getByRole('button', { name: 'Show salons', exact: true })).toBeVisible()
  await expect(sheet.getByRole('button', { name: 'Show me' })).toHaveCount(0)
    await page.unroute('**/salons/count**')
  await sheet.getByRole('button', { name: "Men's Salon" }).click()
  await expect(sheet.getByRole('button', { name: 'Show 1 salon' })).toBeVisible()
  await expect(sheet.getByRole('status')).toHaveText('Show 1 salon')
  // Clear all goes away once nothing is on: the focus lands on the main button, not the page's top
  await sheet.getByRole('button', { name: 'Clear all' }).click()
  await expect(sheet.getByRole('button', { name: 'Clear all' })).toHaveCount(0)
  await expect(sheet.getByRole('button', { name: /^Show/ })).toBeFocused()
  // Two chips on the page: removing one moves the focus to the other; removing the last one, to the Filter button
  await sheet.getByRole('button', { name: "Men's Salon" }).click()
  await sheet.getByRole('button', { name: 'Premium' }).click()
  await sheet.getByRole('button', { name: /^Show/ }).click()
  await expect(page.getByRole('button', { name: /^Remove / })).toHaveCount(2)
  await page.getByRole('button', { name: "Remove Men's Salon" }).click()
  await expect(page.getByRole('button', { name: 'Remove Premium' })).toBeFocused()
  await page.getByRole('button', { name: 'Remove Premium' }).click()
  await expect(page.getByRole('button', { name: 'Filter', exact: true })).toBeFocused()
})
