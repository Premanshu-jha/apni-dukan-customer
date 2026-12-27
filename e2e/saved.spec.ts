import { API } from './mockApi'
import { expect, signedIn, test } from './helpers'

const calls = (api: { calls: { method: string; path: string }[] }, method: string, path: RegExp) =>
  api.calls.filter((c) => c.method === method && path.test(c.path))

test('the heart on a salon page: saved, Undo, and saved again from Home', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/')
  await page.getByRole('link', { name: /Shine Unisex Salon/ }).click()
  const heart = page.getByRole('button', { name: 'Save this salon' })
  await expect(heart).toHaveText('Save')
  await heart.click()
  await expect(page.getByText("Saved. It's on your Home now.")).toBeVisible()
  await expect(page.getByRole('button', { name: /^Saved\./ })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(heart).toHaveAttribute('aria-pressed', 'false')
  await expect(heart).toBeFocused()
  expect(api.saving.saved).toHaveLength(0)

  await heart.dblclick()
  await expect(page.getByText("Saved. It's on your Home now.")).toBeVisible()
  expect(calls(api, 'PUT', /saved-salons/)).toHaveLength(2) // the first save and this one: a double tap is one
  await page.getByRole('button', { name: 'Back' }).click()
  const row = page.getByRole('navigation', { name: 'Your saved salons' })
  await expect(row.getByRole('link', { name: 'Saved (1)' })).toBeVisible()
  await expect(row.getByRole('link', { name: 'Shine Unisex Salon' })).toBeVisible()
})

test("Save on a salon's page is one of the three buttons: nothing is saved by itself, and picking services doesn't move it", async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/salons/s1')
  const save = page.getByRole('button', { name: 'Save this salon' })
  await expect(save).toBeVisible()
  expect(calls(api, 'PUT', /saved-salons/)).toHaveLength(0)
  await page.getByLabel(/Haircut/).check()
  await expect(page.getByRole('button', { name: 'Pick a time' })).toBeEnabled()
  await expect(save).toBeVisible()
  await save.click()
  await expect(page.getByText("Saved. It's on your Home now.")).toBeVisible()
  await expect(page.getByRole('button', { name: /^Saved\./ })).toBeVisible()
})

test('a save that fails: the heart goes back, it says so, and Try again works', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/salons/s1')
  await page.getByLabel(/Haircut/).check()
  await context.route(`${API}/api/v1/me/saved-salons/**`, (route) => route.abort())
  await page.getByRole('button', { name: 'Save this salon' }).click()
  await expect(page.getByText("Couldn't save. Check your internet and try again.")).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save this salon' })).toHaveAttribute('aria-pressed', 'false')
  await context.unroute(`${API}/api/v1/me/saved-salons/**`)
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText("Saved. It's on your Home now.")).toBeVisible()
})

test('100 saved already: said in the words of the limit, with nothing to try again', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.saving.failNext = { status: 409, code: 'TOO_MANY_SAVED', details: { max: 100 } }
  await page.goto('/salons/s1')
  await page.getByRole('button', { name: 'Save this salon' }).click()
  await expect(page.getByText('You can save up to 100 salons. Take one off, then save this one.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0)
})

test('the saved list: every state, take off and Undo keep the row in its place', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.saving.add('s2', { savedAt: '2026-12-01T06:00:00Z', name: 'Style Corner Salon', state: 'NOT_ON_CLOZEST', salon: null })
  api.saving.add('s3', { savedAt: '2026-12-02T06:00:00Z', state: 'NOT_TAKING_BOOKINGS' })
  api.saving.add('s4', { savedAt: '2026-12-03T06:00:00Z', state: 'PAUSED', pausedUntil: new Date(Date.now() + 3600_000).toISOString() })
  api.saving.add('s1', { savedAt: '2026-12-04T06:00:00Z' })
  await page.goto('/')
  const row = page.getByRole('navigation', { name: 'Your saved salons' })
  await expect(row.getByRole('link', { name: 'Style Corner Salon' })).toHaveCount(0)
  await row.getByRole('link', { name: 'Saved (4)' }).click()
  const items = page.getByRole('main').getByRole('listitem')
  await expect(items).toHaveCount(4)
  await expect(items.nth(0)).toContainText('Next free')
  await expect(items.nth(0)).toContainText('3.2 km')
  await expect(items.nth(1)).toContainText("isn't taking bookings until")
  await expect(items.nth(1)).not.toContainText('Next free')
  await expect(items.nth(2)).toContainText('Not taking online bookings right now')
  await expect(items.nth(3)).toContainText('Not on Clozest now')
  await expect(page.getByText('A salon sees only how many people saved it, never who.')).toBeVisible()

  await page.getByRole('button', { name: 'Save Salon s4' }).click()
  await expect(items).toHaveCount(3)
  await expect(page.getByRole('button', { name: 'Undo' })).toBeFocused()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(items).toHaveCount(4)
  await expect(items.nth(1)).toContainText('Salon s4')
  await expect(page.getByRole('button', { name: 'Save Salon s4' })).toBeFocused()

  await page.getByRole('button', { name: 'Take off Style Corner Salon' }).click()
  await expect(page.getByText('Taken off: Style Corner Salon.')).toBeVisible()
  await expect(items).toHaveCount(3)
  expect(api.saving.saved.map((s) => s.id)).not.toContain('s2')
})

test('Undo before the answer of "take off" is there: the row stays, with the focus on its heart', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.saving.add('s4', { savedAt: '2026-12-03T06:00:00Z' })
  await context.route('**/me/saved-salons/s4', async (route) => {
    if (route.request().method() === 'DELETE') await new Promise((r) => setTimeout(r, 700))
    return route.fallback()
  })
  await page.goto('/saved')
  const heart = page.getByRole('button', { name: 'Save Salon s4' })
  await heart.click()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(heart).toBeFocused()
  await expect.poll(() => calls(api, 'PUT', /saved-salons\/s4/).length).toBe(1)
  await page.waitForTimeout(300)
  await expect(heart).toBeFocused()
  expect(api.saving.saved.map((s) => s.id)).toEqual(['s4'])
})

test('more than a page of saved salons, and nothing saved after the last one goes', async ({ page, context, api }) => {
  await signedIn(context, api)
  for (let i = 0; i < 31; i++) api.saving.add(`p${i}`, { savedAt: new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString() })
  await page.goto('/saved')
  const items = page.getByRole('main').getByRole('listitem')
  await expect(items).toHaveCount(30)
  await page.getByRole('button', { name: 'Show more salons' }).click()
  await expect(items).toHaveCount(31)
  await expect(page.getByRole('button', { name: 'Show more salons' })).toHaveCount(0)

  api.saving.saved = api.saving.saved.slice(0, 1)
  await page.reload()
  await page.getByRole('button', { name: 'Save Salon p0' }).click()
  await expect(page.getByRole('heading', { name: 'No saved salons yet' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible()
})

test('an old link to a saved salon that left: said plainly, and taken off', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salonGone = true
  api.saving.add('s1', { name: 'Style Corner Salon', state: 'NOT_ON_CLOZEST', salon: null })
  await page.goto('/salons/s1')
  await expect(page.getByRole('heading', { name: "This salon isn't on Clozest now" })).toBeVisible()
  await page.getByRole('button', { name: 'Take it off my saved salons' }).click()
  await expect(page).toHaveURL(/\/saved$/)
  expect(api.saving.saved).toHaveLength(0)
})

test('stop messages from one salon, see it under You, and start again', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.visitedS1 = true
  await page.goto('/salons/s1')
  const offerSwitch = page.getByRole('switch', { name: /Offer messages from this salon/ })
  await expect(offerSwitch).toBeVisible()
  await page.getByRole('button', { name: 'Stop messages from this salon' }).click()
  await expect(page.getByText('You stopped messages from this salon.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start again' })).toBeFocused()
  await expect(offerSwitch).toHaveCount(0)

  await page.goto('/profile')
  await expect(page.getByText('Only one salon bothering you?', { exact: false })).toBeVisible()
  await page.getByRole('link', { name: /Salons whose messages you stopped \(1\)/ }).click()
  await page.getByRole('button', { name: 'Start again: Shine Unisex Salon' }).click()
  await expect(page.getByText("Started again: Shine Unisex Salon. This salon can send you messages.")).toBeVisible()
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(0)
  expect(api.saving.stopped).toHaveLength(0)
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByRole('link', { name: /Salons whose messages you stopped/ })).toHaveCount(0)

  await page.goto('/salons/s1')
  await page.getByRole('button', { name: 'Stop messages from this salon' }).click()
  await page.getByRole('button', { name: 'Start again' }).click()
  await expect(page.getByText("Started again. This salon can send you messages.")).toBeVisible()
  await expect(offerSwitch).toBeVisible()
})

test('offline, stopping says so and changes nothing; stopped salons page, one without a page', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.visitedS1 = true
  await page.goto('/salons/s1')
  await expect(page.getByRole('button', { name: 'Stop messages from this salon' })).toBeVisible()
  await context.route(`${API}/api/v1/salons/s1/messages`, (route) => route.abort())
  await page.getByRole('button', { name: 'Stop messages from this salon' }).click()
  await expect(page.getByRole('alert')).toHaveText("Couldn't stop them. Check your internet and try again.")
  await expect(page.getByText('You stopped messages from this salon.')).toHaveCount(0)

  for (let i = 0; i < 31; i++) api.saving.stop(`q${i}`, { stoppedAt: new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString(), live: i !== 30 })
  await page.goto('/stopped-salons')
  const items = page.getByRole('main').getByRole('listitem')
  await expect(items).toHaveCount(30)
  await expect(items.first()).toContainText('Not on Clozest now')
  await expect(items.first().getByRole('link')).toHaveCount(0)
  await page.getByRole('button', { name: 'Show more salons' }).click()
  await expect(items).toHaveCount(31)
})

test("a salon never visited can't message them: no stop line", async ({ page, context, api }) => {
  await signedIn(context, api)
  api.visitedS1 = false
  await page.goto('/salons/s1')
  await expect(page.getByLabel(/Haircut/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Stop messages from this salon' })).toHaveCount(0)
})

test('a walk-in who never booked in the app can stop, with no offer switch, and start again', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.walkInS1 = true
  await page.goto('/salons/s1')
  const stop = page.getByRole('button', { name: 'Stop messages from this salon' })
  await stop.click()
  await expect(page.getByText('You stopped messages from this salon.')).toBeVisible()
  await page.getByRole('button', { name: 'Start again' }).click()
  await expect(page.getByText("Started again. This salon can send you messages.")).toBeVisible()
  await expect(stop).toBeVisible()
  await expect(page.getByRole('switch', { name: /Offer messages from this salon/ })).toHaveCount(0)
})

test('the server says neither (she works there): no stop line, whatever the offer switch says', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.visitedS1 = true
  api.saving.state = 'NONE'
  await page.goto('/salons/s1')
  await expect(page.getByRole('switch', { name: /Offer messages from this salon/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Stop messages from this salon' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Start again' })).toHaveCount(0)
})

test('start again where nothing is left to stop: said, and neither button', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.saving.stop('s1')
  await page.goto('/salons/s1')
  await page.getByRole('button', { name: 'Start again' }).click()
  await expect(page.getByText('Started again.', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Stop messages from this salon' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Start again' })).toHaveCount(0)
})

test('a backend that does not say yet: the stop line shows after a completed visit, as before', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.saving.noState = true
  api.visitedS1 = true
  await page.goto('/salons/s1')
  await page.getByRole('button', { name: 'Stop messages from this salon' }).click()
  await page.getByRole('button', { name: 'Start again' }).click()
  await expect(page.getByRole('button', { name: 'Stop messages from this salon' })).toBeVisible()
})

test('a backend from before saving: no heart, no row, no stop line, and nothing broken', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.saving.old = true
  await page.goto('/salons/s1')
  await expect(page.getByLabel(/Haircut/)).toBeVisible()
  await expect(page.getByRole('button', { name: /Save/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Stop messages from this salon' })).toHaveCount(0)
  await page.goto('/')
  await expect(page.getByRole('link', { name: /Shine Unisex Salon/ })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Your saved salons' })).toHaveCount(0)
  await page.goto('/profile')
  await expect(page.getByRole('switch', { name: /Come-back reminders/ })).toBeVisible()
  await expect(page.getByText('Only one salon bothering you?', { exact: false })).toHaveCount(0)
})

test('the saved card is the one of the city’s list: price group, two prices, brand and small photo; the heart on it doesn’t open the salon', async ({ page, context, api }) => {
  await signedIn(context, api)
  const small = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="64" height="40"/%3E'
  const { salon } = api.saving.cardOf('s1')
  api.saving.add('s1', { salon: { ...salon, priceGroup: 'MID', brand: { name: 'Shine', branches: 3 }, photoUrl: `${small}#big`, photoSmallUrl: small, topServices: [{ name: 'Haircut', pricePaise: 20000, priceIsFrom: false }, { name: 'Beard trim', pricePaise: 10000, priceIsFrom: false }] } })
  await page.goto('/saved')
  const card = page.getByRole('main').getByRole('listitem')
  await expect(card).toContainText('₹₹ Mid-range')
  await expect(card).toContainText('Haircut ₹200 · Beard trim ₹100')
  await expect(card).toContainText('Shine · 3 branches')
  await expect(card.locator('img')).toHaveAttribute('src', small)
  await card.getByRole('button', { name: /^Save / }).click()
  await expect(page).toHaveURL(/\/saved$/)
  await expect(page.getByRole('button', { name: 'Undo' })).toBeFocused()
  await page.getByRole('button', { name: 'Undo' }).click()
  await card.getByRole('link').click()
  await expect(page).toHaveURL(/\/salons\/s1$/)
})

test('without a place the saved card says no distance, never "0.0 km"', async ({ page, context, api }) => {
  await signedIn(context, api, { location: false })
  await context.clearPermissions()
  api.saving.add('s1')
  await page.goto('/saved')
  await expect(page.getByRole('main').getByRole('listitem')).toContainText('Kondapur')
  await expect(page.getByRole('main')).not.toContainText('km')
})

test('a saved salon without a photo: its initials stand 12 px left of the heart, at 130% text and with a long name too', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.setViewportSize({ width: 360, height: 720 })
  const { salon } = api.saving.cardOf('s1')
  api.saving.add('s1', { salon: { ...salon, name: 'Sri Venkateswara Unisex Hair and Beauty Salon, Yapral Main Road Branch', photoUrl: null, photoSmallUrl: null } })
  await page.goto('/saved')
  const card = page.getByRole('main').getByRole('listitem')
  const letters = card.locator('[data-no-photo] > span')
  await expect(letters).toHaveText('SV')
  for (const text of ['100%', '130%']) {
    await page.addStyleTag({ content: `html{font-size:${text}}` })
    const at = (await letters.boundingBox())!
    const heart = (await card.getByRole('button', { name: /^Save / }).boundingBox())!
    expect(heart.x - (at.x + at.width), text).toBeCloseTo(12, 0)
    expect(at.x, text).toBeGreaterThan(16)
    // On the heart's height, clear of the line below that says when they can come
    expect(at.y + at.height, text).toBeLessThanOrEqual(heart.y + heart.height + 3)
  }
})
