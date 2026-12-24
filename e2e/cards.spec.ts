/*
 * The ready-made salon cards, drawn in a real browser on the test page (/cards-test, test builds only).
 * A picture of each design in English and Telugu is kept beside this file. After a wanted change of a drawing:
 * `npx playwright test cards --update-snapshots`, and look at every changed picture before committing it. CI has no
 * Telugu fonts of its own, so it draws Telugu in the bundled ones: make the pictures on a machine like that.
 */
import { expect, test, type Page } from '@playwright/test'

const DESIGNS: [number, string][] = [
  ...['own', 'poster', 'chair', 'arch', 'quiet', 'mirror', 'marigold', 'vanity', 'poles', 'gold'].map((name, i): [number, string] => [i, name]),
  [20, 'salon'],
  [21, 'prices'],
]

test.use({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 1 })

async function open(page: Page, query: string) {
  await page.goto(`/cards-test?${query}`)
  await expect(page.locator('[data-card][data-ready]').first()).toBeVisible()
  await expect(page.locator('[data-card]:not([data-ready])')).toHaveCount(0)
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.images].map((i) => i.decode().catch(() => {})))
  })
}

/** Letters that leave the card or lie on the face area: none may. Measured as drawn, not by their line boxes. */
const misplaced = (page: Page) =>
  page.evaluate(() => {
    const pen = document.createElement('canvas').getContext('2d')!
    return [...document.querySelectorAll('[data-card] svg')].flatMap((svg) => {
      const face = svg.getAttribute('data-face')?.split(' ').map(Number)
      return [...svg.querySelectorAll('text')].flatMap((text) => {
        const style = getComputedStyle(text)
        pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
        pen.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing
        const m = pen.measureText(text.textContent!)
        const x = Number(text.getAttribute('x'))
        const y = Number(text.getAttribute('y'))
        const anchor = text.getAttribute('text-anchor')
        const left = anchor === 'start' ? x : anchor === 'end' ? x - m.width : x - m.width / 2
        const [top, bottom] = [y - m.actualBoundingBoxAscent, y + m.actualBoundingBoxDescent]
        const out = left < -1 || left + m.width > 401 || bottom > 501
        const onFace = face && left < face[0] + face[2] && left + m.width > face[0] && top < face[1] + face[3] - 2 && bottom > face[1]
        return out || onFace ? [`${svg.parentElement!.dataset.card}: ${text.textContent} ${Math.round(left)},${Math.round(top)} to ${Math.round(left + m.width)},${Math.round(bottom)}`] : []
      })
    })
  })

for (const lang of ['en', 'te']) {
  for (const [number, name] of DESIGNS) {
    test(`${name} card in ${lang} looks as designed`, async ({ page }) => {
      await open(page, `design=${number}&lang=${lang}&width=270`)
      await expect(page.locator('[data-card]')).toHaveScreenshot(`${name}-${lang}.png`, { maxDiffPixelRatio: 0.04, threshold: 0.3 })
      expect(await misplaced(page)).toEqual([])
    })
  }
}

for (const name of ['long', 'word', 'telugu', 'tamil', 'hindi', 'kannada']) {
  test(`${name} salon names stay on every card, off the face`, async ({ page }) => {
    await open(page, `name=${name}&lang=${name === 'telugu' ? 'te' : 'en'}&photo=portrait`)
    await expect(page.locator('[data-card]')).toHaveCount(DESIGNS.length)
    expect(await misplaced(page)).toEqual([])
  })
}

for (const photo of ['portrait', 'dark', 'tiny', 'blank', 'none']) {
  test(`a ${photo} photo gives a whole card, marked only when the photo is shown`, async ({ page }) => {
    await open(page, `photo=${photo}&ai=1`)
    expect(await misplaced(page)).toEqual([])
    const shown = photo === 'portrait' || photo === 'dark'
    await expect(page.locator('[data-test-card="1"] [data-card]')).toHaveAttribute('data-card', shown ? 'poster' : 'chair')
    await expect(page.locator('[data-test-card="1"]').getByText('Made with AI')).toHaveCount(shown ? 1 : 0)
    // The owner's own picture is shown whole whatever it is; the drawn card only when there is none
    await expect(page.locator('[data-test-card="0"] [data-card]')).toHaveAttribute('data-card', photo === 'none' ? 'mirror' : 'own')
  })
}

test('words keep their places with the phone’s text set bigger', async ({ page }) => {
  await open(page, 'ai=1&lang=te')
  await page.evaluate(() => (document.documentElement.style.fontSize = '130%'))
  expect(await misplaced(page)).toEqual([])
  const sideways = await page.evaluate(() => document.querySelector('main')!.scrollWidth - document.querySelector('main')!.clientWidth)
  expect(sideways).toBeLessThanOrEqual(0)
})

for (const [shape, design, height] of [
  ['card', 1, 1350],
  ['status', 1, 1920],
  ['status', 4, 1920],
  ['card', 0, 0],
] as const) {
  test(`the ${shape} picture file of design ${design} is made with no internet, 1080 wide`, async ({ page, context }) => {
    await open(page, `design=${design}&lang=te&picture=${shape}&ai=1`)
    await context.setOffline(true)
    await page.getByRole('button', { name: 'Make the picture' }).click()
    const picture = page.locator('img[data-picture]')
    await expect(picture).toBeVisible()
    const [w, h] = await picture.evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight])
    expect(w).toBe(1080)
    if (height) expect(h).toBeGreaterThanOrEqual(height)
  })
}
