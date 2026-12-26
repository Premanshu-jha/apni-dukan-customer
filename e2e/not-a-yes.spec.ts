import type { Page } from '@playwright/test'
import { addDays, istInstant, todayIst, type MockApi, type MockBarber } from './mockApi'
import { expect, signedIn, test } from './helpers'

/** Kabir's walk of 27 December 2026: a new time is no yes to a new person; and Home starts afresh after booking. */

const RAVI: MockBarber = { id: 'r1', name: 'Ravi', photoUrl: null }
const LAKSHMI: MockBarber = { id: 'r2', name: 'Lakshmi', photoUrl: null, woman: true }
const FATIMA: MockBarber = { id: 'r3', name: 'Fatima', photoUrl: null, woman: true }
const her = { id: 'r2', name: 'Lakshmi', photoUrl: null }
const tomorrow = () => addDays(todayIst(), 1)
const earlier = () => istInstant(tomorrow(), '11:30')
const sent = (api: MockApi) => api.calls.filter((c) => c.path.endsWith('/reschedule')).map((c) => c.body)
const who = (page: Page) => page.getByRole('group', { name: 'Who would you like?' })

/** She chose Lakshmi for 5:15 PM; the salon gave it to Ravi, and she hasn't answered. */
function givenToRavi(api: MockApi, woman = true) {
  api.barbers = [{ ...RAVI }, { ...LAKSHMI, woman }, { ...FATIMA }]
  api.bookings.push({ ...api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '17:15')), barber: her, requestedBarber: her, choseWoman: woman })
  api.reassign('b1', 'r1')
}

for (const woman of [true, false])
  test(`the earlier time is Lakshmi's (${woman ? 'chosen as a woman' : 'any person asked for'}): the button names her and books her, and the question is over`, async ({ page, context, api }) => {
    await signedIn(context, api)
    givenToRavi(api, woman)
    await page.goto(`/bookings/b1?earlier=${earlier()}&with=r2`)
    await expect(page.getByText(/^An earlier time with Lakshmi: .*11:30\sAM$/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Move to 11:30 AM', exact: true })).toHaveCount(0)
    await page.getByRole('button', { name: 'Move to 11:30 AM with Lakshmi' }).click()
    await expect(page.getByText(/^Moved to .*11:30\sAM/)).toBeVisible()
    expect(sent(api)).toEqual([{ startAt: earlier(), staffId: 'r2', byName: true }])
    expect(api.booking('b1')).toMatchObject({ barber: { id: 'r2' }, requestedBarber: { id: 'r2' }, barberChanged: false })
    await expect(page.getByRole('button', { name: 'Keep it with Ravi' })).toHaveCount(0)
  })

for (const [why, link, change] of [
  ['the message is from before and names nobody', '', () => {}],
  ['she can’t be booked any more', '&with=r2', (api: MockApi) => { api.barbers[1].off = true }],
  ['her time is taken again', '&with=r2', (api: MockApi) => { api.barbers[1].busyAt = ['11:30'] }],
] as const)
  test(`${why}: no Move button; first she chooses who serves her`, async ({ page, context, api }) => {
    await signedIn(context, api)
    givenToRavi(api)
    change(api)
    await page.goto(`/bookings/b1?earlier=${earlier()}${link}`)
    await expect(page.getByText('An earlier time opened. First choose below who serves you.')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Move to 11:30/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Keep it with Ravi' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Another time with Lakshmi' })).toBeVisible()
    expect(sent(api)).toEqual([])
  })

test('the earlier time is another woman’s: she is named on the button, never the new man', async ({ page, context, api }) => {
  await signedIn(context, api)
  givenToRavi(api)
  await page.goto(`/bookings/b1?earlier=${earlier()}&with=r3`)
  await page.getByRole('button', { name: 'Move to 11:30 AM with Fatima' }).click()
  await expect(page.getByText(/^Moved to /)).toBeVisible()
  expect(sent(api)).toEqual([{ startAt: earlier(), staffId: 'r3', byName: true }])
})

test('Move: only a person she taps herself is named to the server as her choice', async ({ page, context, api }) => {
  await signedIn(context, api)
  givenToRavi(api)
  await page.goto('/bookings/b1/move')
  await expect(who(page).getByRole('button', { name: /Lakshmi/ })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: /^11:30 AM/ }).click()
  await page.getByRole('button', { name: 'Move to 11:30 AM' }).click()
  await expect(page.getByText(/^Moved to /)).toBeVisible()
  api.reassign('b1', 'r1')
  await page.goto('/bookings/b1/move')
  await who(page).getByRole('button', { name: /Ravi/ }).click()
  await page.getByRole('button', { name: /^6:30 PM/ }).click()
  await page.getByRole('button', { name: 'Move to 6:30 PM' }).click()
  await expect(page.getByText(/^Moved to /)).toBeVisible()
  expect(sent(api)).toEqual([expect.not.objectContaining({ byName: true }), expect.objectContaining({ staffId: 'r1', byName: true })])
  expect(api.booking('b1')).toMatchObject({ barber: { id: 'r1' }, barberChanged: false })
})

test('Move: that profile becomes another person while the times are open: nobody is chosen under the new name', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.barbers = [{ ...RAVI }, { ...LAKSHMI }, { ...FATIMA }]
  api.bookings.push({ ...api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '17:15')), barber: her, requestedBarber: her, choseWoman: true })
  // The booking is read just before the change, the list of people just after it
  await context.route(/\/api\/v1\/salons\/s1\/barbers/, async (route) => {
    if (api.barbers[1].name === 'Lakshmi') api.newPerson('r2', 'Raju', false)
    await route.fallback()
  })
  await page.goto('/bookings/b1/move')
  await expect(who(page).getByRole('button', { name: /Fatima/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(who(page).getByRole('button', { name: /Raju/ })).toHaveAttribute('aria-pressed', 'false')
})

test('Book again with a woman whose profile is another person now: said, and nobody is booked in her name', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.barbers = [{ ...RAVI }, { ...LAKSHMI }]
  Object.assign(api.completedVisit('b1'), { barber: her, requestedBarber: her, choseWoman: true })
  api.newPerson('r2', 'Raju', false)
  await page.goto('/')
  await page.getByRole('link', { name: /^Book now/ }).click()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await expect(page.getByText("The salon hasn't told us that Raju is a woman.")).toBeVisible()
  await expect(who(page).getByRole('button', { name: /Raju/ })).toHaveAttribute('aria-pressed', 'false')
})

test('Confirm: she chose Lakshmi, and that profile is another person by now: back to Pick a time, nothing booked', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.barbers = [{ ...RAVI }, { ...LAKSHMI }]
  await page.goto('/salons/s1')
  await page.getByRole('checkbox', { name: /Haircut/ }).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await who(page).getByRole('button', { name: /Lakshmi/ }).click()
  await page.getByRole('button', { name: /^6:30 PM/ }).click()
  api.newPerson('r2', 'Raju', false)
  await page.getByRole('button', { name: /Continue with/ }).click()
  await expect(page.getByText("The salon hasn't told us that Raju is a woman.")).toBeVisible()
  await expect(page).toHaveURL(/\/salons\/s1\/book$/)
  expect(api.bookings).toHaveLength(0)
})

for (const samePerson of [false, undefined] as const)
  test(`the salon hasn’t told us that the new person is a woman: said on the booking; the old face ${samePerson === false ? 'is gone' : 'stays when the salon didn’t say it is somebody else'}`, async ({ page, context, api }) => {
    await signedIn(context, api)
    const face = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>')}`
    api.barbers = [{ ...RAVI }, { ...LAKSHMI, photoUrl: face, bestAt: ['v1'] }]
    api.bookings.push({ ...api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '17:15')), barber: { ...her, photoUrl: face }, requestedBarber: her, choseWoman: true })
    api.newPerson('r2', 'Raju', samePerson)
    await page.goto('/bookings/b1')
    const card = page.getByRole('region', { name: /^Raju will serve you now/ })
    await expect(card.getByText("The salon hasn't told us that Raju is a woman.")).toBeVisible()
    await expect(card.locator('[data-face]')).toHaveCount(samePerson === false ? 0 : 1)
    await card.getByRole('button', { name: 'Keep it with Raju' }).click()
    await expect(page.getByText("The salon hasn't told us", { exact: false })).toHaveCount(0)
  })

test('given to another woman: nothing is said about it', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.barbers = [{ ...RAVI }, { ...LAKSHMI }, { ...FATIMA }]
  api.bookings.push({ ...api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '17:15')), barber: her, requestedBarber: her, choseWoman: true })
  api.reassign('b1', 'r3')
  await page.goto('/bookings/b1')
  await expect(page.getByRole('button', { name: 'Keep it with Fatima' })).toBeVisible()
  await expect(page.getByText("The salon hasn't told us", { exact: false })).toHaveCount(0)
})

test('Home after booking starts afresh, with the booking on top; coming back without booking keeps the search', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/')
  await page.getByRole('searchbox').first().fill('shine')
  await page.locator('[data-filter-button]').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Unisex' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /^Show/ }).click()
  await page.locator('#salon-list a[data-salon]').first().click()
  await page.getByRole('checkbox', { name: /Haircut/ }).check()
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByRole('searchbox').first()).toHaveValue('shine')
  await page.locator('#salon-list a[data-salon]').first().click()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('button', { name: /^6:30 PM/ }).click()
  await page.getByRole('button', { name: /Continue with/ }).click()
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page.getByText("You're booked!")).toBeVisible()
  await page.goto('/')
  await expect(page.getByRole('region', { name: 'Your booking' })).toBeVisible()
  await expect(page.getByRole('searchbox').first()).toHaveValue('')
  expect(await page.evaluate(() => Object.keys(sessionStorage).filter((k) => /^ad\.salon(Search|SearchChip|Filters|Tab)$/.test(k)))).toEqual([])
})
