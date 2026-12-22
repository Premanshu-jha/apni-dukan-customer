import { readFileSync } from 'node:fs'
import type { BrowserContext, Page } from '@playwright/test'
import { expect, signedIn, test } from './helpers'

type Texts = Record<string, string>
const read = (lang: string, area: string) => JSON.parse(readFileSync(`src/i18n/${lang}/${area}.json`, 'utf8')) as Texts

/** A phone 360 px wide in this language, with Android's font size at 130% when `big`. */
async function phone(page: Page, context: BrowserContext, lang: string, big: boolean) {
  await page.setViewportSize({ width: 360, height: 780 })
  await context.addInitScript(
    ({ lang, big }) => {
      localStorage.setItem('language', lang)
      if (big) document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '130%' })
    },
    { lang, big },
  )
}

/** Nothing runs past the phone's right edge, and no element is wider than what holds it. */
async function nothingOverflows(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  const wide = await page.evaluate(() =>
    Array.from(document.querySelectorAll('main *, article *, section *'))
      .filter((el) => (el as HTMLElement).offsetParent !== null && el.scrollWidth - el.clientWidth > 1 && getComputedStyle(el).overflowX === 'visible')
      .map((el) => `${el.tagName} ${(el.textContent ?? '').slice(0, 40)}`),
  )
  expect(wide).toEqual([])
}

for (const lang of ['en', 'te', 'hi']) {
  for (const big of [false, true]) {
    const name = `${lang}${big ? '-130' : ''}`
    test(`the privacy policy in ${lang}${big ? ' at 130% text' : ''}: birthdays, the walk-in section (opened by #walk-in), nothing past the edge at 360 px`, async ({ page, context }) => {
      await phone(page, context, lang, big)
      const privacy = read(lang, 'privacy')
      await page.goto('/privacy')
      await expect(page.getByText(privacy.why2)).toBeVisible()
      await expect(page.getByText(privacy.collectBirthday)).toBeVisible()
      for (const k of ['walkIn1', 'walkIn2', 'walkIn3', 'walkIn4', 'walkInBirthday', 'salonLine', 'keepChat', 'keepDirect']) await expect(page.getByText(privacy[k])).toBeVisible()
      await expect(page.getByText(privacy.walkInAccount.replace('{tab}', read(lang, 'app').tabProfile))).toBeVisible()
      await nothingOverflows(page)
      await page.screenshot({ path: `test-results/policy/customer-privacy-${name}.png`, fullPage: true })

      // The first WhatsApp's link opens the page at the walk-in section
      await page.goto('/privacy#walk-in')
      const heading = page.getByRole('heading', { level: 2, name: privacy.walkInTitle })
      await expect(heading).toBeInViewport()
      await page.screenshot({ path: `test-results/policy/customer-privacy-walk-in-${name}.png` })
    })

    test(`the booking screen in ${lang}${big ? ' at 130% text' : ''}: "The salon sees your name and number." under Pay at the salon`, async ({ page, context, api }) => {
      await phone(page, context, lang, big)
      await signedIn(context, api)
      api.user.language = lang
      const salon = read(lang, 'salon')
      await page.goto('/salons/s1')
      await page.getByRole('checkbox').first().check()
      await page.getByRole('button', { name: salon.pickTime, exact: true }).click()
      // Tomorrow (the second day), then its last free time, then Continue: found by the language's own words
      await page.getByRole('group', { name: salon.dayLabel }).getByRole('button').nth(1).click()
      await page.locator('main section[aria-label] button').last().click()
      const [before, after] = salon.continueWith.split('{time}')
      await page.getByRole('button', { name: new RegExp(`^${before.trim()}.*${after.trim()}$`) }).click()
      const line = page.getByText(salon.salonSeesYou, { exact: true })
      await expect(line).toBeVisible()
      await expect(page.getByText(salon.payAtSalon)).toBeVisible()
      await nothingOverflows(page)
      await page.screenshot({ path: `test-results/policy/customer-booking-${name}.png`, fullPage: true })
    })
  }
}
