import { expect, signedIn, test } from './helpers'

/**
 * Round 2026-12 (Ananya H1): every sheet scrolls. On a 360x640 phone (the browser bars leave about 560 px) with the phone's
 * text at 130%, a sheet taller than the screen used to run off the top, so its title and first choices could not be seen or
 * tapped. The panel now has a maximum height and scrolls inside itself. Scenario SH1.
 */
for (const lang of ['en', 'te'] as const) {
  test(`${lang}: the Filter sheet's top is visible at 360x560 with text at 130%, and its last button can be scrolled to`, async ({ page, context, api }) => {
    await page.setViewportSize({ width: 360, height: 560 })
    await signedIn(context, api)
    api.cityName = 'Hyderabad'
    await context.addInitScript((l) => {
      localStorage.setItem('language', l)
      document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '130%' })
    }, lang)
    await page.goto('/')
    const dialog = await openFilter(page)
    const top = await dialog.evaluate((el) => el.getBoundingClientRect().top)
    expect(top, 'the sheet starts on the screen').toBeGreaterThanOrEqual(0)
    const heading = dialog.getByRole('heading', { level: 2 })
    await expect(heading).toBeInViewport()
    // It scrolls inside itself when it is taller than the screen, and the last button can be reached
    const box = await dialog.evaluate((el) => ({ h: el.getBoundingClientRect().height, sh: el.scrollHeight, ch: el.clientHeight, oy: getComputedStyle(el).overflowY }))
    expect(box.h).toBeLessThanOrEqual(560)
    expect(box.oy).toBe('auto')
    await dialog.getByRole('button').last().scrollIntoViewIfNeeded()
    await expect(dialog.getByRole('button').last()).toBeInViewport()
  })
}

async function openFilter(page: import('@playwright/test').Page) {
  const btn = page.getByRole('button', { name: /^(Filter|ఫిల్టర్)/ }).first()
  await btn.click()
  return page.getByRole('dialog')
}
