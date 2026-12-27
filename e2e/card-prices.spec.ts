import { expect, signedIn, test } from './helpers'
import type { Page } from '@playwright/test'

/** The price on a salon's card is always whole and nothing stands on it (Ananya's M2): words over words, not only words off the screen. */
const LANGS = ['en', 'hi', 'te', 'ta', 'kn', 'mr']
const LONG = [
  ['Bridal makeup', 1500000, true], ["Women's haircut", 60000, false], ['Haircut', 25000, false], ['Keratin treatment', 9999900, true],
  ['Full body massage, 90 minutes, with steam and a head massage', 1250000, true], ['Eyebrow threading', 5000, false],
] as const
const GROUPS = ['POCKET', 'MID', 'HIGHER']

/** On each card: the first price is on one line and inside the card, and no words of its row lie on other words. */
const faults = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = []
    const cards = [...document.querySelectorAll('#salon-list a[data-salon]')]
    for (const card of cards) {
      const row = card.querySelector('[data-prices]')
      if (!row) { out.push('no prices'); continue }
      const clip = (el: Element | null) => {
        // What is really drawn: cut by any ancestor in the card that hides what runs over
        let box = { left: -1e6, top: -1e6, right: 1e6, bottom: 1e6 }
        for (let e = el; e && e !== card.parentElement; e = e.parentElement) {
          if (getComputedStyle(e).overflow === 'visible') continue
          const r = e.getBoundingClientRect()
          box = { left: Math.max(box.left, r.left), top: Math.max(box.top, r.top), right: Math.min(box.right, r.right), bottom: Math.min(box.bottom, r.bottom) }
        }
        return box
      }
      const drawn: { text: string; owner: Element; left: number; top: number; right: number; bottom: number }[] = []
      const walk = document.createTreeWalker(row, NodeFilter.SHOW_TEXT)
      while (walk.nextNode()) {
        const node = walk.currentNode
        if (!node.textContent?.trim()) continue
        const range = document.createRange()
        range.selectNodeContents(node)
        const c = clip(node.parentElement)
        for (const r of range.getClientRects()) {
          const b = { text: node.textContent, owner: node.parentElement!, left: Math.max(r.left, c.left), top: Math.max(r.top, c.top), right: Math.min(r.right, c.right), bottom: Math.min(r.bottom, c.bottom) }
          if (b.right - b.left > 1 && b.bottom - b.top > 1) drawn.push(b)
        }
      }
      drawn.forEach((a, i) => drawn.slice(i + 1).forEach((b) => {
        const wide = Math.min(a.right, b.right) - Math.max(a.left, b.left)
        const high = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        if (a.owner !== b.owner && wide > 1 && high > 4) out.push(`"${a.text}" and "${b.text}" lie on each other by ${Math.round(wide)} px`)
      }))
      const price = row.querySelector('[data-price]')!
      const p = price.getBoundingClientRect()
      const inside = card.getBoundingClientRect()
      const c = clip(price)
      if (price.getClientRects().length !== 1) out.push(`"${price.textContent}" is broken over lines`)
      if (p.left < inside.left || p.right > inside.right || p.right > c.right + 0.5 || p.bottom > c.bottom + 0.5) out.push(`"${price.textContent}" is cut`)
    }
    return [...new Set(out)]
  })

for (const lang of LANGS) {
  for (const width of [320, 360, 390]) {
    test(`${lang}, ${width} px: the price is whole and nothing lies on it, at the usual text size and at 130%`, async ({ page, context, api }) => {
      await page.setViewportSize({ width, height: 700 })
      api.salons = LONG.flatMap(([name, pricePaise, priceIsFrom], i) => GROUPS.map((priceGroup, g) => ({
        ...api.salons[0], id: `p${i}${g}`, name: `Salon ${i}${g}`, priceGroup, distanceMetres: 100 * (i * 3 + g), distanceKm: 1,
        topServices: [{ name, pricePaise, priceIsFrom }, { name: LONG[(i + 1) % LONG.length][0], pricePaise: LONG[(i + 1) % LONG.length][1], priceIsFrom: LONG[(i + 1) % LONG.length][2] }],
      })))
      await signedIn(context, api)
      api.user!.language = lang
      await context.addInitScript((l) => { localStorage.setItem('language', l); localStorage.setItem('language:u1', l) }, lang)
      await page.goto('/')
      await expect(page.locator('#salon-list a[data-salon]')).toHaveCount(LONG.length * GROUPS.length)
      expect(await faults(page)).toEqual([])
      await page.addStyleTag({ content: 'html{font-size:130%}' })
      expect(await faults(page)).toEqual([])
    })
  }
}

test('a short service keeps the price group beside it, and the second price where it fits', async ({ page, context, api }) => {
  await page.setViewportSize({ width: 390, height: 700 })
  api.salons = [{ ...api.salons[0], priceGroup: 'POCKET', topServices: [{ name: 'Haircut', pricePaise: 25000, priceIsFrom: false }, { name: 'Facial', pricePaise: 90000, priceIsFrom: false }] }]
  await signedIn(context, api)
  await page.goto('/')
  const row = page.locator('[data-prices]')
  await expect(row.locator('[data-price]')).toHaveText('₹250')
  const line = (await row.boundingBox())!.height
  expect(line).toBeLessThan(30)
  await expect(row).toContainText('Facial ₹900')
})
