import { mkdirSync } from 'node:fs'
import { test, type Page } from '@playwright/test'
import { MockApi, SERVICES, TIMES, addDays, istInstant, todayIst } from '../../e2e/mockApi'
import { visitCard } from '../../e2e/cardsMock'
import { front, inside, PEOPLE, SALONS } from './src/data'

const OUT = process.env.SHOTS!
mkdirSync(OUT, { recursive: true })
TIMES.splice(0, TIMES.length, '10:00', '11:30', '12:15', '17:15', '18:00', '18:30', '19:15')
const pics = [...Object.values(front), ...inside, ...PEOPLE.flatMap((p) => (p.photo ? [p.photo] : []))]
const pic = (u: string | null) => (u ? `http://api.test/art/${pics.indexOf(u)}.svg` : null)
const LEVEL = { POCKET: 'NEIGHBOURHOOD', MID: 'PREMIUM', HIGHER: 'CITY_BRAND' }
const svg = (u: string) => decodeURIComponent(u.slice(u.indexOf(',') + 1))

for (const width of [360, 390]) {
  test.describe(`${width}`, () => {
    test.use({ viewport: { width, height: width === 360 ? 720 : 844 } })
    let api: MockApi
    const shot = async (page: Page, name: string, tall = false) => {
      await page.waitForTimeout(500)
      await page.screenshot({ path: `${OUT}/${name}.today.en.${width}.png` })
      if (!tall) return
      const h = await page.evaluate(() => document.documentElement.scrollHeight), was = page.viewportSize()!
      await page.setViewportSize({ width, height: Math.min(4000, h) }); await page.waitForTimeout(300)
      await page.screenshot({ path: `${OUT}/${name}.today.en.${width}.tall.png` }); await page.setViewportSize(was)
    }
    const after = async (page: Page, name: string) => { await page.waitForTimeout(200); await page.screenshot({ path: `${OUT}/${name}.en.${width}.png` }) }
    test.beforeEach(async ({ context }) => {
      api = new MockApi()
      await api.attach(context)
      await context.route('http://api.test/art/*', (r) => r.fulfill({ contentType: 'image/svg+xml', headers: { 'Access-Control-Allow-Origin': '*' }, body: svg(pics[Number(/(\d+)\.svg/.exec(r.request().url())![1])]) }))
      api.user = { ...MockApi.completeUser(), name: 'Kiran' }
      Object.assign(SERVICES[0], { pricePaise: 25000 }); Object.assign(SERVICES[1], { pricePaise: 15000, durationMinutes: 20 }); Object.assign(SERVICES[2], { pricePaise: 120000, durationMinutes: 90 })
      api.salons = SALONS.slice(0, 4).map((s, i) => ({ ...api.salons[0], id: i ? `x${i}` : 's1', name: s.name, addressLine: s.area.split(', ')[1], area: s.area.split(',')[0], photoUrl: pic(s.photo), distanceKm: Math.min(1.9, s.km), distanceMetres: s.km * 1000, rating: { average: s.rating![0], count: s.rating![1], tags: [] }, category: s.kind, level: LEVEL[s.group!], topServices: s.prices.map((p) => ({ name: p.name, pricePaise: p.paise, priceIsFrom: Boolean(p.from) })), serviceCount: s.prices.length + (s.more ?? 0), load: { date: addDays(todayIst(), 1), level: 'MANY', nextFree: istInstant(addDays(todayIst(), 1), '10:00'), nextFreeTime: '10:00' } }))
      api.salonName = 'Sree Style Salon'; (api as any).salonPhoto = pic(front.sree); (api as any).insidePhotos = inside.map(pic); (api as any).salonPhone = '+919848012345'; (api as any).salonLevel = 'PREMIUM'
      api.barbers = PEOPLE.slice(0, 5).map((p) => ({ id: p.id, name: p.name, photoUrl: pic(p.photo), bestAt: ['v2'] }))
      const session = api.savedSession()
      await context.addInitScript(([s]) => { localStorage.setItem('language', 'en'); if (!localStorage.getItem('ad.session')) localStorage.setItem('ad.session', s); localStorage.setItem('ad.pushPromptDismissed', String(Date.now())); for (const k of ['hint.salon', 'hint.pickTime', 'hint.booking', 'howItWorks', 'visitTip', 'saveHome']) localStorage.setItem(`ad.guide.u1.${k}`, '1'); localStorage.setItem('ad.location', JSON.stringify({ lat: 17.503, lng: 78.541, accuracy: 20, at: Date.now() })) }, [session] as const)
    })
    test('list, filter, saved', async ({ page }) => {
      await page.goto('/'); await page.getByText('Sree Style Salon').first().waitFor(); await shot(page, 'c1-home', true)
      await page.getByRole('searchbox').fill('Zebra'); await page.waitForTimeout(900); await shot(page, 'c1-no-such-name')
      await page.getByRole('button', { name: 'Clear search' }).click(); await page.waitForTimeout(500); await page.locator('[data-filter-button]').click(); await shot(page, 'c2-filter')
    })
    test('salon, time, confirm', async ({ page }) => {
      await page.goto('/salons/s1'); await page.getByText('Beard trim').first().waitFor(); await shot(page, 'c3-salon', true)
      await page.getByLabel(/Beard trim/).check(); await page.getByRole('button', { name: 'Pick a time' }).click()
      await page.getByText('Who would you like?').waitFor(); await shot(page, 'c5-pick-a-time')
      await page.getByRole('button', { name: /^Tomorrow/ }).click(); await page.getByRole('button', { name: /6:00 PM/ }).click(); await page.getByRole('button', { name: /Continue/ }).click(); await page.getByRole('button', { name: 'Book now' }).waitFor(); await shot(page, 'c6-confirm', true)
    })
    test('booking', async ({ page }) => {
      const b = api.makeBooking('b1', ['v1', 'v2'], new Date(Date.now() + 25 * 60_000).toISOString()); Object.assign(b, { salonName: 'Sree Style Salon', salonAddress: 'Shop 4, Main Road, Yapral, Hyderabad 500087' })
      api.bookings = [b]
      await page.goto('/bookings/b1'); await page.getByText('Get directions').waitFor(); await shot(page, 'c7-booking', true)
      await page.goto('/'); await page.getByText('Get directions').waitFor(); await shot(page, 'c7-home')
    })
    test('rating', async ({ page }) => {
      api.completedVisit('b9'); Object.assign(api.booking('b9')!, { salonName: 'Sree Style Salon' })
      await page.goto('/bookings/b9'); await page.getByText('How was your visit?').waitFor(); await shot(page, 'c10-rating', true)
    })
    test('contact and code', async ({ browser }) => {
      const cx = await browser.newContext({ viewport: { width, height: width === 360 ? 720 : 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); const mine = new MockApi(); await mine.attach(cx); await cx.addInitScript(() => localStorage.setItem('language', 'en'))
      const page = await cx.newPage(); await page.goto(`http://localhost:${process.env.E2E_PORT}/contact`); await page.getByText('Write or call').waitFor(); await shot(page, 'c11-contact', true)
      await page.goto(`http://localhost:${process.env.E2E_PORT}/signin`); await page.locator('#phone').fill('9848012345'); await page.getByRole('button', { name: /code/i }).click(); await page.locator('#code').waitFor(); await shot(page, 'c11-code'); await cx.close()
    })
    test('help, chat, you, answers', async ({ page }) => {
      await page.goto('/help'); await page.getByText('Chat with us').waitFor(); await shot(page, 'c12-help')
      await page.goto('/help/chat'); await page.locator('textarea').waitFor(); await shot(page, 'c12-03-chat'); await page.evaluate(() => { const p = document.querySelector('header path[d^="M5 4h3l2 5"]')?.closest('a, button'); if (!p) throw new Error('no call button'); p.remove() }); await after(page, 'c12-03-chat')
      await page.goto('/profile'); const call = page.getByRole('link', { name: 'Call us' }).first(); await call.waitFor(); await call.scrollIntoViewIfNeeded(); await shot(page, 'c12-04-you'); await call.evaluate((e) => { const box = e.parentElement!.parentElement!; const mail = box.previousElementSibling!; mail.remove(); const chat = box.parentElement!.querySelector('a[href="/help/chat"]')!; chat.textContent = 'Tell us in a chat'; box.remove() }); await after(page, 'c12-04-you')
    })
    test('agree', async ({ page }) => {
      Object.assign(api.user, { policyAccepted: null, policyVersion: null, acceptedPolicyVersion: null, consentVersion: '2026-01-01' })
      const me = api.me.bind(api); api.me = () => ({ ...me(), consentNeeded: true }) as never
      await page.goto('/'); await page.getByText('Agree and continue').waitFor(); await shot(page, 'c12-06-before-you-start'); await page.getByText(/have an ad in the app/).evaluate((e) => e.remove()); await after(page, 'c12-06-before-you-start')
    })
    test('a card from the salon', async ({ page }) => {
      const c = visitCard(); api.cards.cards.push(c); await page.goto(`/salons/s1?card=${c.id}&view=1`); const call = page.getByRole('dialog').first().getByRole('link', { name: 'Call the salon' }); await call.waitFor(); await shot(page, 'c12-05-salon-card')
      await call.evaluate((e) => e.parentElement!.remove()); await after(page, 'c12-05-salon-card')
    })
    test('place map', async ({ page }) => {
      await page.goto('/places/new'); await page.waitForTimeout(800); const use = page.getByRole('button', { name: /current location/i }).first(); if (await use.count()) await use.click(); await page.locator('[role=application]').waitFor(); await page.locator('[role=application]').scrollIntoViewIfNeeded(); await shot(page, 'c12-07-place-map')
      await page.locator('[role=application]').evaluate((e) => { const n = document.createElement('div'); n.className = e.className.replace('leaflet-container', ''); n.style.cssText = 'position:relative;height:224px;background:#1b3158'; n.innerHTML = '<span style="position:absolute;top:8px;left:50%;transform:translateX(-50%);white-space:nowrap;border:1px dashed #a9b9da;border-radius:6px;background:#0a1f44cc;color:#a9b9da;font-size:11px;padding:2px 8px">PLACEHOLDER: Google\'s map goes here</span><svg viewBox="0 0 48 60" width="44" height="56" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-90%)"><path d="M24 58C10 40 4 32 4 22a20 20 0 1 1 40 0c0 10-6 18-20 36z" fill="#3d9bff" stroke="#fff" stroke-width="3"/><circle cx="24" cy="22" r="7" fill="#fff"/></svg><span style="position:absolute;left:8px;bottom:6px;border:1px dashed #a9b9da;border-radius:4px;background:#0a1f44cc;color:#a9b9da;font-size:10px;padding:4px 10px">Google\'s logo</span>'; e.replaceWith(n) }); await after(page, 'c12-07-place-map')
    })
    test('saved', async ({ page }) => {
      await page.goto('/salons/s1'); await page.getByRole('button', { name: /Save this salon|^Save/ }).first().click(); await page.waitForTimeout(500); await page.goto('/saved'); await page.getByText('Sree Style Salon').first().waitFor(); await shot(page, 'c12-02-saved-salons'); await page.getByText('Neighbourhood', { exact: true }).first().evaluate((e) => { e.textContent = '₹₹ Mid-range' }); await after(page, 'c12-02-saved-salons')
    })
  })
}
