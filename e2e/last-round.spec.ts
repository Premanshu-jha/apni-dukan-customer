import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { API, istInstant, todayIst, addDays, type MockBarber } from './mockApi'
import { expect, signedIn, test } from './helpers'

/** Ananya's re-check of 26 December 2026 (R1 to R4), Kabir's "from", and the customer part of backend piece 3b. */
const tomorrow = () => addDays(todayIst(), 1)
const LANGS = ['en', 'hi', 'te', 'ta', 'kn', 'mr']
const RAVI: MockBarber = { id: 'r1', name: 'Ravi', photoUrl: null }
const LAKSHMI: MockBarber = { id: 'r2', name: 'Lakshmi', photoUrl: null, woman: true }

async function book(page: Page) {
  await page.goto('/')
  await page.locator('#salon-list a[data-salon="s1"]').click()
  await page.getByRole('checkbox', { name: /Haircut/ }).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('button', { name: /^6:30 PM/ }).click()
  await page.getByRole('button', { name: /Continue with/ }).click()
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page.getByText("You're booked!")).toBeVisible()
}

test('R1: after booking, the arrow still goes to My bookings after Directions and back', async ({ page, context, api }) => {
  await signedIn(context, api)
  await book(page)
  await page.getByRole('link', { name: /directions/i }).click()
  await expect(page).toHaveURL(/\/way$/)
  await page.getByRole('button', { name: 'Only show the address' }).click()
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page).toHaveURL(/\/bookings\/b1$/)
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page).toHaveURL(/\/bookings$/)
})

test('R1: after booking, the phone’s Back meets the salon once, then Home', async ({ page, context, api }) => {
  await signedIn(context, api)
  await book(page)
  await page.goBack()
  await expect(page).toHaveURL(/\/salons\/s1$/)
  await page.goBack()
  await expect(page).toHaveURL(/\/$/)
})

for (const width of [320, 360]) {
  test(`R2: at the door, ${width} px and large text: the time is clear of the code, in every language`, async ({ page, context, api }) => {
    await page.setViewportSize({ width, height: 700 })
    await signedIn(context, api)
    api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(todayIst(), '11:20'), new Date(istInstant(todayIst(), '09:00')).toISOString()))
    const code = api.bookings[0].startCode as string
    for (const lang of LANGS) {
      api.user!.language = lang
      await page.goto('/')
      await page.evaluate((l) => { localStorage.setItem('language', l); localStorage.setItem('language:u1', l) }, lang)
      await page.goto('/bookings/b1')
      const digits = page.getByRole('img', { name: new RegExp(code.split('').join(' ')) })
      await expect(digits).toBeVisible()
      await page.addStyleTag({ content: 'html{font-size:130%}' })
      // Measured again as when the text size changes
      await page.evaluate(() => window.dispatchEvent(new Event('resize')))
      await expect
        .poll(() => digits.evaluate((el) => {
          const ticket = el.closest('section')!
          const time = [...ticket.querySelectorAll('span')].find((s) => s.childElementCount === 0 && /11:20/.test(s.textContent ?? ''))!
          const t = time.getBoundingClientRect()
          const c = el.getBoundingClientRect()
          const line = [...ticket.querySelectorAll('.border-dashed')][0].getBoundingClientRect()
          // Beside the code the time stops before the dashed line; else the code is under it
          return (line.height > line.width ? t.right <= line.left : t.bottom <= line.top && t.bottom <= c.top) && t.right <= ticket.getBoundingClientRect().right && c.right <= ticket.getBoundingClientRect().right
        }), { message: lang })
        .toBe(true)
    }
  })
}

test('R3: My bookings without internet says from when the list is, Upcoming and Past', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '11:30')))
  await page.goto('/bookings')
  await page.getByRole('button', { name: 'Past' }).click()
  await expect(page.getByText('No past bookings', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Upcoming' }).click()
  await expect(page.getByText(/Shine Unisex/)).toBeVisible()
  const note = page.getByText(/^You're offline\. This is from 11:0\d\sAM and may be out of date\.$/)
  await expect(note).toHaveCount(0)
  await context.setOffline(true)
  await expect(note).toBeVisible()
  await expect(page.getByText(/Shine Unisex/)).toBeVisible()
  await page.getByRole('button', { name: 'Past' }).click()
  await expect(note).toBeVisible()
  await context.setOffline(false)
  await expect(note).toHaveCount(0)
})

test('R4: typed, deleted and typed again quickly: one Back clears the words, the next leaves', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/bookings')
  await page.getByRole('link', { name: 'Home' }).click()
  const box = page.getByRole('searchbox')
  await expect(page.locator('#salon-list a[data-salon]').first()).toBeVisible()
  // All in one go, before the screen has caught up with the step in the history
  await box.evaluate((el: HTMLInputElement) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    for (const v of ['a', '', 'hair']) {
      set.call(el, v)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }
  })
  await expect(box).toHaveValue('hair')
  await page.waitForTimeout(500)
  await page.goBack()
  await expect(box).toHaveValue('')
  await expect(page).toHaveURL(/\/$/)
  await page.goBack()
  await expect(page).toHaveURL(/\/bookings$/)
})

test('missed after the salon said she agreed, with nothing sent (wontCount false, as the server says then): not counted', async ({ page, context, api }) => {
  await signedIn(context, api)
  const b = {
    ...api.makeBooking('b1', ['v1'], new Date(Date.now() - 30 * 60_000).toISOString()), status: 'NO_SHOW', startCode: null, canChange: false, canMove: false,
    barber: { id: 'r1', name: 'Ravi', photoUrl: null }, requestedBarber: { id: 'r2', name: 'Lakshmi', photoUrl: null }, barberChanged: true, choseWoman: true, salonSaysYes: true,
  }
  api.bookings.push(b)
  await context.route(`${API}/api/v1/bookings/b1`, (route) => route.fulfill({
    headers: { 'Access-Control-Allow-Origin': '*' },
    json: { ...b, cantFind: { state: 'NONE', canSend: false, canSendAgain: false, sentAt: null, seenAt: null, answeredAt: null, noAnswerAt: null, sendFrom: b.startsAt, sendUntil: b.heldUntil, canMoveLater: false, wontCount: false } },
  }))
  await page.goto('/bookings/b1')
  await expect(page.getByText("This doesn't count as missed.", { exact: true })).toBeVisible()
  await expect(page.getByText('Missed', { exact: true })).toHaveCount(0)
})

test('piece 3b: given to a man on the salon’s word she is asked; moved with a woman named, that is over', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.barbers = [{ ...RAVI }, { ...LAKSHMI }]
  const her = { id: 'r2', name: 'Lakshmi', photoUrl: null }
  api.bookings.push({ ...api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '11:30')), barber: her, requestedBarber: her, choseWoman: true })
  api.reassign('b1', 'r1')
  await page.goto('/bookings/b1')
  await expect(page.getByRole('region', { name: /says you agreed that Ravi/ })).toBeVisible()
  await page.getByRole('button', { name: 'Another time with Lakshmi' }).click()
  await page.getByRole('button', { name: /^6:30 PM/ }).click()
  await page.getByRole('button', { name: 'Move to 6:30 PM' }).click()
  await expect(page.getByText(/^Moved to /)).toBeVisible()
  await expect(page.getByRole('region', { name: /says you agreed/ })).toHaveCount(0)
  expect(api.bookings[0]).toMatchObject({ choseWoman: true, salonSaysYes: false })
})

test('piece 3b: nobody who may serve her does the service: the fake refuses as the server does', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.barbers = [{ ...RAVI }, { ...LAKSHMI, off: true }]
  api.bookings.push({ ...api.makeBooking('b1', ['v1'], istInstant(tomorrow(), '11:30')), barber: { id: 'gone', name: 'Meena', photoUrl: null }, requestedBarber: null, choseWoman: true })
  const refused = page.waitForResponse((r) => r.url().includes('/availability') && r.url().includes('moving=b1'))
  await page.goto('/bookings/b1/move')
  expect((await refused).status()).toBe(409)
})

/** Kabir: "from" as large and as strong as the price. It is one run of text with it, on the card and on the salon's page. */
for (const lang of LANGS) {
  test(`${lang}: "from" is as large and strong as its price, at 320 and 360 px, usual and large text, covering nothing`, async ({ page, context, api }) => {
    const from = (JSON.parse(readFileSync(join(process.cwd(), 'src/i18n', lang, 'misc.json'), 'utf8')) as { priceFrom: string }).priceFrom.replace('{price}', '').trim()
    api.salons = [{ ...api.salons[0], priceGroup: 'MID', topServices: [{ name: 'Bridal makeup', pricePaise: 1500000, priceIsFrom: true }] }]
    await signedIn(context, api)
    api.user!.language = lang
    await context.addInitScript((l) => { localStorage.setItem('language', l); localStorage.setItem('language:u1', l) }, lang)
    for (const width of [320, 360]) {
      await page.setViewportSize({ width, height: 700 })
      for (const [path, scope] of [['/', '[data-prices]'], ['/salons/s1', 'main label']] as const) {
        for (const size of ['100%', '130%']) {
          await page.goto(path)
          await expect(page.locator(scope).filter({ hasText: from }).first()).toBeVisible()
          await page.addStyleTag({ content: `html{font-size:${size}}` })
          const faults = await page.evaluate(([sel, word]) => {
            const out: string[] = []
            let seen = 0
            for (const row of document.querySelectorAll(sel)) {
              const walk = document.createTreeWalker(row, NodeFilter.SHOW_TEXT)
              while (walk.nextNode()) {
                const node = walk.currentNode
                const text = node.textContent ?? ''
                if (!text.includes(word) || node.parentElement!.closest('.sr-only')) continue
                seen++
                // The word and the figure in one text: one size, one weight, one colour
                if (!/₹\s?\d/.test(text)) out.push(`"${text}" stands apart from its price`)
                const range = document.createRange()
                range.selectNodeContents(node)
                for (const r of range.getClientRects()) {
                  if (r.right > row.getBoundingClientRect().right + 0.5) out.push(`"${text}" runs out`)
                  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
                  if (hit && !row.contains(hit) && !hit.contains(row) && !hit.closest('footer, nav, header')) out.push(`"${text}" is covered`)
                }
              }
            }
            return seen ? [...new Set(out)] : ['no "from" price shown']
          }, [scope, from])
          expect(faults, `${path} ${width}px ${size}`).toEqual([])
        }
      }
    }
  })
}
