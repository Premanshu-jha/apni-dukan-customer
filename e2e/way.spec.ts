import type { BrowserContext, Page } from '@playwright/test'
import { expect, signedIn, test } from './helpers'
import { mapsMade } from './fakeMap'
import type { MockApi } from './mockApi'

/** C8. The way to the salon on Google's map inside the app (a stand-in here, e2e/fakeMap.ts), and what stands there without it. */

const inMinutes = (n: number) => new Date(Date.now() + n * 60_000).toISOString()
/** s1 stands at 28.62, 77.36. */
const FAR = { latitude: 28.6295, longitude: 77.372, accuracy: 20 }
const WALKING = { latitude: 28.6236, longitude: 77.3605, accuracy: 15 }
const AT_DOOR = { latitude: 28.6202, longitude: 77.3601, accuracy: 10 }
const asks = (api: MockApi) => api.calls.filter((c) => c.path === '/api/v1/directions')
const map = (page: Page) => page.getByRole('region', { name: /^Map of the way to/ })
const line = (page: Page) => page.locator('svg[data-line]')
const nothingRunsOff = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)

async function start(context: BrowserContext, api: MockApi, { yes = true, at = WALKING }: { yes?: boolean; at?: typeof FAR } = {}) {
  await signedIn(context, api)
  await context.setGeolocation(at)
  if (yes) api.way.yes = new Date().toISOString()
  api.salonPhone = '9848012345'
  api.landmark = 'Opposite the water tank'
}
test.use({ viewport: { width: 360, height: 720 }, permissions: ['geolocation', 'clipboard-read', 'clipboard-write'] })

test('the first tap ever: one line about Google, then the way; the map is loaded only now, dark, and hears no page address', async ({ page, context, api }) => {
  await start(context, api, { yes: false })
  await page.goto('/salons/s1')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(api.map.asked).toHaveLength(0)
  await page.getByRole('link', { name: 'Directions', exact: true }).click()
  await expect(page).toHaveURL(/\/salons\/s1\/way$/)
  const sheet = page.getByRole('dialog', { name: 'Show the way?' })
  await expect(sheet.getByText("To show the way, your location and the salon's go to Google.")).toBeVisible()
  // Nothing went to Google, and nothing was asked, before the yes
  expect(api.map.asked).toHaveLength(0)
  expect(asks(api)).toHaveLength(0)
  await sheet.getByRole('button', { name: 'Show the way' }).click()
  await expect(line(page)).toHaveCount(2)
  await expect(sheet).toHaveCount(0)
  const q = api.map.asked[0].searchParams
  expect(api.map.asked).toHaveLength(1)
  expect([q.get('region'), q.get('auth_referrer_policy'), q.get('language'), q.get('loading')]).toEqual(['IN', 'origin', 'en', 'async'])
  expect((await mapsMade(page)).made).toEqual([{ colorScheme: 'DARK', clickableIcons: false, zoomControl: false }])
  // The place and the salon, nothing else
  expect(Object.keys(asks(api)[0].body as object).sort()).toEqual(['fromLat', 'fromLng', 'salonId'])
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page).toHaveURL(/\/salons\/s1$/)
})

test('walking: time and distance beside "Google Maps" in the map’s card, both warnings in view, nothing on Google’s logo', async ({ page, context, api }) => {
  await start(context, api)
  await page.goto('/salons/s1/way')
  await expect(page.getByText(/^about \d+ min walking$/)).toBeVisible()
  await expect(page.getByText(/^\d+0 m$/)).toBeVisible()
  const google = page.getByText('Google Maps', { exact: true })
  await expect(google).toHaveAttribute('translate', 'no')
  await expect(google).toHaveCSS('color', 'rgb(255, 255, 255)')
  for (const words of ['Riding? Stop before you look at the map.', 'This way may miss footpaths or two-wheeler lanes. Check the road as you go.', 'Google: this way may miss some roads.']) {
    await expect(page.getByText(words)).toBeInViewport({ ratio: 1 })
  }
  await expect(page.getByText('Opposite the water tank')).toBeVisible()
  await expect(page.getByText('+91 98480 12345')).toBeVisible()
  // What stands at the logo's and the terms' places on the screen is Google's own
  for (const own of ['[data-logo]', '[data-terms]']) {
    const covered = await page.locator(own).evaluate((el) => {
      const r = el.getBoundingClientRect()
      return [[r.left + 2, r.top + 2], [r.right - 2, r.top + 2], [r.left + 2, r.bottom - 2], [r.right - 2, r.bottom - 2]].some(([x, y]) => document.elementFromPoint(x, y) !== el)
    })
    expect(covered, own).toBe(false)
  }
  await expect(page.locator('a[href*="google"], a[href^="geo:"]')).toHaveCount(0)
  await nothingRunsOff(page)
})

test('further away by two-wheeler; the dot moves without asking again; over 200 m off, "Draw the way again" asks once', async ({ page, context, api }) => {
  await start(context, api, { at: FAR })
  await page.goto('/salons/s1/way')
  await expect(page.getByText(/^about \d+ min by two-wheeler$/)).toBeVisible()
  await expect(page.getByText(/^\d\.\d km$/)).toBeVisible()
  const dot = page.locator('[data-marker="me"]')
  const before = await dot.boundingBox()
  await context.setGeolocation({ latitude: 28.627, longitude: 77.372, accuracy: 20 })
  await expect.poll(async () => (await dot.boundingBox())!.y).toBeGreaterThan(before!.y + 5)
  expect(asks(api)).toHaveLength(1)
  await context.setGeolocation({ latitude: 28.634, longitude: 77.38, accuracy: 20 })
  await expect(page.getByText("You've left the way.")).toBeVisible()
  await page.getByRole('button', { name: 'Show where I am' }).click()
  expect((await mapsMade(page)).pans.at(-1)).toEqual({ lat: 28.634, lng: 77.38 })
  // It fails: the old way stays, and it is said
  api.way.refuse = 'DIRECTIONS_UNAVAILABLE'
  await page.getByRole('button', { name: 'Draw the way again' }).click()
  await expect(page.getByText("Couldn't draw the way.")).toBeVisible()
  await expect(line(page)).toHaveCount(2)
  api.way.refuse = null
  await page.getByRole('button', { name: 'Draw the way again' }).click()
  await expect(page.getByText("You've left the way.")).toHaveCount(0)
  await expect(page.getByText("Couldn't draw the way.")).toHaveCount(0)
  expect(asks(api)).toHaveLength(3)
  expect((await mapsMade(page)).made).toHaveLength(1)
})

test('nothing of the way or the place is kept on the phone, and it is asked anew each time the screen opens', async ({ page, context, api }) => {
  await start(context, api, { at: FAR })
  await page.goto('/salons/s1')
  const kept = () => page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))
  const before = await kept()
  await page.getByRole('link', { name: 'Directions', exact: true }).click()
  await expect(line(page)).toHaveCount(2)
  const after = await kept()
  expect(after).not.toContain('28.6295')
  expect(JSON.parse(after)[0]['ad.location']).toBe(JSON.parse(before)[0]['ad.location'])
  await page.getByRole('button', { name: 'Back' }).click()
  await page.getByRole('link', { name: 'Directions', exact: true }).click()
  await expect(line(page)).toHaveCount(2)
  expect(asks(api)).toHaveLength(2)
  // The script once
  expect(api.map.asked).toHaveLength(1)
})

test('"Only show the address": no map, no sheet next time, "Show the way" asks again; the switch under You takes the yes back', async ({ page, context, api }) => {
  await start(context, api, { yes: false })
  await page.goto('/salons/s1/way')
  await page.getByRole('button', { name: 'Only show the address' }).click()
  await expect(page.getByText('Plot 12, Main Road', { exact: false }).or(page.locator('main p.select-all'))).toBeVisible()
  await expect(map(page)).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Show the way' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: 'Show the way' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Show the way' }).click()
  await expect(line(page)).toHaveCount(2)
  await page.goto('/profile')
  const yes = page.getByRole('switch', { name: "Show the way on Google's map" })
  await expect(yes).toHaveAttribute('aria-checked', 'true')
  await yes.click()
  await expect(yes).toHaveAttribute('aria-checked', 'false')
  expect(api.way.yes).toBeNull()
  const before = asks(api).length
  await page.goto('/salons/s1/way')
  await expect(page.getByRole('button', { name: 'Show the way' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(asks(api)).toHaveLength(before)
})

test('a yes that can’t be saved is said, and nothing goes to Google; taken back on another phone, it is asked again', async ({ page, context, api }) => {
  await start(context, api, { yes: false })
  await page.goto('/salons/s1')
  await page.getByRole('link', { name: 'Directions', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: 'Show the way?' })
  await expect(sheet).toBeVisible()
  await context.route('**/api/v1/me/directions', (route) => route.abort('internetdisconnected'))
  await sheet.getByRole('button', { name: 'Show the way' }).click()
  await expect(sheet.getByRole('alert')).toBeVisible()
  expect(api.map.asked).toHaveLength(0)
  await context.unroute('**/api/v1/me/directions')
  await sheet.getByRole('button', { name: 'Show the way' }).click()
  await expect(line(page)).toHaveCount(2)
  // Taken back on another phone, while this one still believes the yes it read a moment ago
  await page.getByRole('button', { name: 'Back' }).click()
  api.way.yes = null
  await page.getByRole('link', { name: 'Directions', exact: true }).click()
  await expect(sheet).toBeVisible()
  await expect(line(page)).toHaveCount(0)
})

for (const read of ['slow', 'failing'] as const) {
  test(`the yes was taken back on another phone and reading it is ${read}: one question, then the sheet, and after a new yes one more`, async ({ page, context, api }) => {
    await start(context, api)
    await page.goto('/salons/s1')
    await page.getByRole('link', { name: 'Directions', exact: true }).click()
    await expect(line(page)).toHaveCount(2)
    await page.getByRole('button', { name: 'Back' }).click()
    api.way.yes = null
    let reads = 0
    await context.route('**/api/v1/me/directions', async (route) => {
      if (route.request().method() !== 'GET') return route.fallback()
      reads += 1
      if (read === 'failing') return route.fulfill({ status: 503, headers: { 'Access-Control-Allow-Origin': '*' }, json: { code: 'INTERNAL_ERROR', message: 'x', details: {} } })
      await new Promise((r) => setTimeout(r, 400))
      return route.fallback()
    })
    const before = asks(api).length
    await page.getByRole('link', { name: 'Directions', exact: true }).click()
    const sheet = page.getByRole('dialog', { name: 'Show the way?' })
    await expect(sheet).toBeVisible()
    await page.waitForTimeout(1500)
    expect(asks(api).length - before).toBe(1)
    expect(reads).toBeLessThanOrEqual(1)
    await sheet.getByRole('button', { name: 'Show the way' }).click()
    await expect(line(page)).toHaveCount(2)
    expect(asks(api).length - before).toBe(2)
  })
}

for (const [code, again] of [['DIRECTIONS_UNAVAILABLE', true], ['DIRECTIONS_LIMIT', false], ['DIRECTIONS_OFF', false], ['NO_ROUTE', false]] as const) {
  test(`${code}: address, how far and which way, ${again ? 'and Try again' : 'and no Try again that can’t help'}`, async ({ page, context, api }) => {
    await start(context, api, { at: FAR })
    api.way.refuse = code
    await page.goto('/salons/s1/way')
    await expect(page.getByText("Couldn't draw the way.")).toBeVisible()
    await expect(page.getByText(/^1\.6 km$/)).toBeVisible()
    await expect(page.getByText('south-west', { exact: true })).toBeVisible()
    await expect(map(page)).toHaveCount(0)
    await page.getByRole('button', { name: 'Copy address' }).click()
    await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible()
    const retry = page.getByRole('button', { name: 'Try again' })
    if (!again) return expect(retry).toHaveCount(0)
    api.way.refuse = null
    await retry.click()
    await expect(line(page)).toHaveCount(2)
  })
}

test('the map doesn’t load: the address, no paid question for a way; Try again loads it', async ({ page, context, api }) => {
  await start(context, api, { at: FAR })
  api.map.mode = 'down'
  await page.goto('/salons/s1/way')
  await expect(page.getByText("Couldn't draw the way.")).toBeVisible()
  await expect(page.getByText(/^1\.6 km$/)).toBeVisible()
  expect(asks(api)).toHaveLength(0)
  api.map.mode = 'ok'
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(line(page)).toHaveCount(2)
})

test('Google refuses the key after the map is there: never Google’s error box, but the address; the place was sent to nobody', async ({ page, context, api }) => {
  await start(context, api, { at: FAR })
  api.map.mode = 'refused'
  await page.goto('/salons/s1/way')
  await expect(page.getByText("Couldn't draw the way.")).toBeVisible()
  await expect(map(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Copy address' })).toBeVisible()
  // Neither the place nor a paid way, on the very first opening (Nikhil's N2)
  expect(asks(api)).toHaveLength(0)
})

test('a map that is never drawn: nothing asked, then the address, and Try again', async ({ page, context, api }) => {
  await page.clock.install()
  await start(context, api, { at: FAR })
  api.map.mode = 'blank'
  await page.goto('/salons/s1/way')
  await expect(map(page)).toBeVisible()
  await expect(page.getByText('Drawing the way…')).toBeAttached()
  await page.clock.fastForward(21_000)
  await expect(page.getByText("Couldn't draw the way.")).toBeVisible()
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
  expect(asks(api)).toHaveLength(0)
})

test('slow: the address and number stand there at once, the map’s place is grey', async ({ page, context, api }) => {
  await start(context, api)
  api.map.mode = 'slow'
  await page.goto('/salons/s1/way')
  await expect(page.getByText('Drawing the way…')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Copy address' })).toBeVisible()
  await expect(page.getByText('+91 98480 12345')).toBeVisible()
  await expect(line(page)).toHaveCount(2)
})

test('offline when it opens: address, how far, Try again; offline later: the way stays', async ({ page, context, api }) => {
  await start(context, api, { at: FAR })
  await page.goto('/salons/s1')
  await expect(page.getByRole('link', { name: 'Directions', exact: true })).toBeVisible()
  await context.setOffline(true)
  await page.getByRole('link', { name: 'Directions', exact: true }).click()
  await expect(page.getByText("You're offline.")).toBeVisible()
  await expect(page.getByText('south-west', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Copy address' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
  expect(asks(api)).toHaveLength(0)
  // Back online: the way comes by itself, once
  await context.setOffline(false)
  await expect(line(page)).toHaveCount(2)
  await context.setOffline(true)
  await expect(page.getByText("You're offline.")).toBeVisible()
  await expect(line(page)).toHaveCount(2)
  await context.setOffline(false)
  expect(asks(api)).toHaveLength(1)
})

test('location off: the salon on the map, "Turn on" shows how; allowed meanwhile, the way comes', async ({ page, context, api }) => {
  await start(context, api)
  await context.clearPermissions()
  await page.goto('/salons/s1/way')
  await expect(page.getByText('Turn on location to see the way.')).toBeVisible()
  await expect(map(page)).toBeVisible()
  await expect(page.locator('[data-marker="me"]')).toHaveCount(0)
  expect(asks(api)).toHaveLength(0)
  await context.grantPermissions(['geolocation'])
  await page.getByRole('button', { name: 'Turn on' }).click()
  await expect(line(page)).toHaveCount(2)
})

test('a rough location is waited for a moment, then used and said', async ({ page, context, api }) => {
  await start(context, api, { at: { ...FAR, accuracy: 400 } })
  await page.goto('/salons/s1/way')
  await expect(page.getByText('Drawing the way…')).toBeVisible()
  expect(asks(api)).toHaveLength(0)
  await expect(page.getByText("Your location isn't exact.")).toBeVisible({ timeout: 12_000 })
  expect(asks(api)).toHaveLength(1)
})

test('at the door: the board to look for, without a question to Google; without a photo in words', async ({ page, context, api }) => {
  await start(context, api, { at: AT_DOOR })
  api.salonPhoto = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="5"><rect width="8" height="5" fill="teal"/></svg>')}`
  await page.goto('/salons/s1/way')
  await expect(page.getByText("You're almost there. Look for this board.")).toBeVisible()
  await expect(page.getByRole('main').getByRole('img')).toBeVisible()
  expect(asks(api)).toHaveLength(0)
  api.salonPhoto = null
  await page.reload()
  await expect(page.getByText("You're almost there. Look for the salon's board.")).toBeVisible()
  // They walk away again: the way comes
  await context.setGeolocation(FAR)
  await expect(line(page)).toHaveCount(2)
})

test('from a booking and from Home; opened by its address, Back goes to the booking; cancelled on the way, it says so', async ({ page, context, api }) => {
  await start(context, api)
  const b = api.makeBooking('b1', ['v1'], inMinutes(120))
  api.bookings = [b]
  await page.goto('/')
  await page.getByRole('link', { name: 'Get directions' }).click()
  await expect(page).toHaveURL(/\/bookings\/b1\/way$/)
  await expect(line(page)).toHaveCount(2)
  await page.goto('/bookings/b1/way')
  Object.assign(b, { status: 'CANCELLED_BY_SALON', startCode: null, canChange: false, canMove: false })
  await page.reload()
  await expect(page.getByText('Cancelled by the salon', { exact: false })).toBeVisible()
  await page.getByRole('link', { name: /K7M2QX/ }).click()
  await expect(page).toHaveURL(/\/bookings\/b1$/)
})

for (const lang of ['en', 'hi', 'te', 'ta', 'kn', 'mr']) {
  test(`${lang}: a long name and address at 360 px and 130% text, nothing cut or running off`, async ({ page, context, api }) => {
    await start(context, api, { at: FAR })
    const b = Object.assign(api.makeBooking('b1', ['v1'], inMinutes(20)), { salonName: 'Sri Venkateswara Unisex Hair and Beauty Salon, Yapral Main Road Branch', salonAddress: 'Shop 12-13-1098/A, Ground Floor, Sri Lakshmi Narasimha Complex, GK Colony Main Road, Yapral, Secunderabad 500087' })
    api.bookings = [b]
    api.user!.language = lang
    await context.addInitScript((l) => { localStorage.setItem('language', l); localStorage.setItem('language:u1', l) }, lang)
    await page.goto('/bookings/b1/way')
    await expect(line(page)).toHaveCount(2)
    expect(api.map.asked[0].searchParams.get('language')).toBe(lang)
    await page.addStyleTag({ content: 'html{font-size:130%}' })
    await nothingRunsOff(page)
    // Google's words never break
    const google = page.getByText('Google Maps', { exact: true })
    expect((await google.boundingBox())!.height).toBeLessThan(32)
  })
}
