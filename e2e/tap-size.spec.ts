import type { Page } from '@playwright/test'
import { addDays, istInstant, todayIst } from './mockApi'
import { expect, signedIn, test } from './helpers'

/** Every button and link that stands alone can be tapped on 48 x 48 px (direction, part 1, rule 7; Ananya's N1). A link inside a sentence may be a line high. */
async function tooSmall(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = []
    for (const el of document.querySelectorAll<HTMLElement>('button, a[href], [role="radio"], [role="switch"], select, input:not([type="checkbox"]), label:has(input[type="checkbox"])')) {
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0 || getComputedStyle(el).visibility === 'hidden' || el.closest('.sr-only,[aria-hidden="true"]')) continue
      // The screen behind an open panel stands back (0.92) and takes no taps; it is measured by itself, at its own size
      if (el.closest('[data-behind]')) continue
      // In a sentence: other words stand beside it in the same paragraph
      const around = el.parentElement
      const inSentence = getComputedStyle(el).display.startsWith('inline') && around !== null && /^(P|SPAN|LI|DIV)$/.test(around.tagName)
        && [...around.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim().length > 1)
      if (inSentence) continue
      if (r.height < 47.5 || r.width < 47.5) out.push(`${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}" ${Math.round(r.width)}x${Math.round(r.height)}`)
    }
    return [...new Set(out)]
  })
}

test('every screen: buttons and links that stand alone are at least 48 px', async ({ page, context, api }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 360, height: 740 })
  await signedIn(context, api)
  api.salons[0].priceGroup = 'MID'
  api.salons[0].womenStaff = true
  api.barbers = [{ id: 'r1', name: 'Ravi', photoUrl: null }, { id: 'r2', name: 'Lakshmi', photoUrl: null, woman: true }]
  api.salonPhone = '9848012345'
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(addDays(todayIst(), 1), '11:30')))
  const done = api.completedVisit()
  const found: Record<string, string[]> = {}
  const look = async (name: string) => {
    await page.waitForTimeout(150)
    const small = await tooSmall(page)
    if (small.length) found[name] = small
  }
  await page.goto('/')
  await expect(page.locator('#salon-list a[data-salon]').first()).toBeVisible()
  await look('Home')
  await page.locator('[data-filter-button]').click()
  await look('Filter')
  await page.keyboard.press('Escape')
  for (const [name, path, there] of [
    ['Salon', '/salons/s1', 'Who works here'], ['Bookings', '/bookings', 'Upcoming'], ['Booking', '/bookings/b1', 'Copy address'], ['Move', '/bookings/b1/move', 'Morning'],
    ['Rating', `/bookings/${done.id}`, 'How was your visit?'], ['Directions', '/bookings/b1/way', 'Copy address'], ['You', '/profile', 'Riya'], ['Places', '/places', 'Find salons near'],
    ['Saved', '/saved', 'No saved salons yet'], ['Messages', '/notifications', 'Messages'], ['Help', '/help', 'Common questions'], ['Contact', '/contact', 'Contact'],
  ] as const) {
    await page.goto(path)
    await expect(page.getByText(there).first()).toBeVisible()
    if (name === 'Rating') await page.getByRole('radio', { name: '2 stars' }).click()
    await look(name)
  }
  await page.goto('/salons/s1')
  await page.getByRole('checkbox', { name: /Haircut/ }).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('button', { name: /^6:30 PM/ }).click()
  await look('Pick a time')
  await page.getByRole('button', { name: /Continue with/ }).click()
  await expect(page.getByRole('button', { name: 'Book now' })).toBeVisible()
  await look('Confirm')
  expect(found).toEqual({})
})
