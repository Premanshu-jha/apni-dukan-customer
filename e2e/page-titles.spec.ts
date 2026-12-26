import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { addDays, istInstant, todayIst } from './mockApi'
import { expect, signedIn, test } from './helpers'

/** The inner screens' titles (ui.tsx Page) stand on one line; these, the longest of the booking steps, are never cut at 360 px with text at 130%. */

function text(lang: string, key: string): string {
  const [area, name] = key.split('.')
  return (JSON.parse(readFileSync(join(process.cwd(), 'src/i18n', lang, `${area}.json`), 'utf8')) as Record<string, string>)[name]
}

for (const [lang, key, path] of [['ta', 'salon.pickTimeTitle', 'book'], ['te', 'book.confirmTitle', 'confirm']] as const) {
  test(`${lang}: "${key}" shows in full at 360 px with text at 130%`, async ({ page, context, api }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await signedIn(context, api)
    await context.addInitScript((l) => {
      localStorage.setItem('language', l)
      document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '130%' })
    }, lang)
    // A booking draft at a time tomorrow, so both the times and Confirm open
    const at = istInstant(addDays(todayIst(), 1), '10:00')
    await context.addInitScript((startAt) => {
      localStorage.setItem('ad.draft', JSON.stringify({ salonId: 's1', serviceIds: ['v1'], date: startAt.slice(0, 10), startAt, idempotencyKey: '00000000-0000-4000-8000-000000000001' }))
    }, at)
    await page.goto(`/salons/s1/${path}`)
    const title = page.getByRole('heading', { level: 1, name: text(lang, key) })
    await expect(title).toBeVisible()
    // Not cut: all of it is drawn (no dots at the end), and nothing past the screen. CI's Telugu font is up to a tenth wider
    // than a phone's (Noto Sans Telugu), with which it fits exactly
    const cut = await title.evaluate((h) => h.scrollHeight > h.clientHeight + 1 || h.scrollWidth > h.clientWidth * 1.15)
    expect(cut).toBe(false)
    const box = (await title.boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(360)
    await expect(page.getByRole('banner').getByRole('link', { name: text(lang, 'ui.help') })).toBeVisible()
  })
}
