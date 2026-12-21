import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, signedIn, test } from './helpers'

/**
 * The customer's own birthday on Profile (backend api.md §1.7, GET/PUT/DELETE /me/birthday): optional, day and month
 * only, removable at once (the policy promises it). Scenarios B1–B10.
 */

function text(lang: string, key: string): string {
  const [area, name] = key.split('.')
  return (JSON.parse(readFileSync(join(process.cwd(), 'src/i18n', lang, `${area}.json`), 'utf8')) as Record<string, string>)[name]
}

const birthdayRow = (page: import('@playwright/test').Page) => page.getByRole('group', { name: 'Birthday (month and day, optional)' })

test('add a birthday, change it to 29 Feb, then remove it: each saved on the account at once', async ({ page, context, api }) => {
  await signedIn(context, api)
  await page.goto('/profile')
  const row = birthdayRow(page)
  await expect(row).toContainText('Not added')
  await expect(row).toContainText('Salons you visited in the last 12 months can wish you in the app on the day. Only the owners of salons you booked in the app see it.')
  await row.getByRole('button', { name: 'Add' }).click()
  await expect(page.getByLabel('Month', { exact: true })).toBeFocused()   // the month first
  await page.getByLabel('Month', { exact: true }).selectOption({ label: 'Jul' })
  await page.getByLabel('Day', { exact: true }).selectOption('14')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(row).toContainText('14 Jul')
  await expect(row.getByRole('status')).toHaveText('Birthday saved.')
  await expect(row.getByRole('button', { name: 'Change' })).toBeFocused()
  expect(api.birthday).toEqual({ month: 7, day: 14 })
  expect(api.calls.find((c) => c.method === 'PUT' && c.path === '/api/v1/me/birthday')?.body).toEqual({ month: 7, day: 14 })

  // 29 February: February offers it; a 31 already picked goes when the month has no 31st, and it says so
  await row.getByRole('button', { name: 'Change' }).click()
  await page.getByLabel('Month', { exact: true }).selectOption({ label: 'Jan' })
  await page.getByLabel('Day', { exact: true }).selectOption('31')
  await page.getByLabel('Month', { exact: true }).selectOption({ label: 'Feb' })
  await expect(page.getByLabel('Day', { exact: true })).toHaveValue('')
  await expect(page.getByText('Pick the day again: Feb has 29 days.')).toBeVisible()
  await expect(page.getByLabel('Day', { exact: true }).locator('option')).toHaveCount(30)   // "–" and 1 to 29
  await page.getByLabel('Day', { exact: true }).selectOption('29')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(row).toContainText('29 Feb')
  expect(api.birthday).toEqual({ month: 2, day: 29 })
  // Kept on the account: a reload reads it again
  await page.reload()
  await expect(birthdayRow(page)).toContainText('29 Feb')

  await birthdayRow(page).getByRole('button', { name: 'Remove' }).click()
  await expect(page.getByText('Birthday removed.')).toBeVisible()
  await expect(birthdayRow(page).getByRole('button', { name: 'Add' })).toBeFocused()
  await expect(birthdayRow(page)).toContainText('Not added')
  expect(api.birthday).toBeNull()
  expect(api.calls.some((c) => c.method === 'DELETE' && c.path === '/api/v1/me/birthday')).toBe(true)
})

test('none set: the backend answers an empty 200, and the row says "Not added"', async ({ page, context, api }) => {
  await signedIn(context, api)
  const answer = page.waitForResponse((r) => r.url().endsWith('/api/v1/me/birthday') && r.request().method() === 'GET')
  await page.goto('/profile')
  const r = await answer
  expect(r.status()).toBe(200)
  expect(await r.text()).toBe('')
  await expect(birthdayRow(page)).toContainText('Not added')
})

test('network down: saving or removing says so and keeps what they picked; reading it again offers Try again', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.birthday = { month: 7, day: 14 }
  await page.route('**/api/v1/me/birthday', (r) => (r.request().method() === 'GET' ? r.fallback() : r.abort()))
  await page.goto('/profile')
  const row = birthdayRow(page)
  await row.getByRole('button', { name: 'Change' }).click()
  await page.getByLabel('Day', { exact: true }).selectOption('15')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText("You're offline or the server can't be reached. Try again.")).toBeVisible()
  await expect(page.getByLabel('Day', { exact: true })).toHaveValue('15')   // still picked
  expect(api.birthday).toEqual({ month: 7, day: 14 })
  await page.getByRole('button', { name: 'Cancel' }).click()
  await row.getByRole('button', { name: 'Remove' }).click()
  await expect(page.getByText("You're offline or the server can't be reached. Try again.")).toBeVisible()
  await expect(row).toContainText('14 Jul')   // not removed
  expect(api.birthday).toEqual({ month: 7, day: 14 })

  // The read itself failing: says so, with Try again
  await page.unroute('**/api/v1/me/birthday')
  await page.route('**/api/v1/me/birthday', (r) => r.abort())
  await page.reload()
  await expect(page.getByText(/Couldn't load your birthday\./)).toBeVisible()
  await page.unroute('**/api/v1/me/birthday')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(birthdayRow(page)).toContainText('14 Jul')
})

for (const lang of ['en', 'te', 'hi'] as const) {
  test(`${lang}: the birthday row fits a 360px phone with text at 130%, every button a 48px target`, async ({ page, context, api }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await signedIn(context, api)
    await context.addInitScript((l) => {
      localStorage.setItem('language', l)
      document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '130%' })
    }, lang)
    api.birthday = { month: 9, day: 30 }
    await page.goto('/profile')
    const row = page.getByRole('group', { name: text(lang, 'profile.birthdayLabel') })
    await expect(row).toContainText(text(lang, 'profile.birthdayLine'))
    for (const b of await row.getByRole('button').all()) {
      const box = (await b.boundingBox())!
      expect(box.height).toBeGreaterThanOrEqual(48)
      expect(box.x + box.width).toBeLessThanOrEqual(360)
    }
    await row.getByRole('button', { name: text(lang, 'common.change') }).click()
    for (const s of await page.locator('select').all()) {
      const box = (await s.boundingBox())!
      expect(box.height).toBeGreaterThanOrEqual(48)
      expect(box.x + box.width).toBeLessThanOrEqual(360)
    }
    // Nothing in the birthday's part past the screen (the top bar's own width at 130% is another matter)
    const wide = await row.evaluate((g) => [g, ...g.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > 360.5).map((e) => e.tagName))
    expect(wide).toEqual([])
  })
}

for (const lang of ['ta', 'te'] as const) {
  test(`${lang}: "pick the day again" fits a 360px phone with text at 130%`, async ({ page, context, api }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await signedIn(context, api)
    await context.addInitScript((l) => {
      localStorage.setItem('language', l)
      document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '130%' })
    }, lang)
    await page.goto('/profile')
    const row = page.getByRole('group', { name: text(lang, 'profile.birthdayLabel') })
    await row.getByRole('button', { name: text(lang, 'common.add') }).click()
    const month = row.getByLabel(text(lang, 'profile.birthdayMonth'), { exact: true })
    const day = row.getByLabel(text(lang, 'profile.birthdayDay'), { exact: true })
    await month.selectOption('1')
    await day.selectOption('31')
    await month.selectOption('6')
    await expect(day).toHaveValue('')
    // The note in the language, with June's own short word and 30 days filled in
    const june = (JSON.parse(readFileSync(join(process.cwd(), 'src/i18n', lang, 'misc.json'), 'utf8')) as Record<string, string>).monthShortJun
    const note = row.getByRole('status')
    await expect(note).toHaveText(text(lang, 'profile.birthdayPickDayAgain').replace('{month}', june).replace('{days}', '30'))
    await expect(day).toHaveAccessibleDescription(await note.innerText())
    // It wraps inside the screen: nothing in the row past 360 px, and the note isn't cut
    const wide = await row.evaluate((g) => [g, ...g.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > 360.5).map((e) => e.tagName))
    expect(wide).toEqual([])
    expect(await note.evaluate((p) => p.scrollWidth <= p.clientWidth && p.scrollHeight <= p.clientHeight + 1)).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  })
}

for (const lang of ['en', 'hi', 'te']) {
  test(`the birthday's Add sits on the right of its row, as Change on Name (Ananya's review); 360 px with 130% text in ${lang}`, async ({ page, context, api }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await context.addInitScript((l) => {
      localStorage.setItem('language', l)
      document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '130%' })
    }, lang)
    await signedIn(context, api)
    await page.goto('/profile')
    const row = page.getByRole('group', { name: text(lang, 'profile.birthdayLabel') })
    const add = row.getByRole('button', { name: text(lang, 'common.add') })
    const label = row.getByText(text(lang, 'profile.birthdayLabel'), { exact: true })
    await expect(add).toBeVisible()
    const a = (await add.boundingBox())!
    const l = (await label.boundingBox())!
    // On the right of the label, on its line (not wrapped below it), inside the screen
    expect(a.x).toBeGreaterThan(l.x + l.width - 1)
    expect(a.y).toBeLessThan(l.y + l.height + 24)
    expect(a.x + a.width).toBeLessThanOrEqual(360.5)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  })
}
