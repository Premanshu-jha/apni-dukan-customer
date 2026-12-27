import type { Locator, Page } from '@playwright/test'
import { addDays, istInstant, todayIst, type MockApi, type MockBarber } from './mockApi'
import { expect, languageKept, signedIn, test } from './helpers'

/** Zoya's (brand review) seven points of 26 December 2026, C1 to C7, and what must stay as she wanted it. */

const LANGS = ['en', 'hi', 'te', 'mr', 'ta', 'kn'] as const
const ORANGE = 'rgb(245, 138, 7)'
const face = (skin: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="#f3d9b8"/><circle cx="150" cy="150" r="90" fill="${skin}"/></svg>`)}`
const FACES: MockBarber[] = [{ id: 'r1', name: 'Ravi', photoUrl: face('#b5794c') }, { id: 'r2', name: 'Lakshmi', photoUrl: face('#8d5a35'), woman: true }]

async function inLanguage(context: Parameters<typeof signedIn>[0], api: MockApi, lang: string) {
  await signedIn(context, api)
  api.user!.language = lang
  await context.addInitScript((l) => { localStorage.setItem('language', l); localStorage.setItem('language:u1', l) }, lang)
}

/** Every time on the page ("12:45 PM", "10 AM", "సాయంత్రం 7") and which of them stand on two lines. */
const times = (page: Page) => page.evaluate(() => {
  const TIME = /\d{1,2}(?::\d{2})?\s[AP]M\b|(?:सुबह|शाम|रात|सकाळी|संध्याकाळी|ఉదయం|సాయంత్రం|காலை|மாலை|ಬೆಳಿಗ್ಗೆ|ಸಂಜೆ)\s\d{1,2}/g
  const seen: string[] = [], broken: string[] = []
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null)
    for (const m of n.data.matchAll(TIME)) {
      const r = document.createRange()
      r.setStart(n, m.index)
      r.setEnd(n, m.index + m[0].length)
      const lines = new Set([...r.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top)))
      if (lines.size > 0) seen.push(m[0])
      if (lines.size > 1) broken.push(`${m[0]} in "${n.data.slice(0, 60)}"`)
    }
  return { seen: seen.length, broken }
})

for (const lang of LANGS) {
  test(`C1 ${lang}: on no screen a time breaks between its number and AM or PM, at any width from 320 to 412 px, 100% and 130%`, async ({ page, context, api }) => {
    test.setTimeout(120_000)
    await inLanguage(context, api, lang)
    const day = todayIst(), next = addDays(day, 1)
    const load = (level: string, date: string, time: string) => ({ date: day, level, nextFree: istInstant(date, time), nextFreeTime: time })
    const offer = { id: 'of1', percentOff: 25, allServices: false, serviceIds: ['v1'], startsOn: day, endsOn: next, from: '10:00', until: '17:00' }
    api.offers = [offer]
    api.salons = [{ ...api.salons[0], load: load('FILLING', day, '12:45') }, { ...api.salons[1], id: 's3', load: load('FULL', next, '10:00') }]
    api.barbers = FACES
    api.bookings.push(api.makeBooking('b1', ['v1', 'v2'], istInstant(next, '11:30')))
    const visit = api.completedVisit('b9')
    api.inbox.unshift({ id: 'n9', type: 'BOOKING_REMINDER', title: 'Your visit is at 11:30 AM', body: 'Shine Unisex Salon, tomorrow at 11:30 AM. Free to cancel until 10:30 AM. Come by 11:40 AM or it may be missed.', url: '/bookings/b1', sentAt: new Date().toISOString(), read: false })
    const broken: string[] = []
    const silent: string[] = []
    const look = async (name: string, needed = true) => {
      let seen = 0
      for (const size of ['100%', '130%']) {
        await page.evaluate((s) => { document.documentElement.style.fontSize = s }, size)
        for (const width of [320, 340, 360, 375, 390, 412]) {
          await page.setViewportSize({ width, height: 740 })
          const t = await times(page)
          seen += t.seen
          broken.push(...t.broken.map((b) => `${name} ${width}px ${size}: ${b}`))
        }
      }
      // A screen that should show a time and shows none would prove nothing
      if (needed && seen === 0) silent.push(name)
      await page.evaluate(() => { document.documentElement.style.fontSize = '' })
    }
    for (const [name, path, ready] of [
      ['Home', '/', '#salon-list a[data-salon]'], ['Salon', '/salons/s1', 'input[type=checkbox]'], ['Bookings', '/bookings', 'a[data-index]'], ['Booking', '/bookings/b1', 'main h2, main section'],
      ['Move', '/bookings/b1/move', 'button[aria-pressed]'], ['Visit', `/bookings/${visit.id}`, 'main h2, main section'], ['Messages', '/notifications', 'main li'],
      ['Contact', '/contact', 'dl'], ['Help', '/help', 'main section'], ['Chat', '/help/chat', 'h1'],
    ] as const) {
      await page.goto(path)
      await page.locator(ready).first().waitFor()
      await page.waitForTimeout(250)
      await look(name)
    }
    await page.goto('/salons/s1')
    await page.getByRole('checkbox').first().check()
    await page.locator('.sticky.bottom-0 button').click()
    const free = page.getByRole('button', { name: /^6:30 PM/ })
    await free.waitFor()
    await free.click()
    await look('Pick a time')
    await page.locator('.sticky.bottom-0 button').click()
    await expect(page).toHaveURL(/\/confirm$/)
    await page.waitForTimeout(250)
    await look('Confirm')
    expect(broken).toEqual([])
    expect(silent).toEqual([])
  })
}

test('C1: the card says "Filling fast" and the next free time on one line with a dot, or one under the other without it', async ({ page, context, api }) => {
  await inLanguage(context, api, 'te')
  const day = todayIst()
  api.salons = [{ ...api.salons[0], load: { date: day, level: 'FILLING', nextFree: istInstant(day, '12:45'), nextFreeTime: '12:45' } }]
  await page.goto('/')
  const words = page.locator('#salon-list a[data-salon] .pillword')
  const at = async (width: number) => {
    await page.setViewportSize({ width, height: 740 })
    return words.evaluate((el) => {
      const [first, rest] = [...el.firstElementChild!.children].map((x) => x.getBoundingClientRect())
      const dot = el.querySelector('.absolute')!.getBoundingClientRect()
      return { sameLine: Math.abs(first.top - rest.top) < 2, dotSeen: dot.right > el.getBoundingClientRect().left + 1, lines: Math.round(rest.height / first.height) }
    })
  }
  expect(await at(360)).toEqual({ sameLine: false, dotSeen: false, lines: 1 })
  expect(await at(412 + 80)).toEqual({ sameLine: true, dotSeen: true, lines: 1 })
})

for (const width of [360, 390])
  test(`C2: My bookings with nothing booked looks as Saved salons does, upcoming and past, at ${width} px`, async ({ page, context, api }) => {
    await page.setViewportSize({ width, height: 740 })
    await signedIn(context, api)
    const look = () => page.locator('main').evaluate((main) => {
      const h = main.querySelector('h2')!, box = h.parentElement!, circle = box.firstElementChild!, act = box.querySelector('a')!
      const css = (e: Element, ...p: string[]) => p.map((x) => getComputedStyle(e).getPropertyValue(x))
      return { circle: css(circle, 'width', 'height', 'background-color', 'border-top-left-radius'), title: css(h, 'font-family', 'font-size', 'font-weight'), act: css(act, 'width', 'height', 'background-color', 'text-decoration-line'), to: act.getAttribute('href'), gap: css(box, 'gap') }
    })
    await page.goto('/saved')
    await expect(page.getByRole('heading', { name: 'No saved salons yet' })).toBeVisible()
    const saved = await look()
    expect(saved.circle.slice(0, 3)).toEqual(['96px', '96px', 'rgb(21, 48, 95)'])
    await page.goto('/bookings')
    await expect(page.getByRole('heading', { name: 'No upcoming bookings' })).toBeVisible()
    expect(await look()).toEqual(saved)
    await page.getByRole('button', { name: 'Past' }).click()
    await expect(page.getByRole('heading', { name: 'No past bookings' })).toBeVisible()
    expect(await look()).toEqual(saved)
    await page.getByRole('link', { name: 'Find a salon' }).click()
    await expect(page).toHaveURL(/\/$/)
  })

test('C3: You keeps every way it had, as rows; only the legal links and "Delete my account" are underlined', async ({ page, context, api }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await signedIn(context, api)
  await page.goto('/profile')
  const main = page.getByRole('main')
  await expect(main.getByRole('link', { name: 'Write to support' })).toBeVisible()
  const hrefs = await main.getByRole('link').evaluateAll((links) => links.map((a) => a.getAttribute('href')))
  for (const to of ['/help/chat', '/help/answers', '/profile/phone', '/profile/email', '/places', '/profile/delete', '/about', '/contact', '/terms', '/privacy']) expect(hrefs, to).toContain(to)
  for (const name of ['Write to support', 'Common questions', 'Manage addresses']) {
    const row = main.getByRole('link', { name })
    expect(Math.round((await row.boundingBox())!.height), name).toBeGreaterThanOrEqual(56)
    await expect(row.locator('svg')).toHaveAttribute('width', '24')
    expect(await row.getByText(name).evaluate((e) => [getComputedStyle(e).fontSize, getComputedStyle(e).fontWeight])).toEqual(['16px', '500'])
  }
  const underlined = await main.locator('*').evaluateAll((all) => all.filter((e) => getComputedStyle(e).textDecorationLine === 'underline').map((e) => (e.textContent ?? '').trim()))
  expect(underlined).toEqual(['Delete my account', 'About', 'Contact', 'Terms', 'Privacy'])
  await expect(main.getByRole('button', { name: /^Language:/ })).toHaveCount(0)
})

test('C4: sign-in: "Send code" is orange from the start; tapped too early, the field has the focus and says what is missing', async ({ page, context, api }) => {
  await languageKept(context)
  await page.goto('/signin')
  const send = page.getByRole('button', { name: 'Send code' })
  await expect(send).toHaveCSS('background-color', ORANGE)
  await send.click()
  const phone = page.getByLabel('Mobile number')
  await expect(phone).toBeFocused()
  await expect(page.getByText('Enter a 10-digit Indian mobile number')).toBeVisible()
  await expect(send).toHaveCSS('background-color', ORANGE)
  expect(api.calls.some((c) => c.path.endsWith('/auth/otp') || c.path.includes('/otp/'))).toBe(false)
})

test('C5: the chat’s back arrow is the top bar’s own, in the same place', async ({ page, context, api }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await signedIn(context, api)
  const arrow = async (path: string) => {
    await page.goto(path)
    const svg = page.getByRole('button', { name: 'Back' }).locator('svg')
    await expect(svg).toBeVisible()
    const box = (await svg.boundingBox())!
    return { drawn: await svg.innerHTML(), x: box.x, y: box.y, width: box.width }
  }
  expect(await arrow('/help/chat')).toEqual(await arrow('/saved'))
})

test('C6: "Anyone" shows the faces clear, with the sign for people small at the bottom left', async ({ page, context, api }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await signedIn(context, api)
  api.barbers = FACES
  await page.goto('/salons/s1')
  await page.getByRole('checkbox', { name: /Haircut/ }).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  const card = page.getByRole('button', { name: 'Anyone' })
  const sign = card.locator('[data-people]')
  await expect(sign).toHaveCSS('background-color', 'rgb(28, 99, 196)')
  const box = async (l: Locator) => (await l.boundingBox())!
  const [s, picture] = [await box(sign), await box(card.locator('> span').first())]
  expect([s.width, s.height, s.x - picture.x, picture.y + picture.height - (s.y + s.height)].map(Math.round)).toEqual([28, 28, 8, 8])
  // Over the middle of each face nothing but the photo
  const over = await card.locator('[data-face]').evaluateAll((faces) => faces.map((f) => {
    const r = f.getBoundingClientRect()
    return document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2)[0] === f
  }))
  expect(over).toEqual([true, true])
})

for (const lang of LANGS)
  test(`C7 ${lang}: Contact’s first sentence has ordinary lines, and its link stands under it`, async ({ page, context, api }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await inLanguage(context, api, lang)
    await page.goto('/contact')
    const link = page.locator('article a[href^="/help/chat"]').first()
    await expect(link).toBeVisible()
    const gap = await link.evaluate((a) => {
      const p = a.previousElementSibling!, r = document.createRange()
      r.selectNodeContents(p)
      const tops = [...new Set([...r.getClientRects()].map((x) => Math.round(x.top)))]
      const line = parseFloat(getComputedStyle(p).lineHeight) || parseFloat(getComputedStyle(p).fontSize) * 1.5
      return { lines: tops.slice(1).every((t, i) => t - tops[i] <= line + 2), under: a.getBoundingClientRect().top >= p.getBoundingClientRect().bottom - 1 }
    })
    expect(gap).toEqual({ lines: true, under: true })
  })
