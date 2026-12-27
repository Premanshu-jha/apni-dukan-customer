import type { Page } from '@playwright/test'
import { API, SERVICES, addDays, istInstant, todayIst, type MockApi, type MockBarber } from './mockApi'
import { expect, signedIn, test } from './helpers'

/** A photo of one colour (a data: address; the tests are about the screen, not the picture). */
const photo = (fill: string, w = 600, h = 600) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${fill}"/></svg>`)}`
const LAKSHMI: MockBarber = { id: 'r2', name: 'Lakshmi', photoUrl: photo('#a33'), does: ['v1', 'v3'], bestAt: ['v3'], woman: true }
const FATIMA: MockBarber = { id: 'r3', name: 'Fatima', photoUrl: photo('#3a3'), does: ['v1', 'v3'], woman: true }
const RAVI: MockBarber = { id: 'r1', name: 'Ravi', photoUrl: photo('#335'), bestAt: ['v2', 'v1'] }
const copy = (...b: MockBarber[]) => b.map((x) => ({ ...x }))
const work = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `w${i + 1}`, url: photo(`hsl(${i * 30} 60% 40%)`), smallUrl: photo(`hsl(${i * 30} 60% 40%)`), serviceName: SERVICES[i % 3].name as string | null }))

/** A salon that told us everything. */
function told(api: MockApi) {
  api.barbers = copy(RAVI, LAKSHMI)
  api.says = { readyLine: 'ready2', ownWords: null }
  api.knownFor = ['v3', 'v2']
  api.goodToKnow = ['AC', 'WOMEN_ROOM', 'NO_STEPS']
  api.landmark = 'Opposite the water tank, above the medical shop'
  api.salonPhone = '9848012345'
  api.workPhotos = work(12)
}
const says = (page: Page) => page.getByRole('region', { name: 'The salon says' })
const reports = (api: MockApi) => api.calls.filter((c) => c.path.endsWith('/reports')).map((c) => ({ path: c.path, body: c.body }))
/** How much wider than the screen the page is. */
const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

test('the salon’s profile: what it says, known for, good to know, people, work, landmark and number, in this order', async ({ page, context, api }) => {
  await signedIn(context, api)
  told(api)
  await page.goto('/salons/s1')
  await expect(page.getByRole('button', { name: 'Women staff' })).toBeVisible()
  await expect(says(page)).toContainText('We tell you the price before we begin.')
  await expect(says(page).getByRole('list', { name: 'Known for' }).getByRole('button')).toHaveText(['Hair colour', 'Beard trim'])
  // In our order, and "women staff" isn't said twice
  await expect(says(page).getByRole('list', { name: 'Good to know' }).getByRole('listitem')).toHaveText(['Separate room for women', 'AC', 'No steps at the door'])
  await expect(page.getByRole('group', { name: 'Who works here' }).getByRole('button')).toHaveText([/^Ravi/, /^LakshmiWomanBest at Hair colour/])
  await expect(page.getByText('Opposite the water tank, above the medical shop')).toBeVisible()
  await expect(page.getByText('+91 98480 12345')).toBeVisible()
  // The number is text: nothing calls and nothing opens WhatsApp
  await expect(page.locator('a[href^="tel:"], a[href*="wa.me"], a[href*="whatsapp"]')).toHaveCount(0)
  await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText(['Shine Unisex Salon', 'Services', 'The salon says', 'Who works here', 'Our work', 'Opening hours', 'Address and phone', 'Questions or a complaint about this salon?'])
  // What it is known for stands first in the price list too
  await expect(page.getByRole('main').getByRole('checkbox').first()).toHaveAccessibleName(/Hair colour/)
})

test('a tap on "Known for" ticks it once and goes to the services', async ({ page, context, api }) => {
  await signedIn(context, api)
  told(api)
  await page.goto('/salons/s1')
  const tile = says(page).getByRole('button', { name: 'Beard trim' })
  await tile.click()
  await expect(page.getByRole('checkbox', { name: /Beard trim/ })).toBeChecked()
  await expect(page.getByRole('heading', { name: 'Services', exact: true })).toBeInViewport()
  await tile.click()
  await expect(page.getByRole('checkbox', { name: /Beard trim/ })).toBeChecked()   // a second tap never takes it off
})

test('the owner’s own words as typed; a part it didn’t tell isn’t there', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.says = { readyLine: null, ownWords: 'పెళ్లిళ్లకు మేమే. Since 1998.' }
  await page.goto('/salons/s1')
  await expect(says(page)).toContainText('పెళ్లిళ్లకు మేమే. Since 1998.')
  await expect(page.getByText('Known for')).toHaveCount(0)
  await expect(page.getByText('Good to know')).toHaveCount(0)
})

test('a salon that told nothing is a whole page, with nothing missing said', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.facesLeft = false
  await page.goto('/salons/s1')
  await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText(['Shine Unisex Salon', 'Services', 'Opening hours', 'Address and phone', 'Questions or a complaint about this salon?'])
  await expect(page.getByRole('button', { name: 'Women staff' })).toHaveCount(0)
  await expect(page.getByText("Salon's number")).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Copy address' })).toBeVisible()
  await expect(page.getByRole('main')).not.toContainText(/not added|nothing yet|undefined|null/i)
})

test('no number for customers: the page says it takes no online bookings, everything else stays to read, and nobody can be booked', async ({ page, context, api }) => {
  await signedIn(context, api)
  told(api)
  api.salonPhone = null
  api.notTakingBookings = true
  await page.goto('/salons/s1')
  await expect(page.getByText("This salon isn't taking online bookings right now.", { exact: false })).toBeVisible()
  await expect(page.getByText('Not taking online bookings right now')).toBeVisible()
  await expect(says(page)).toBeVisible()
  await expect(page.getByText("Salon's number")).toHaveCount(0)
  await page.getByRole('group', { name: 'Who works here' }).getByRole('button', { name: /^Ravi/ }).click()
  await expect(page.getByRole('dialog', { name: 'Ravi' }).getByRole('button', { name: 'Close' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Book with Ravi' })).toHaveCount(0)
})

test('"Women staff": what it means, and "Is this wrong?" goes to the chat with the salon named', async ({ page, context, api }) => {
  await signedIn(context, api)
  told(api)
  await page.goto('/salons/s1')
  await page.getByRole('button', { name: 'Women staff' }).click()
  const sheet = page.getByRole('dialog', { name: 'Women staff' })
  await expect(sheet).toContainText('A woman can serve you. The salon told us this.')
  await sheet.getByRole('link', { name: 'Is this wrong? Tell us' }).click()
  await expect(page).toHaveURL(/\/help\/chat/)
  await expect(page.getByRole('textbox')).toHaveValue(/^About women staff at Shine Unisex Salon:/)
})

test('"Book with Ravi": he is chosen, the services come next, and he is still chosen where the times are', async ({ page, context, api }) => {
  await signedIn(context, api)
  told(api)
  await page.goto('/salons/s1')
  const people = page.getByRole('group', { name: 'Who works here' })
  await people.getByRole('button', { name: /^Ravi/ }).click()
  await page.getByRole('button', { name: 'Book with Ravi' }).click()
  await expect(page.getByRole('heading', { name: 'Services', exact: true })).toBeInViewport()
  await expect(people.getByRole('button', { name: /^Ravi/ })).toHaveAttribute('aria-current', 'true')
  await page.getByRole('checkbox', { name: /Haircut/ }).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await expect(who(page).getByRole('button', { name: /^Ravi/ })).toHaveAttribute('aria-pressed', 'true')
})

test('chosen on the salon’s page and doesn’t do the service: said, never booked with somebody else in silence', async ({ page, context, api }) => {
  await signedIn(context, api)
  told(api)
  api.barbers = copy(RAVI, LAKSHMI, { id: 'r4', name: 'Imran', photoUrl: null })
  await page.goto('/salons/s1')
  await page.getByRole('group', { name: 'Who works here' }).getByRole('button', { name: /^Lakshmi/ }).click()
  await page.getByRole('button', { name: 'Book with Lakshmi' }).click()
  await page.getByRole('checkbox', { name: /Beard trim/ }).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await expect(page.getByText("Lakshmi doesn't do all of these services. We chose 'Anyone' for you.")).toBeVisible()
})

test('seven people: "See all 7" has them all, and one opened from there can be booked', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.barbers = Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `Person ${i + 1}`, photoUrl: null }))
  await page.goto('/salons/s1')
  await page.getByRole('button', { name: 'See all 7' }).click()
  const all = page.getByRole('dialog', { name: 'Who works here' })
  await expect(all.getByRole('button', { name: /^Person/ })).toHaveCount(7)
  await all.getByRole('button', { name: /^Person 7/ }).click()
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Book with Person 7' })).toBeVisible()
})

test('six work photos, then all twelve; Back closes the large one, then all of them, then leaves the salon where it was', async ({ page, context, api }) => {
  await signedIn(context, api)
  told(api)
  await page.goto('/')
  await page.locator('#salon-list').getByRole('link', { name: /Shine Unisex Salon/ }).click()
  const some = page.getByRole('region', { name: 'Our work' })
  await expect(some.getByRole('listitem')).toHaveCount(6)
  await some.getByRole('button', { name: 'See all 12 photos' }).click()
  const all = page.getByRole('dialog', { name: 'Our work' })
  await expect(all.getByRole('listitem')).toHaveCount(12)
  const place = await page.evaluate(() => window.scrollY)
  await all.getByRole('button', { name: 'Hair colour, photo 12 of 12' }).click()
  await expect(page.getByRole('dialog', { name: 'Photo 12 of 12' })).toContainText('Hair colour')
  await page.goBack()
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await expect(all.getByRole('button', { name: 'Hair colour, photo 12 of 12' })).toBeFocused()
  await page.goBack()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await page.evaluate(() => window.scrollY)).toBe(place)
  await page.goBack()
  await expect(page).toHaveURL(/\/$/)
})

test('exactly six photos: no "See all"; one whose service is gone has no name', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.workPhotos = work(6)
  api.workPhotos[0].serviceName = null
  await page.goto('/salons/s1')
  const section = page.getByRole('region', { name: 'Our work' })
  await expect(section.getByRole('listitem')).toHaveCount(6)
  await expect(section.getByRole('button', { name: /See all/ })).toHaveCount(0)
  await section.getByRole('button', { name: 'Photo 1 of 6' }).click()
  await expect(page.getByRole('dialog', { name: 'Photo 1 of 6' })).toContainText('Shine Unisex Salon')
})

/** Opens the second work photo's "What's wrong?". */
async function whatsWrong(page: Page) {
  await page.goto('/salons/s1')
  await page.getByRole('region', { name: 'Our work' }).getByRole('button', { name: /photo 2 of/ }).click()
  await page.getByRole('button', { name: 'Something wrong with this photo?' }).click()
  return page.getByRole('dialog', { name: "What's wrong?" })
}

test('"This is me": hidden at once, only that photo, and the page is where it was', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.workPhotos = work(3)
  const sheet = await whatsWrong(page)
  await expect(sheet.getByRole('heading', { name: "What's wrong?" })).toBeFocused()
  await expect(sheet.getByRole('button', { name: 'Send' })).toBeDisabled()
  await sheet.getByRole('radio', { name: 'This is me' }).click()
  await sheet.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByText("Thank you. We've hidden this photo. Our team will look within one working day.")).toBeVisible()
  expect(reports(api)).toEqual([{ path: '/api/v1/salons/s1/work-photos/w2/reports', body: { reason: 'ME' } }])
  // The large photo behind the sheet is gone too, not another one in its place
  await expect(page.locator('[aria-labelledby="photo-title"] img')).toHaveCount(0)
  await page.getByRole('dialog', { name: 'Something wrong with this photo?' }).getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const section = page.getByRole('region', { name: 'Our work' })
  await expect(section.getByRole('listitem')).toHaveCount(2)
  await expect(section.getByRole('heading', { name: 'Our work' })).toBeFocused()
  await expect(page).toHaveURL(/\/salons\/s1$/)
  await page.reload()
  await expect(section.getByRole('listitem')).toHaveCount(2)
})

test('"Not the salon’s work": our team looks, the photo stays; told again: already; something worse: hidden', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.workPhotos = work(3)
  const sheet = await whatsWrong(page)
  const send = async (what: string) => {
    await sheet.getByRole('radio', { name: what }).click()
    await sheet.getByRole('button', { name: 'Send' }).click()
  }
  const again = async () => {
    await page.getByRole('dialog', { name: 'Something wrong with this photo?' }).getByRole('button', { name: 'Close' }).click()
    await expect(page.getByRole('button', { name: 'Something wrong with this photo?' })).toBeFocused()
    await page.keyboard.press('Enter')
  }
  await send("This isn't the salon's work")
  await expect(page.getByText('Thank you. Our team will look at it.')).toBeVisible()
  await again()
  await send("This isn't the salon's work")
  await expect(page.getByText("You already told us. We're looking at it.")).toBeVisible()
  await again()
  await send('It shows nudity, or a face or body faked by computer')
  await expect(page.getByText("Thank you. We've hidden this photo.", { exact: false })).toBeVisible()
})

test('after a false report "This is me" waits for our team, as the server answers; the app decides nothing', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.workPhotos = work(3)
  api.falseReportBefore = true
  const sheet = await whatsWrong(page)
  await sheet.getByRole('radio', { name: 'This is me' }).click()
  await sheet.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByText('Thank you. Our team will look at it.')).toBeVisible()
})

test('a report without internet: said, the choice stays, and Send works once it is back; Escape sends nothing', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.workPhotos = work(3)
  const sheet = await whatsWrong(page)
  const under18 = sheet.getByRole('radio', { name: 'Someone in it is under 18' })
  await under18.click()
  const noNet = `${API}/api/v1/salons/s1/work-photos/**`
  await context.route(noNet, (route) => route.abort())
  await sheet.getByRole('button', { name: 'Send' }).click()
  await expect(sheet.getByText('Not sent. Try again.')).toBeVisible()
  await expect(under18).toHaveAttribute('aria-checked', 'true')
  await context.unroute(noNet)
  await sheet.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByText("We've hidden this photo.", { exact: false })).toBeVisible()
})

test('Escape (the phone’s Back in the app) closes the sheet, then the photo, and nothing is sent', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.workPhotos = work(3)
  const sheet = await whatsWrong(page)
  await sheet.getByRole('radio', { name: 'This is me' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await expect(page.getByRole('dialog', { name: 'Photo 2 of 3' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page).toHaveURL(/\/salons\/s1$/)
  expect(reports(api)).toEqual([])
})

test('ten reports today: the chat for the rest; a photo gone meanwhile: said, and it leaves the page', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.workPhotos = work(3)
  api.photoReportsLeft = 0
  const sheet = await whatsWrong(page)
  await sheet.getByRole('radio', { name: 'Something else' }).click()
  await sheet.getByRole('button', { name: 'Send' }).click()
  await expect(sheet.getByText("You've told us about many photos today. Tell us the rest in a chat.")).toBeVisible()
  await expect(sheet.getByRole('link', { name: 'Tell us in a chat' })).toHaveAttribute('href', /help\/chat/)
  await expect(sheet.getByRole('button', { name: 'Send' })).toHaveCount(0)
  await page.keyboard.press('Escape')

  api.photoReportsLeft = 10
  api.workPhotos = api.workPhotos.filter((p) => p.id !== 'w2')
  await page.getByRole('button', { name: 'Something wrong with this photo?' }).click()
  await sheet.getByRole('radio', { name: 'Something else' }).click()
  await sheet.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByText("This photo isn't on the page any more.")).toBeVisible()
  await page.getByRole('dialog', { name: 'Something wrong with this photo?' }).getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('region', { name: 'Our work' }).getByRole('listitem')).toHaveCount(2)
})

test('the next free time stands on the page also for somebody who came by a link; not while no bookings are taken', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salons[0].load = { date: todayIst(), level: 'MANY', nextFree: istInstant(todayIst(), '15:45'), nextFreeTime: '15:45' }
  await page.goto('/salons/s1')
  await expect(page.getByText('Next free: 3:45 PM')).toBeVisible()
  api.notTakingBookings = true
  await page.reload()
  await expect(page.getByText('Not taking online bookings right now')).toBeVisible()
  await expect(page.getByText('Next free', { exact: false })).toHaveCount(0)
})

test('an old address of a work photo that is gone opens the salon’s page', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.workPhotos = work(2)
  await page.goto('/salons/s1?work=w9')
  await expect(page.getByRole('region', { name: 'Our work' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page).toHaveURL(/\/salons\/s1$/)
})

for (const lang of ['en', 'te', 'ta', 'hi', 'kn', 'mr'] as const) {
  test(`long names, 360 px and 130% text in ${lang}: nothing runs off the page or is cut in the profile`, async ({ page, context, api }) => {
    await page.setViewportSize({ width: 360, height: 720 })
    await context.addInitScript((l) => localStorage.setItem('language', l), lang)
    await signedIn(context, api)
    told(api)
    api.goodToKnow = ['WOMEN_ROOM', 'AC', 'PARKING', 'CHILDREN', 'NO_STEPS']
    api.knownFor = ['v1', 'v2', 'v3']
    api.barbers = copy({ ...RAVI, name: 'వెంకట సుబ్రహ్మణ్యం రామకృష్ణారావు' }, LAKSHMI, FATIMA)
    api.salonName = 'Sri Venkateswara Unisex Hair and Beauty Salon, Yapral Main Road Branch'
    api.landmark = 'Opposite Sri Lakshmi Narasimha Swamy temple arch, 1st floor'
    await page.goto('/salons/s1')
    await expect(page.locator('#people-title')).toBeVisible()
    await page.addStyleTag({ content: 'html{font-size:130%!important}' })
    expect(await wide(page)).toBeLessThanOrEqual(0)
    const cut = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>('main button, main h2, main h3, main li, main p'))
        .filter((el) => !el.closest('[aria-hidden]') && getComputedStyle(el).overflow !== 'hidden' && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0)
        .map((el) => `${el.tagName} ${el.textContent?.slice(0, 50)}`))
    expect(cut).toEqual([])
    await page.locator('#work-title + ul button').first().click()
    await page.locator('[aria-labelledby="photo-title"] button[aria-haspopup="dialog"]').click()
    const send = page.getByRole('dialog').last().getByRole('button').last()
    await send.scrollIntoViewIfNeeded()
    await expect(send).toBeInViewport()
    expect(await wide(page)).toBeLessThanOrEqual(0)
  })
}

// ---------- "Women staff" in Pick a time ----------

const who = (page: Page) => page.getByRole('group', { name: 'Who would you like?' })
const time = (page: Page, at: string) => page.getByRole('button', { name: new RegExp(`^${at} to `) })
/** From the list with "Women staff" on, to the times for one service. */
async function askingForWomen(page: Page, service: RegExp) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Filter' }).click()
  await page.getByRole('button', { name: 'Women staff' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /^Show/ }).click()
  await page.locator('#salon-list').getByRole('link', { name: /Shine Unisex Salon/ }).click()
  await page.getByRole('checkbox', { name: service }).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
}

test('without the filter: a woman is marked "Woman", nobody else is marked anything, and Anyone stays chosen', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.barbers = copy(RAVI, LAKSHMI)
  await page.goto('/salons/s1')
  await page.getByRole('checkbox', { name: /Haircut/ }).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await expect(who(page).getByRole('button', { name: 'Anyone' })).toHaveAttribute('aria-pressed', 'true')
  await expect(who(page).getByRole('button', { name: /^Lakshmi/ })).toContainText('Woman')
  await expect(who(page).getByText('Woman', { exact: true })).toHaveCount(1)
  // No day is asked with the list: one read serves every day
  expect(api.calls.find((c) => c.path.includes('/barbers?'))!.path).not.toContain('date=')
})

test('came with "Women staff" on: women first, the first one free that day chosen, Anyone says it may be a man, and she is booked', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salons[0].womenStaff = true
  api.barbers = copy(RAVI, { ...LAKSHMI, fullOn: [todayIst()] }, FATIMA)
  await askingForWomen(page, /Haircut/)
  await expect(who(page).getByRole('button', { name: /^Fatima/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(who(page).getByRole('button')).toHaveText([/^Lakshmi/, /^Fatima/, /^AnyoneMay be a man or a woman/, /^Ravi/])
  await time(page, '3:45 PM').click()
  await page.getByRole('button', { name: /Continue with/ }).click()
  await expect(page.getByText('With Fatima')).toBeVisible()
  await expect(page.getByText('Woman', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page).toHaveURL(/\/bookings\/b1/)
  expect(api.calls.find((c) => c.method === 'POST' && c.path.endsWith('/bookings'))!.body).toMatchObject({ staffId: 'r3', startAt: istInstant(todayIst(), '15:45') })
})

test('she is full that day: another free woman first, then her next day, then anyone; and "Anyone" tapped stays', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salons[0].womenStaff = true
  api.barbers = copy(RAVI, { ...LAKSHMI, fullOn: [todayIst()] }, FATIMA)
  await askingForWomen(page, /Haircut/)
  await who(page).getByRole('button', { name: /^Lakshmi/ }).click()
  await expect(page.getByText('No free time with Lakshmi on this day')).toBeVisible()
  const ways = page.getByRole('main').getByRole('button', { name: /'s times/ })
  await expect(ways).toHaveText(["See Fatima's times today", /^See Lakshmi's times on /, "Show anyone's timesMay be a man or a woman"])
  await ways.nth(2).click()
  await expect(who(page).getByRole('button', { name: /^Anyone/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(time(page, '3:45 PM')).toBeVisible()
  // Back to the salon and here again: nobody is chosen over their own "Anyone"
  await page.getByRole('button', { name: 'Back' }).click()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await expect(who(page).getByRole('button', { name: /^Anyone/ })).toHaveAttribute('aria-pressed', 'true')
})

test('no woman told of for the service: nobody is chosen and no times show until they say who', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salons[0].womenStaff = true
  api.barbers = copy(RAVI, LAKSHMI)
  await askingForWomen(page, /Beard trim/)
  await expect(page.getByText("The salon hasn't told us of a woman who does Beard trim. Choose another service, or choose who you'd like.")).toBeVisible()
  await expect(page.getByText("Choose who you'd like to see free times.")).toBeVisible()
  await expect(who(page).locator('[aria-pressed="true"]')).toHaveCount(0)
  await expect(time(page, '3:45 PM')).toHaveCount(0)
  await expect(page.getByText('Choose a time.', { exact: true })).toHaveCount(0)
  await who(page).getByRole('button', { name: /^Ravi/ }).click()
  await expect(time(page, '3:45 PM')).toBeVisible()
  await expect(page.getByText("The salon hasn't told us", { exact: false })).toHaveCount(0)
})

const sentBooking = (api: MockApi) => api.calls.find((c) => c.method === 'POST' && c.path.endsWith('/bookings'))
for (const why of ['too many lists today', 'too many a minute', 'the connection is lost'] as const) {
  test(`"Women staff" on and who works there can’t be read (${why}): said, no times and nobody chosen; Try again finds her`, async ({ page, context, api }) => {
    await page.setViewportSize({ width: 360, height: 720 })
    await signedIn(context, api)
    api.salons[0].womenStaff = true
    api.barbers = copy(RAVI, LAKSHMI)
    const lists = '**/api/v1/salons/s1/barbers?**'
    if (why === 'too many lists today') api.barberListsLeft = 0
    else if (why === 'the connection is lost') await context.route(lists, (route) => route.abort('connectionreset'))
    else await context.route(lists, (route) => route.fulfill({ status: 429, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'Retry-After', 'Retry-After': '20' }, json: { code: 'TOO_MANY_REQUESTS', message: 'Too many salon pages at once. Wait a few seconds and try again.', details: {} } }))
    await askingForWomen(page, /Haircut/)
    await expect(page.getByText("We couldn't read who works here.")).toBeVisible({ timeout: 15_000 })
    if (why === 'too many lists today') await expect(page.getByText("You've looked at a lot of salons today. Book with 'Anyone', or try again tomorrow.")).toBeVisible()
    if (why === 'too many a minute') await expect(page.getByText('Too many tries — wait a minute, then try again.')).toBeVisible()
    await expect(page.getByText('You can still book with anyone', { exact: false })).toHaveCount(0)
    await expect(who(page).getByRole('button')).toHaveText([/^AnyoneMay be a man or a woman/])
    await expect(who(page).locator('[aria-pressed="true"]')).toHaveCount(0)
    await expect(page.getByText("Choose who you'd like to see free times.")).toBeVisible()
    await expect(time(page, '3:45 PM')).toHaveCount(0)
    await expect(page.getByText('Choose a time.', { exact: true })).toHaveCount(0)
    await page.addStyleTag({ content: 'html{font-size:130%!important}' })
    expect(await wide(page)).toBeLessThanOrEqual(0)
    api.barberListsLeft = 5
    await context.unroute(lists)
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(who(page).getByRole('button', { name: /^Lakshmi/ })).toHaveAttribute('aria-pressed', 'true')
    await expect(time(page, '3:45 PM')).toBeVisible()
  })
}

test('who works there can’t be read and she says "Anyone" herself: only then times, and Confirm says who it may be', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salons[0].womenStaff = true
  api.barbers = copy(RAVI, LAKSHMI)
  api.barberListsLeft = 0
  await askingForWomen(page, /Haircut/)
  await who(page).getByRole('button', { name: /^Anyone/ }).click()
  await expect(who(page).getByRole('button', { name: /^Anyone/ })).toHaveAttribute('aria-pressed', 'true')
  await time(page, '3:45 PM').click()
  await page.getByRole('button', { name: /Continue with/ }).click()
  await expect(page.getByRole('main').getByText('May be a man or a woman')).toBeVisible()
  await page.getByRole('button', { name: 'Book now' }).click()
  await expect(page).toHaveURL(/\/bookings\/b1/)
  expect(sentBooking(api)!.body).not.toHaveProperty('staffId')
})

test('a time picked with anyone, then "Women staff" on and the list not to be read: the time can’t be booked without a word', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salons[0].womenStaff = true
  api.barbers = copy(RAVI, LAKSHMI)
  await page.goto('/salons/s1')
  await page.getByRole('checkbox', { name: /Haircut/ }).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await time(page, '3:45 PM').click()
  await expect(page.getByRole('button', { name: /Continue with/ })).toBeVisible()
  api.barberListsLeft = 0
  await page.goto('/')
  await page.getByRole('button', { name: 'Filter' }).click()
  await page.getByRole('button', { name: 'Women staff' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /^Show/ }).click()
  await page.locator('#salon-list').getByRole('link', { name: /Shine Unisex Salon/ }).click()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await expect(page.getByText("We couldn't read who works here.")).toBeVisible()
  await expect(page.getByRole('button', { name: /Continue with/ })).toHaveCount(0)
})

test('no woman told of, and "Anyone" tapped: the times come, with who it may be', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salons[0].womenStaff = true
  api.barbers = copy(RAVI, { ...RAVI, id: 'r4', name: 'Imran' }, LAKSHMI)
  await askingForWomen(page, /Beard trim/)
  await expect(time(page, '3:45 PM')).toHaveCount(0)
  await who(page).getByRole('button', { name: /^Anyone/ }).click()
  await expect(time(page, '3:45 PM')).toBeVisible()
  await expect(who(page).getByRole('button', { name: /^Anyone/ })).toHaveAttribute('aria-pressed', 'true')
})

test('she can’t be booked any more and the list can’t be read again: asked once, not without end, and nobody else in silence', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salons[0].womenStaff = true
  api.barbers = copy(RAVI, LAKSHMI)
  await context.route('**/api/v1/salons/s1/availability?**', (route) => {
    if (!route.request().url().includes('staffId=r2')) return route.fallback()
    api.barberListsLeft = 0
    asked += 1
    return route.fulfill({ status: 409, headers: { 'Access-Control-Allow-Origin': '*' }, json: { code: 'BARBER_NOT_AVAILABLE', message: "This barber can't be booked for these services now.", details: {} } })
  })
  let asked = 0
  await askingForWomen(page, /Haircut/)
  await expect(page.getByText("Choose who you'd like to see free times.")).toBeVisible()
  await page.waitForTimeout(1500)
  expect(asked).toBeLessThanOrEqual(2)
  await expect(page.getByText("We chose 'Anyone' for you", { exact: false })).toHaveCount(0)
  await expect(time(page, '3:45 PM')).toHaveCount(0)
})

test('only one woman does it: she stands alone, chosen, without "Anyone"; full today: her next day, not "anyone"', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.barbers = copy({ ...RAVI, does: ['v1', 'v2'] }, { ...LAKSHMI, fullOn: [todayIst()] })
  await page.goto('/salons/s1')
  await page.getByRole('checkbox', { name: /Hair colour/ }).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await expect(who(page).getByRole('button')).toHaveText([/^Lakshmi/])
  await expect(who(page).getByRole('button')).toHaveAttribute('aria-pressed', 'true')
  // As for Anyone, the first day with a free time is opened and it is said
  await expect(page.getByRole('button', { name: /^Tomorrow/ })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: /^Today/ }).click()
  await expect(page.getByText('No free time with Lakshmi on this day')).toBeVisible()
  await expect(page.getByRole('button', { name: /anyone's times/ })).toHaveCount(0)
  await page.getByRole('button', { name: /^See Lakshmi's times on/ }).click()
  await expect(time(page, '10:00 AM')).toBeVisible()
  expect(api.calls.filter((c) => c.path.includes('/availability')).at(-1)!.path).toContain(`date=${addDays(todayIst(), 1)}`)
})

test('chosen before, and only one woman does what is ticked now: said with both names, and she is chosen', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.barbers = copy({ ...RAVI, does: ['v1', 'v2'] }, LAKSHMI)
  await page.goto('/salons/s1')
  await page.getByRole('group', { name: 'Who works here' }).getByRole('button', { name: /^Ravi/ }).click()
  await page.getByRole('button', { name: 'Book with Ravi' }).click()
  await page.getByRole('checkbox', { name: /Hair colour/ }).check()
  await page.getByRole('button', { name: 'Pick a time' }).click()
  await expect(page.getByText("Ravi can't do this here now. Lakshmi can.")).toBeVisible()
  await expect(who(page).getByRole('button')).toHaveText([/^Lakshmi/])
})

// ---------- The booking ----------

test('a booking has the salon’s number and landmark as text, and keeps them when a change’s answer has neither', async ({ page, context, api }) => {
  await signedIn(context, api)
  api.salonPhone = '04027891234'
  api.landmark = 'Above the medical shop'
  api.bookings.push(api.makeBooking('b1', ['v1'], istInstant(addDays(todayIst(), 1), '11:30')))
  await page.goto('/bookings/b1')
  await expect(page.getByText('Above the medical shop')).toBeVisible()
  await expect(page.getByText('04027891234')).toBeVisible()
  // From now on the booking can't be read again: only the change's own answer comes
  await context.route(/\/api\/v1\/(bookings\/b1|salons\/s1)$/, (route) => route.abort())
  await page.getByRole('switch').first().click()
  await expect(page.getByRole('switch').first()).toBeChecked()
  await expect(page.getByText('Above the medical shop')).toBeVisible()
  await expect(page.getByText('04027891234')).toBeVisible()
  await expect(page.locator('a[href^="tel:"]')).toHaveCount(0)
})
