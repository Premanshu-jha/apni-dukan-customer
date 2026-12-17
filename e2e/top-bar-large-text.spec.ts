import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, signedIn, test } from './helpers'

/**
 * The tab screens' top bar (AppHeader: the logo and tagline, the language, Help, the bell, the initial) on a 360px phone
 * with the phone's text at 130%, in all six languages: nothing past the screen, nothing hidden, every control a full
 * tap target. Scenario B10.
 */

function text(lang: string, key: string): string {
  const [area, name] = key.split('.')
  return (JSON.parse(readFileSync(join(process.cwd(), 'src/i18n', lang, `${area}.json`), 'utf8')) as Record<string, string>)[name]
}
const NAMES = { en: 'English', hi: 'हिन्दी', te: 'తెలుగు', mr: 'मराठी', ta: 'தமிழ்', kn: 'ಕನ್ನಡ' } as const

for (const lang of ['en', 'hi', 'te', 'mr', 'ta', 'kn'] as const) for (const width of [360, 390]) {
  test(`${lang}: the top bar fits ${width} px with text at 130% on Home, My bookings and You`, async ({ page, context, api }) => {
    await page.setViewportSize({ width, height: 740 })
    await signedIn(context, api)
    api.user = { ...api.user, name: 'Riya Sharma' }
    await context.addInitScript((l) => {
      localStorage.setItem('language', l)
      document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '130%' })
    }, lang)
    for (const path of ['/', '/bookings', '/profile']) {
      await page.goto(path)
      const bar = page.getByRole('banner')
      await expect(bar.getByRole('button', { name: text(lang, 'language.button').replace('{name}', NAMES[lang]) })).toBeVisible()
      await expect(bar.getByRole('link', { name: text(lang, 'ui.help') })).toBeVisible()
      await expect(bar.getByRole('link', { name: text(lang, 'notifications.messages') })).toBeVisible()
      await expect(bar.locator('a[href="/profile"][aria-hidden="true"]')).toHaveText('R')
      await expect(bar.getByText('Near You. For You.')).toBeVisible()
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('20.8px')
      // Nothing past the screen, and nothing on top of another
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${lang} ${path}`).toBeLessThanOrEqual(width)
      const boxes = await bar.locator('a, button').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => ({ l: r.left, r: r.right, w: r.width, h: r.height })))
      for (const b of boxes) {
        expect(b.r).toBeLessThanOrEqual(width)
        expect(b.h).toBeGreaterThanOrEqual(44)
        expect(b.w).toBeGreaterThanOrEqual(44)
      }
      const sorted = [...boxes].sort((a, b) => a.l - b.l)
      for (let i = 1; i < sorted.length; i++) expect(sorted[i].l).toBeGreaterThanOrEqual(sorted[i - 1].r - 0.5)
      if (process.env.SHOTS && path === '/') await page.screenshot({ path: `/tmp/arnav-bar-${lang}-${width}.png`, clip: { x: 0, y: 0, width, height: 70 } })
    }
  })
}
