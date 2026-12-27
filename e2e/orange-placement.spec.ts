import { addDays, istInstant, todayIst, type MockApi } from './mockApi'
import { expect, expectOrangePlacement, signedIn, test } from './helpers'

/** Where each orange goes (design-spec), on every screen scenario row R17a names, at 360 px. */
test.use({ viewport: { width: 360, height: 800 } })

const tomorrow = () => addDays(todayIst(), 1)
const offer = (api: MockApi) => {
  api.offers = [{ id: 'of1', percentOff: 25, allServices: false, serviceIds: ['v1'], startsOn: todayIst(), endsOn: tomorrow(), from: null, until: null }]
  api.salons[0].offer = { percentOff: 25, startsOn: todayIst(), endsOn: tomorrow() }
}

test('Home with salons: an offer pill, stars and Book now (book again) make one main-orange fill', async ({ page, context, api }) => {
  await signedIn(context, api)
  offer(api)
  api.completedVisit('b9')
  await page.goto('/')
  await expect(page.getByRole('link', { name: /Shine Unisex Salon/ })).toBeVisible()
  await expectOrangePlacement(page)
})

test('Home with no salons anywhere: Tell me when one opens is the one main button', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salons = []
  await page.goto('/')
  const tell = page.getByRole('link', { name: 'Tell me when one opens near me' })
  await expect(tell).toHaveCSS('background-color', 'rgb(245, 138, 7)')
  await expectOrangePlacement(page)
})

test('Home with no salons anywhere after a visit: still one main-orange fill on screen', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salons = []
  api.completedVisit('b9')
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Book now' })).toHaveCSS('background-color', 'rgb(245, 138, 7)')
  // Outlined whether or not both fit on the screen (they do with a phone's own font)
  await expect(page.getByRole('link', { name: 'Tell me when one opens near me' })).not.toHaveCSS('background-color', 'rgb(245, 138, 7)')
  await expectOrangePlacement(page)
})

test('outside India: Look near another place is the one main button', async ({ page, context, api }) => {
  await signedIn(context, api, { location: false })
  await context.setGeolocation({ latitude: 51.5, longitude: -0.12, accuracy: 20 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Allow location' }).click()
  await expect(page.getByText('Clozest works only in India')).toBeVisible()
  await expectOrangePlacement(page)
})

test('the salon page with an offer, with a service picked, and a booking: one main-orange fill on each', async ({ page, context, api }) => {
  await signedIn(context, api)
  offer(api)
  await page.goto('/salons/s1')
  await expect(page.getByRole('region', { name: 'Offers' })).toBeVisible()
  await expectOrangePlacement(page)
  await page.getByLabel(/Haircut/).check()
  await expect(page.getByRole('button', { name: 'Pick a time' })).toHaveCSS('background-color', 'rgb(245, 138, 7)')
  await expectOrangePlacement(page)

  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '10:00')))
  await page.goto('/bookings/b1')
  await expect(page.getByRole('button', { name: 'Move to another time' })).toBeVisible()
  await expectOrangePlacement(page)
})
