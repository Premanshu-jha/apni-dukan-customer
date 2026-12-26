import type { Locator, Page } from '@playwright/test'
import { addDays, istInstant, SERVICES, todayIst } from './mockApi'
import { expect, signedIn, test } from './helpers'

/** How a service's row is drawn, as on the salon's web page: its circle, name, the line under it, and its price. */
async function look(row: Locator, price: string, size = '40px', icon = '22') {
  const css = (l: Locator, ...props: string[]) => l.evaluate((e, p) => p.map((x) => getComputedStyle(e).getPropertyValue(x)), props)
  const circle = row.locator('span:has(> svg[data-icon])')
  expect(await css(circle, 'width', 'height', 'background-color', 'color')).toEqual([size, size, 'rgb(255, 226, 194)', 'rgb(10, 31, 68)'])
  expect(parseFloat((await css(circle, 'border-top-left-radius'))[0])).toBeGreaterThanOrEqual(parseFloat(size) / 2)
  await expect(circle.locator('svg')).toHaveAttribute('width', icon)
  const text = circle.locator('xpath=following::span[1]')
  expect(await css(text.locator('> span').nth(0), 'font-weight', 'color')).toEqual(['600', 'rgb(238, 243, 255)'])
  expect(await css(text.locator('> span').nth(1), 'font-weight', 'font-size', 'color')).toEqual(['400', '13px', 'rgb(169, 185, 218)'])
  expect(await css(row.getByText(price, { exact: true }).first(), 'font-weight', 'color')).toEqual(['700', 'rgb(238, 243, 255)'])
}

/** The box to tick a service: 24 px, 6 px corners; navy with a clear edge, or the brand's blue with a navy tick. */
async function box(b: Locator, ticked: boolean) {
  await expect(b).toHaveCSS('width', '24px')
  await expect(b).toHaveCSS('height', '24px')
  await expect(b).toHaveCSS('border-top-left-radius', '6px')
  await expect(b).toHaveCSS('border-top-width', '2px')
  await expect(b).toHaveCSS('background-color', ticked ? 'rgb(61, 155, 255)' : 'rgb(10, 31, 68)')
  await expect(b).toHaveCSS('border-top-color', ticked ? 'rgb(61, 155, 255)' : 'rgb(169, 185, 218)')
  const mark = await b.evaluate((e) => { const c = getComputedStyle(e, '::before'); return [c.content, c.backgroundColor] })
  if (ticked) expect(mark).toEqual(['""', 'rgb(10, 31, 68)'])
  else expect(mark[0]).toBe('none')
}

/** A picked row: the brand's edge, 2 px, and a light blue fill. */
async function pickedRow(row: Locator) {
  await expect(row).toHaveCSS('border-top-color', 'rgb(61, 155, 255)')
  await expect(row).toHaveCSS('border-top-width', '2px')
  expect(await row.evaluate((e) => { const c = document.createElement('canvas').getContext('2d')!; c.fillStyle = getComputedStyle(e).backgroundColor; c.fillRect(0, 0, 1, 1); return Math.round((c.getImageData(0, 0, 1, 1).data[3] / 255) * 100) })).toBe(20)
}

/** A row that can't be picked now: quiet, its name and price grey (4.5:1), its picture not cream. */
async function quietRow(row: Locator, name: string) {
  await expect(row.locator('span:has(> svg[data-icon])')).toHaveCSS('background-color', 'rgb(21, 48, 95)')
  await expect(row.getByText(name, { exact: true })).toHaveCSS('color', 'rgb(169, 185, 218)')
  await expect(row).toHaveCSS('opacity', '1')
  await expect(row.getByRole('checkbox')).toBeDisabled()
}

/** Every word of the service names on one line, and nothing wider than the phone. */
async function wordsWhole(page: Page, spacing = '0') {
  // Wider letters stand for a phone with a wider font
  await page.evaluate((s) => { document.body.style.letterSpacing = s }, spacing)
  const broken = await page.locator('span:has(> svg[data-icon]) + span > span:first-child').evaluateAll((names) =>
    names.flatMap((n) => {
      const text = n.firstChild as Text
      return [...text.data.matchAll(/\S+/g)].filter((m) => {
        const r = document.createRange()
        r.setStart(text, m.index)
        r.setEnd(text, m.index + m[0].length)
        return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1
      }).map((m) => m[0])
    }))
  expect(broken).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
}

test('every service shows its picture, on the salon page and when confirming', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/salons/s1')
  const row = (name: string) => page.locator('label', { hasText: name })
  await expect(row('Haircut').locator('svg[data-icon="HAIRCUT"]')).toBeVisible()   // the owner's choice
  await expect(row('Beard trim').locator('svg[data-icon="BEARD"]')).toBeVisible()   // none saved: the one its name fits
  await expect(row('Hair colour').locator('svg[data-icon="HAIR_COLOUR"]')).toBeVisible()
  await expect(row('Haircut').locator('svg')).toHaveAttribute('aria-hidden', 'true')   // the name says it

  await page.getByLabel(/Haircut/).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  await page.getByRole('button', { name: /^11:30 AM to / }).click()
  await page.getByRole('button', { name: /Continue with/ }).click()
  await expect(page.locator('li', { hasText: 'Haircut' }).locator('svg[data-icon="HAIRCUT"]')).toBeVisible()
})

test('the second set: a picture the owner picked from it is drawn (a trim is a clipper, not the beard)', async ({ page, context, api }) => {
  const trim = SERVICES.find((s) => s.id === 'v2') as { icon?: string | null }
  trim.icon = 'TRIM'
  try {
    await signedIn(context, api)
    await page.goto('/salons/s1')
    await expect(page.locator('label', { hasText: 'Beard trim' }).locator('svg[data-icon="TRIM"]')).toBeVisible()
  } finally {
    trim.icon = undefined
  }
})

test("a service looks as on the salon's web page: a navy picture on a round cream background, a bold name, minutes under it, a bold price", async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/salons/s1')
  const row = (name: string) => page.locator('label', { hasText: name })
  await look(row('Haircut'), '₹200')
  // Picked: the row changes (its edge and fill), its picture and words don't
  await page.getByLabel(/Beard trim/).check()
  await look(row('Beard trim'), '₹100')
  await expect(row('Beard trim')).toHaveClass(/border-brand/)
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  await page.getByRole('button', { name: /^11:30 AM to / }).click()
  await page.getByRole('button', { name: /Continue with/ }).click()
  await look(page.locator('li', { hasText: 'Beard trim' }), '₹100')
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(addDays(todayIst(), 2), '10:00')))
  await page.goto('/bookings/b1')
  await look(page.locator('li', { hasText: 'Haircut' }), '₹200')
})

test("an offer's price on its line is the light orange and bold, the old one struck and quiet", async ({ page, context, api }) => {
  await signedIn(context, api)
  const day = addDays(todayIst(), 1)
  api.offers = [{ id: 'of1', percentOff: 25, allServices: false, serviceIds: ['v1'], startsOn: day, endsOn: day, from: '13:00', until: '16:00' }]
  api.lowest = { v1: { paise: 18000 } }
  await page.goto('/salons/s1')
  const now = page.locator('label', { hasText: 'Haircut' }).getByText('₹150', { exact: true })
  await expect(now).toHaveCSS('color', 'rgb(255, 190, 123)')
  await expect(now).toHaveCSS('font-weight', '700')
  await expect(page.locator('label', { hasText: 'Haircut' }).locator('s')).toHaveCSS('color', 'rgb(169, 185, 218)')
})

for (const lang of ['en', 'te', 'ta'])
  test(`a long service name with a "from" price at 360 px: no word broken, nothing off the screen (${lang})`, async ({ page, context, api }) => {
    ;(SERVICES as unknown[]).push({ id: 'v4', name: 'Hair straightening', durationMinutes: 150, pricePaise: 350000, priceIsFrom: true })
    try {
      await page.setViewportSize({ width: 360, height: 740 })
      await signedIn(context, api)
      await context.addInitScript((l) => localStorage.setItem('language', l), lang)
      await page.goto('/salons/s1')
      await expect(page.locator('label svg[data-icon]')).toHaveCount(4)
      await wordsWhole(page)
      await wordsWhole(page, '0.08em')
      api.bookings.push(api.makeBooking('b1', ['v1', 'v4'], istInstant(addDays(todayIst(), 2), '10:00')))
      await page.goto('/bookings/b1')
      await expect(page.locator('li svg[data-icon]')).toHaveCount(2)
      await wordsWhole(page)
      await wordsWhole(page, '0.08em')
    } finally {
      SERVICES.splice(3)
    }
  })

test('a service named with one very long word stays on the screen at 360 px, its price too', async ({ page, context, api }) => {
  ;(SERVICES as unknown[]).push({ id: 'v4', name: 'Straighteningandsmootheningtreatment', durationMinutes: 150, pricePaise: 350000, priceIsFrom: true })
  try {
    await page.setViewportSize({ width: 360, height: 740 })
    await signedIn(context, api)
    await page.goto('/salons/s1')
    const row = page.locator('label', { hasText: 'Straighteningand' })
    await expect(row.getByText('from ₹3,500')).toBeVisible()
    const inside = await row.evaluate((r) => [...r.querySelectorAll('span')].every((x) => x.getBoundingClientRect().right <= r.getBoundingClientRect().right))
    expect(inside).toBe(true)
  } finally {
    SERVICES.splice(3)
  }
})

test('ticking a service: our own box, the picked row in the brand blue without moving, the keyboard as always', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/salons/s1')
  const row = page.locator('label', { hasText: 'Beard trim' })
  const tick = row.getByRole('checkbox')
  await box(tick, false)
  const before = await row.boundingBox()
  await tick.focus()
  await page.keyboard.press('Space')
  await expect(tick).toBeChecked()
  await expect(tick).toHaveCSS('outline-style', 'solid')
  await box(tick, true)
  await pickedRow(row)
  const after = await row.boundingBox()
  for (const side of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(after![side] - before![side]), side).toBeLessThan(0.5)
  await page.keyboard.press('Space')
  await box(tick, false)
  // In forced colours the phone draws its own box
  await page.emulateMedia({ forcedColors: 'active' })
  await expect(tick).toHaveCSS('appearance', 'auto')
})

test('10 services picked: the rest are quiet and can\'t be ticked until one is taken off', async ({ page, context, api }) => {
  const many = Array.from({ length: 9 }, (_, i) => ({ id: `m${i}`, name: `Facial ${i + 1}`, durationMinutes: 10, pricePaise: 10000, priceIsFrom: false }))
  ;(SERVICES as unknown[]).push(...many)
  try {
    await signedIn(context, api)
    await page.goto('/salons/s1')
    // A long list starts with its first services
    await page.getByRole('button', { name: /^See all \d+ services/ }).click()
    for (const m of many) await page.getByRole('checkbox', { name: m.name }).check()
    await page.getByRole('checkbox', { name: 'Haircut' }).check()
    const rest = page.locator('label', { hasText: 'Hair colour' })
    await quietRow(rest, 'Hair colour')
    await expect(rest.getByText('from ₹800')).toHaveCSS('color', 'rgb(169, 185, 218)')
    await page.getByRole('checkbox', { name: 'Haircut' }).uncheck()
    await expect(rest.getByRole('checkbox')).toBeEnabled()
    await look(rest, 'from ₹800')
  } finally {
    SERVICES.splice(3)
  }
})

for (const [lang, tomorrow] of [['te', 'రేపు'], ['ta', 'நாளை']])
  test(`an offer's old and new price stand on one line at 360 px, on the salon page and Confirm; the total ends at the right (${lang})`, async ({ page, context, api }) => {
    ;(SERVICES as unknown[]).push({ id: 'v4', name: 'Hair straightening', durationMinutes: 150, pricePaise: 350000, priceIsFrom: true })
    try {
      await page.setViewportSize({ width: 360, height: 740 })
      await signedIn(context, api)
      await context.addInitScript((l) => localStorage.setItem('language', l), lang)
      const day = addDays(todayIst(), 1)
      api.offers = [{ id: 'of1', percentOff: 25, allServices: false, serviceIds: ['v1'], startsOn: day, endsOn: day, from: '13:00', until: '16:00' }]
      api.lowest = { v1: { paise: 18000 } }
      await page.goto('/salons/s1')
      const pair = page.locator('label span[aria-hidden]:has(> s)')
      const together = (l: Locator) => l.evaluate((e) => Math.abs(e.querySelector('s')!.getBoundingClientRect().bottom - e.querySelector('s + span')!.getBoundingClientRect().bottom) < 6)
      await expect(pair).toHaveCount(1)
      expect(await together(pair)).toBe(true)
      await page.locator('label input').nth(0).check()
      await page.locator('label input').nth(3).check()
      await page.locator('button.bg-action').last().click()
      await page.getByRole('button', { name: tomorrow }).click()
      await page.locator('button', { hasText: /^1:00\sPM/ }).first().click()
      await page.locator('button.bg-action').last().click()
      const total = page.locator('div.font-bold.justify-between > span').last()
      await expect(total).toBeVisible()
      await expect(total).toHaveCSS('text-align', 'right')
      expect(await together(page.locator('li span[aria-hidden]:has(> s)').first())).toBe(true)
    } finally {
      SERVICES.splice(3)
    }
  })

for (const [lang, tomorrow] of [['en', 'Tomorrow'], ['hi', 'कल'], ['te', 'రేపు'], ['ta', 'நாளை'], ['kn', 'ನಾಳೆ'], ['mr', 'उद्या']])
  test(`a long name beside an offer's two prices, at 360 px: nothing is printed over it, on Confirm and on a booking (${lang})`, async ({ page, context, api }) => {
    const LONG = 'Hair straightening with keratin'
    ;(SERVICES as unknown[]).push({ id: 'v4', name: LONG, durationMinutes: 150, pricePaise: 450000, priceIsFrom: true }, { id: 'v5', name: 'Straighteningandsmootheningtreatment', durationMinutes: 30, pricePaise: 450000, priceIsFrom: true })
    // Where the words of each service's name and minutes stand, and its prices: never over each other, never past the card
    const clear = () => page.locator('li:has(svg[data-icon])').evaluateAll((rows) => rows.map((li) => {
      const card = li.getBoundingClientRect()
      const boxes = (root: Element) => {
        const found: DOMRect[] = []
        const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
        while (walk.nextNode()) {
          if (walk.currentNode.parentElement!.closest('.sr-only')) continue
          const r = document.createRange()
          r.selectNodeContents(walk.currentNode)
          found.push(...r.getClientRects())
        }
        return found
      }
      const text = boxes(li.querySelector('span:has(> svg[data-icon]) + span')!)
      const price = boxes(li.querySelector('.ml-auto')!)
      const over = text.some((a) => price.some((b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1))
      return { texts: text.length > 1 && price.length > 0, over, past: [...text, ...price].some((b) => b.right > card.right + 1) }
    }))
    const good = { texts: true, over: false, past: false }
    try {
      await page.setViewportSize({ width: 360, height: 740 })
      await signedIn(context, api)
      await context.addInitScript((l) => localStorage.setItem('language', l), lang)
      const day = addDays(todayIst(), 1)
      api.offers = [{ id: 'of1', percentOff: 20, allServices: false, serviceIds: ['v1', 'v4', 'v5'], startsOn: day, endsOn: day, from: '13:00', until: '16:00' }]
      await page.goto('/salons/s1')
      for (const n of [0, 3, 4]) await page.locator('label input').nth(n).check()
      await page.locator('button.bg-action').last().click()
      await page.getByRole('button', { name: tomorrow }).click()
      await page.locator('button', { hasText: /^1:00\sPM/ }).first().click()
      await page.locator('button.bg-action').last().click()
      await expect(page.locator('li s')).toHaveCount(3)
      expect(await clear()).toEqual([good, good, good])
      // A phone with wider letters
      await page.evaluate(() => { document.body.style.letterSpacing = '0.08em' })
      expect(await clear()).toEqual([good, good, good])
      // A booking at the loyalty reward's price shows two prices too
      const b = api.makeBooking('b1', ['v1', 'v4', 'v5'], istInstant(addDays(todayIst(), 2), '10:00'))
      api.bookings.push({ ...b, services: b.services.map((x) => ({ ...x, listPricePaise: x.pricePaise, pricePaise: x.pricePaise / 2, pricedAs: 'LOYALTY', loyaltyPercent: 50 })) } as never)
      await page.goto('/bookings/b1')
      await expect(page.locator('li s')).toHaveCount(3)
      expect(await clear()).toEqual([good, good, good])
    } finally {
      SERVICES.splice(3)
    }
  })
