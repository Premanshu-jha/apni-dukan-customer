import { readFileSync } from 'node:fs'
import type { Locator, Page } from '@playwright/test'
import { expect, languageKept, signedIn, test } from './helpers'

/**
 * A sheet opens right under the finger. The second half of a double tap must not answer it: "Cancel booking" tapped twice cancelled at
 * once, and past the free time that counts against the customer. Real touches (page.touchscreen), which don't wait for the sheet as
 * the other tests' taps do (helpers.ts).
 */
const sheet = (page: Page) => page.getByRole('dialog')
const words = (lang: string, key: string) => {
  const [area, name] = key.split('.')
  return (JSON.parse(readFileSync(`src/i18n/${lang}/${area}.json`, 'utf8')) as Record<string, string>)[name]
}
/** Two taps on it, 150 ms apart, with its middle at this height of the screen. The sign lasts under a second: the page notes it. */
async function doubleTap(page: Page, button: Locator, middle: number) {
  await button.evaluate((el, y) => {
    // Room to scroll, so the button can stand anywhere, as on a longer page
    document.body.style.paddingBottom = '100vh'
    const r = el.getBoundingClientRect()
    window.scrollBy(0, r.top + r.height / 2 - y)
    new MutationObserver(() => {
      const lit = document.querySelector('[data-too-soon] [role=dialog]')
      if (lit) document.body.dataset.sawSign = getComputedStyle(lit).outlineStyle
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-too-soon'] })
  }, middle)
  const b = (await button.boundingBox())!
  const [x, y] = [b.x + b.width / 2, b.y + b.height / 2]
  await page.touchscreen.tap(x, y)
  await page.waitForTimeout(150)
  await page.touchscreen.tap(x, y)
}

for (const lang of ['en', 'te', 'ta'] as const)
  for (const size of ['100%', '130%'])
    test(`${lang}, ${size} text: "Cancel booking" tapped twice, wherever it stands: nothing is cancelled, the question stays; then one tap counts`, async ({ page, context, api }) => {
      test.slow()
      await page.setViewportSize({ width: 360, height: 640 })
      await context.addInitScript(([l, s]) => {
        localStorage.setItem('language', l)
        document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = s })
      }, [lang, size] as const)
      await signedIn(context, api)
      // Booked 20 minutes ago, in half an hour: past the free time
      api.bookings.push(api.makeBooking('b1', ['v1'], new Date(Date.now() + 30 * 60_000).toISOString(), new Date(Date.now() - 20 * 60_000).toISOString()))
      const cancels = () => api.calls.filter((c) => c.method === 'POST' && c.path.endsWith('/cancel'))
      const open = page.getByRole('button', { name: words(lang, 'bookings.cancelBooking'), exact: true })
      const signs: (string | null)[] = []
      let stays = 0
      for (const middle of [330, 390, 450, 510, 570, 610]) {
        await page.goto('/bookings/b1')
        await expect(open).toBeVisible()
        await doubleTap(page, open, middle)
        await page.waitForTimeout(600)
        expect(cancels(), `cancelled by the second tap, the button at ${middle}`).toEqual([])
        signs.push(await page.locator('body').getAttribute('data-saw-sign'))
        if (await sheet(page).count()) stays++
      }
      expect(stays).toBe(6)
      expect(signs).toEqual(Array(6).fill('solid'))
      const yes = (await sheet(page).getByRole('button', { name: words(lang, 'bookings.yesCancel') }).boundingBox())!
      await page.touchscreen.tap(yes.x + yes.width / 2, yes.y + yes.height / 2)
      await expect(sheet(page)).toHaveCount(0)
      expect(cancels()).toHaveLength(1)
    })

test('"Sign out on all devices" tapped twice: still signed in, and asked', async ({ page, context, api }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await signedIn(context, api)
  await languageKept(context)
  const open = page.getByRole('button', { name: words('en', 'profile.signOutAll'), exact: true })
  for (const middle of [450, 510, 570]) {
    await page.goto('/profile')
    await expect(open).toBeVisible()
    await doubleTap(page, open, middle)
    await expect(page.locator('body'), `at ${middle}`).toHaveAttribute('data-saw-sign', 'solid')
    await expect(page.locator('[data-opening]')).toHaveCount(0)
    await expect(sheet(page)).toBeVisible()
  }
  expect(api.calls.filter((c) => /logout/.test(c.path))).toEqual([])
})

test('the keyboard and a screen reader (a click without a pointer) count at once', async ({ page, context, api }) => {
  await signedIn(context, api)
  await languageKept(context)
  api.bookings.push(api.makeBooking('b1', ['v1'], new Date(Date.now() + 5 * 3600_000).toISOString()))
  await page.goto('/bookings/b1')
  await page.getByRole('button', { name: 'Cancel booking' }).focus()
  const inTime = await page.evaluate(async () => {
    const button = document.querySelector<HTMLButtonElement>('main button:focus')!
    const opened = () => new Promise<void>((r) => { const look = () => (document.querySelector('[role=dialog]') ? r() : requestAnimationFrame(look)); look() })
    button.click()
    await opened()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await new Promise((r) => setTimeout(r, 30))
    const closed = document.querySelector('[role=dialog]') === null
    button.click()
    await opened()
    const opening = document.querySelector('[data-opening]') !== null
    document.querySelector<HTMLButtonElement>('[role=dialog] button')!.click()
    return { closed, opening }
  })
  expect(inTime).toEqual({ closed: true, opening: true })
  await expect.poll(() => api.bookings[0].status).toBe('CANCELLED_BY_CUSTOMER')
})
