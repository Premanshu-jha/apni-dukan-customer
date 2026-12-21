import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { BrowserContext, Page } from '@playwright/test'
import type { MockApi } from './mockApi'
import { istInstant, todayIst } from './mockApi'
import { expect, languageKept, signedIn, test } from './helpers'

const words = (lang: string) => JSON.parse(readFileSync(join(process.cwd(), 'src/i18n', lang, 'chat.json'), 'utf8')) as Record<string, string>
const box = (page: Page) => page.getByRole('textbox', { name: 'Type a message' })
const sendButton = (page: Page) => page.getByRole('button', { name: 'Send', exact: true })
const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString()

/** A long conversation: 70 messages, ours and theirs, in one request. */
function longTalk(api: MockApi) {
  for (let i = 1; i <= 70; i++) {
    if (i % 2 === 1) api.chat.mine(`Question number ${i}`, { at: at(1000 - i * 10) })
    else api.chat.supportWrites(`Answer number ${i}`, { at: at(1000 - i * 10) })
  }
  api.chat.readSeq = 70
}

async function open(page: Page, context: BrowserContext, api: MockApi) {
  await signedIn(context, api)
  await page.goto('/help/chat')
}

test('nobody wrote yet: a greeting and three choices; typing sends once, and the chat says we got it', async ({ page, context, api }) => {
  await open(page, context, api)
  await expect(page.getByRole('heading', { name: 'Clozest support' })).toBeVisible()
  await expect(page.getByText('Our team replies 10 AM–7 PM')).toBeVisible()
  for (const choice of ['My booking', 'Problem with a salon', 'Something else']) await expect(page.getByRole('button', { name: new RegExp(choice) })).toBeVisible()
  await page.getByRole('button', { name: /Something else/ }).click()
  await box(page).fill('How do I change my phone number?')
  await sendButton(page).click()
  await expect(page.getByText('How do I change my phone number?')).toBeVisible()
  await expect(page.getByText(/· Sent$/)).toBeVisible()
  await expect(page.getByText(/We've got your message/)).toBeVisible()
  expect(api.chat.received).toHaveLength(1)
  expect(api.chat.received[0]).toMatchObject({ message: 'How do I change my phone number?', topic: 'OTHER' })
  expect(api.chat.received[0].clientMessageId).toMatch(/^[0-9a-f-]{36}$/)
  // No email and no name were needed
  expect(api.chat.lines).toHaveLength(1)
})

test('more than one page: the newest 30 first, older ones on request, each message once, and the place kept', async ({ page, context, api }) => {
  longTalk(api)
  await open(page, context, api)
  await expect(page.getByText('Answer number 70', { exact: true })).toBeVisible()
  await expect(page.getByText('Question number 41', { exact: true })).toBeAttached()
  await expect(page.getByText('Question number 39', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Show older messages' }).click()
  await expect(page.getByText('Question number 11', { exact: true })).toBeAttached()
  await expect(page.getByText('Question number 1', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Question number 41', { exact: true })).toHaveCount(1)
  await page.getByRole('button', { name: 'Show older messages' }).click()
  await expect(page.getByText('Question number 1', { exact: true })).toBeAttached()
  await expect(page.getByRole('button', { name: 'Show older messages' })).toHaveCount(0)
  expect(api.calls.filter((c) => c.path.startsWith('/api/v1/helpdesk/chat?before'))).toHaveLength(2)
})

test('support answers: "Clozest support · name", a New reply line, and the unread count on Help until it is read', async ({ page, context, api }) => {
  api.chat.mine('Where is my booking?', { at: at(60) })
  api.chat.readSeq = 1
  api.chat.supportWrites('It is on Sunday at 10.', { name: 'Neha', at: at(30) })
  await signedIn(context, api)
  await page.goto('/')
  await expect(page.getByRole('link', { name: /Help.*1/ })).toBeVisible()
  await page.getByRole('link', { name: /Help/ }).click()
  await page.getByRole('link', { name: /Chat with us|Open chat/ }).click()
  await expect(page.getByText('Clozest support · Neha')).toBeVisible()
  await expect(page.getByText('New reply')).toBeVisible()
  await expect.poll(() => api.chat.readSeq).toBe(2)
  await page.goBack()
  await expect(page.getByRole('link', { name: /Help.*1/ })).toHaveCount(0)
})

test('99+ when a hundred or more answers wait', async ({ page, context, api }) => {
  for (let i = 0; i < 120; i++) api.chat.supportWrites(`Note ${i}`)
  await signedIn(context, api)
  await page.goto('/')
  await expect(page.getByRole('link', { name: /Help.*99\+/ })).toBeVisible()
})

test('no internet: it waits and goes by itself, once; nothing typed is lost', async ({ page, context, api }) => {
  await open(page, context, api)
  await context.setOffline(true)
  await box(page).fill('Please call me')
  await sendButton(page).click()
  await expect(page.getByText('Please call me')).toBeVisible()
  await expect(page.getByText('Waiting for internet')).toBeVisible()
  expect(api.chat.received).toHaveLength(0)
  await context.setOffline(false)
  await expect(page.getByText(/· Sent$/)).toBeVisible({ timeout: 20_000 })
  expect(api.chat.lines).toHaveLength(1)
  expect(new Set(api.chat.received.map((r) => r.clientMessageId)).size).toBe(1)
})

test('the answer is lost on the way: sent again with the same id, shown once', async ({ page, context, api }) => {
  await open(page, context, api)
  api.chat.loseNextAnswer = true
  await box(page).fill('One message only')
  await sendButton(page).click()
  await expect(page.getByText(/· Sent$/)).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('One message only')).toHaveCount(1)
  expect(api.chat.lines).toHaveLength(1)
  expect(api.chat.received.length).toBeGreaterThanOrEqual(2)
  expect(new Set(api.chat.received.map((r) => r.clientMessageId)).size).toBe(1)
})

test('too many messages: it says so, keeps the words, and Send again works after the wait', async ({ page, context, api }) => {
  await open(page, context, api)
  api.chat.failNext = { status: 429, code: 'TOO_MANY_MESSAGES', message: "You've written a lot in the last hour. We'll read those first.", retryAfter: 600 }
  await box(page).fill('Another one')
  await sendButton(page).click()
  await expect(page.getByText('Not sent')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('Another one')).toBeVisible()
  await page.getByRole('button', { name: 'Send again' }).click()
  await expect(page.getByText(/· Sent$/)).toBeVisible({ timeout: 20_000 })
  expect(api.chat.lines).toHaveLength(1)
})

test('lines between messages: solved, opened again, a new question; Seen on mine', async ({ page, context, api }) => {
  api.chat.mine('First problem', { at: at(60 * 24 * 12) })
  api.chat.supportWrites('Fixed it for you.', { at: at(60 * 24 * 11), resolves: true })
  api.chat.readSeq = 2
  // Writing again within 7 days opens it again; after that it is a new question
  await signedIn(context, api)
  await page.goto('/help/chat')
  await expect(page.getByText(/Solved on/)).toBeVisible()
  await expect(page.getByText('Still not right?')).toHaveCount(0)
  await box(page).fill('A second problem')
  await sendButton(page).click()
  await expect(page.getByText(/New question/)).toBeVisible()
  api.chat.supportOpens()
  await page.reload()
  await expect(page.getByText(/· Seen$/)).toHaveCount(2)
})

test('a request solved yesterday is opened again by the next message', async ({ page, context, api }) => {
  api.chat.mine('Problem', { at: at(60 * 30) })
  api.chat.supportWrites('Done.', { at: at(60 * 29), resolves: true })
  api.chat.readSeq = 2
  await open(page, context, api)
  await expect(page.getByText('Still not right? Just write below and we\'ll pick it up again.')).toBeVisible()
  await box(page).fill('It came back')
  await sendButton(page).click()
  await expect(page.getByText('Opened again. We can see everything above.')).toBeVisible()
})

test('after 7 p.m. the page says when the team replies, and the confirmation says the same', async ({ page, context, api }) => {
  await page.clock.install({ time: new Date(istInstant(todayIst(), '21:00')) })
  await open(page, context, api)
  await expect(page.getByText('Our team replies 10 AM–7 PM')).toBeVisible()
  await box(page).fill('Late question')
  await sendButton(page).click()
  await expect(page.getByText(/Our team replies 10 AM–7 PM, and you'll get a notification/)).toBeVisible()
})

test('My booking: pick the visit, it goes with the message, and the topic too', async ({ page, context, api }) => {
  api.completedVisit('b9')
  await open(page, context, api)
  await page.getByRole('button', { name: /My booking/ }).click()
  await expect(page.getByText('Which visit?')).toBeVisible()
  await page.getByRole('button', { name: /Shine Unisex Salon/ }).first().click()
  await box(page).fill('The price was different')
  await sendButton(page).click()
  await expect(page.getByText('The price was different')).toBeVisible()
  await expect.poll(() => api.chat.received[0]).toMatchObject({ topic: 'BOOKING', bookingId: 'b9' })
  await expect.poll(() => api.chat.lines[0]?.visit?.salonName).toBe('Shine Unisex Salon')
})

test('a link from a finished booking opens the chat with that visit ready', async ({ page, context, api }) => {
  api.completedVisit('b9')
  await signedIn(context, api)
  await page.goto('/bookings/b9')
  await page.getByRole('link', { name: /Tell us in a chat/ }).click()
  await expect(page).toHaveURL(/\/help\/chat/)
  await expect(page.getByText('Your chat is about')).toBeVisible()
  await box(page).fill('Something went wrong')
  await sendButton(page).click()
  await expect.poll(() => api.chat.received[0]?.bookingId).toBe('b9')
})

test('a voice message that comes from an older app is a voice message, never "Document.pdf"', async ({ page, context, api }) => {
  const file = (name: string | null, contentType: string, id: string) => ({ id, contentType, sizeBytes: 20_000, name, url: `http://api.test/ticket-media/${id}.${contentType === 'audio/mp4' ? 'm4a' : 'weba'}`, downloadUrl: null, removed: false })
  api.chat.mine('', { at: at(20), files: [file(null, 'audio/mp4', 'a1'), file('Document.pdf', 'audio/webm', 'a2')] })
  await open(page, context, api)
  await expect(page.getByText('Document.pdf')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Play' })).toHaveCount(2)
})

test('an unreadable chat: says why, offers Try again, and Call and WhatsApp stay', async ({ page, context, api }) => {
  api.chat.failReads = 1000
  await open(page, context, api)
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('link', { name: /Call us|WhatsApp us/ }).first()).toBeVisible()
})

test('signing out forgets what was waiting to be sent', async ({ page, context, api }) => {
  await languageKept(context)
  await open(page, context, api)
  // The same person's other tab, ready before the phone loses its internet (the sign-out button is on screen already)
  const other = await context.newPage()
  await other.goto('/profile')
  await expect(other.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible()
  await page.bringToFront()
  await context.setOffline(true)
  await box(page).fill('Private words')
  await sendButton(page).click()
  await expect(page.getByText('Waiting for internet')).toBeVisible()
  // The person signs out (here the other tab does it; the chat tab hears it as a sign-out). This tab's list lives in its
  // memory as well as in storage: clearing only the storage (localStorage.clear()) fires no storage event in the same page,
  // so the message stayed in memory and the `online` event sent it, by its own id, to the server.
  await other.getByRole('button', { name: 'Sign out', exact: true }).click()
  await expect(page.getByText('Waiting for internet')).toBeHidden()
  await context.setOffline(false)
  // Someone signs in on this phone (the same person: the case where a kept message would come back and go)
  await page.goto('/signin')
  await expect(async () => {
    await page.getByLabel('Mobile number').fill('9848012345')
    await expect(page.getByRole('button', { name: 'Send code' })).toBeEnabled({ timeout: 500 })
  }).toPass()
  await page.getByRole('button', { name: 'Send code' }).click()
  await page.getByLabel('Code').fill('123456')
  await expect(page).toHaveURL(/\/$/)
  await page.goto('/help/chat')
  await expect(page.getByRole('heading', { name: 'Clozest support' })).toBeVisible()
  await expect(page.getByText('Private words')).toHaveCount(0)
  expect(api.chat.received).toHaveLength(0)
})

// ---------- voice, photos, videos, files ----------

/** A microphone that records a real (silent) tone, so the page's own recorder runs. */
async function withMicrophone(context: BrowserContext, mode: 'works' | 'denied' | 'busy' = 'works') {
  await context.addInitScript((m) => {
    navigator.mediaDevices.getUserMedia = async () => {
      if (m === 'denied') throw new DOMException('no', 'NotAllowedError')
      if (m === 'busy') throw new DOMException('no', 'NotReadableError')
      const audio = new AudioContext()
      const out = audio.createMediaStreamDestination()
      const tone = audio.createOscillator()
      tone.connect(out)
      tone.start()
      return out.stream
    }
  }, mode)
}

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')

/** Adds a file the way a person does: the plus, then one of the three ways, then the phone's own file chooser. */
async function addFile(page: Page, way: 'Take a photo' | 'Photo or video from your phone' | 'A file', file: { name: string; mimeType: string; buffer: Buffer }) {
  await page.getByRole('button', { name: 'Add a photo, video or file' }).click()
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: way }).click()])
  await chooser.setFiles(file)
}

test('a voice message: record, listen first, send; it is a voice message on screen and on the server', async ({ page, context, api }) => {
  await withMicrophone(context)
  await open(page, context, api)
  await page.getByRole('button', { name: 'Record a voice message' }).click()
  await expect(page.getByText('Recording', { exact: true }).first()).toBeVisible()
  await page.waitForTimeout(1400)
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.getByText('Listen first, then send')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible()
  expect(api.chat.received).toHaveLength(0)   // nothing is sent until Send
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByText(/· Sent$/)).toBeVisible({ timeout: 20_000 })
  expect(api.chat.lines).toHaveLength(1)
  expect(api.chat.lines[0].files[0]).toMatchObject({ contentType: 'audio/webm', durationSeconds: 8 })
  await expect(page.getByText('Document.pdf')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible()
})

test('a recording can be deleted before sending: nothing goes', async ({ page, context, api }) => {
  await withMicrophone(context)
  await open(page, context, api)
  await page.getByRole('button', { name: 'Record a voice message' }).click()
  await page.waitForTimeout(1400)
  await page.getByRole('button', { name: 'Stop' }).click()
  await page.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('Listen first, then send')).toHaveCount(0)
  expect(api.chat.received).toHaveLength(0)
  expect(api.ticketFiles.files.size).toBe(0)
})


/** How many recordings the phone still keeps (the chat's IndexedDB). */
const keptRecordings = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const open = indexedDB.open('clozest-chat', 1)
        open.onsuccess = () => {
          const all = open.result.transaction('files', 'readonly').objectStore('files').getAllKeys()
          all.onsuccess = () => resolve((all.result as string[]).filter((k) => String(k).startsWith('voice:')).length)
        }
        open.onerror = () => resolve(-1)
      }),
  )

async function recordAndDelete(page: Page) {
  await page.getByRole('button', { name: 'Record a voice message' }).click()
  await page.waitForTimeout(1400)
  await page.getByRole('button', { name: 'Stop' }).click()
  await page.getByRole('button', { name: 'Delete' }).click()
}

test('Delete has a 5 second Undo (Ananya R3): the recording comes back to listen to; after 5 seconds it is erased', async ({ page, context, api }) => {
  await withMicrophone(context)
  await open(page, context, api)
  await recordAndDelete(page)
  await expect(page.getByText('Voice message deleted')).toBeVisible()
  await expect(page.getByText('Listen first, then send')).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByText('Listen first, then send')).toBeFocused()
  await expect(page.getByText('Voice message deleted')).toHaveCount(0)
  expect(await keptRecordings(page)).toBe(1)
  // Delete again and let the 5 seconds pass: gone for good, from the screen and from the phone
  await page.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('Voice message deleted')).toBeVisible()
  await expect(page.getByText('Voice message deleted')).toHaveCount(0, { timeout: 8000 })
  expect(await keptRecordings(page)).toBe(0)
  expect(api.chat.received).toHaveLength(0)
})

test('leaving inside the Undo window finishes the delete: after a reload nothing of the recording is on the phone', async ({ page, context, api }) => {
  await withMicrophone(context)
  await open(page, context, api)
  await recordAndDelete(page)
  await expect(page.getByText('Voice message deleted')).toBeVisible()
  await page.reload()
  await expect(box(page)).toBeVisible()
  await expect(page.getByText('Listen first, then send')).toHaveCount(0)
  await expect(page.getByText('Voice message deleted')).toHaveCount(0)
  await expect.poll(() => keptRecordings(page)).toBe(0)
})

test('the microphone is off for the app: it says how to turn it on, and typing stays', async ({ page, context, api }) => {
  await withMicrophone(context, 'denied')
  await open(page, context, api)
  await page.getByRole('button', { name: 'Record a voice message' }).click()
  await expect(page.getByRole('heading', { name: 'Your microphone is off for Clozest' })).toBeVisible()
  await page.getByRole('button', { name: 'Type instead' }).click()
  await box(page).fill('Typing instead')
  await sendButton(page).click()
  await expect(page.getByText(/· Sent$/)).toBeVisible()
})

test('another app has the microphone: its own words, not a permission lesson', async ({ page, context, api }) => {
  await withMicrophone(context, 'busy')
  await open(page, context, api)
  await page.getByRole('button', { name: 'Record a voice message' }).click()
  await expect(page.getByText("The microphone can't be used now")).toBeVisible()
})

test('a photo with a few words: preview first, then sent; shown as a photo', async ({ page, context, api }) => {
  await open(page, context, api)
  await addFile(page, 'Photo or video from your phone', { name: 'bill.png', mimeType: 'image/png', buffer: PNG })
  await page.getByLabel('Add a few words (optional)').fill('The bill I was given')
  await page.getByRole('dialog').getByLabel('Send').click()
  await expect(page.getByText(/· Sent$/)).toBeVisible({ timeout: 20_000 })
  expect(api.chat.lines[0].files[0].contentType).toBe('image/jpeg')
  expect(api.chat.lines[0].body).toBe('The bill I was given')
  await expect(page.getByRole('img').first()).toBeVisible()
})

test('a video goes straight to storage and plays; a file that is not a picture is only a file', async ({ page, context, api }) => {
  await open(page, context, api)
  await addFile(page, 'Photo or video from your phone', { name: 'clip.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(2000, 1) })
  await page.getByRole('dialog').getByLabel('Send').click()
  await expect(page.getByText(/· Sent$/)).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(api.chat.lines[0].files[0].contentType).toBe('video/mp4')
  await addFile(page, 'A file', { name: 'invoice.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.alloc(2000, 2) })
  await page.getByRole('dialog').getByLabel('Send').click()
  await expect(page.getByText('invoice.docx')).toBeVisible({ timeout: 20_000 })
})

test('uploads left today: a photo goes the same', async ({ page, context, api }) => {
  await open(page, context, api)
  await addFile(page, 'Photo or video from your phone', { name: 'bill.png', mimeType: 'image/png', buffer: PNG })
  api.ticketFiles.uploadsLeft = 5
  await page.getByRole('dialog').getByLabel('Send').click()
  await expect(page.getByText(/· Sent$/)).toBeVisible({ timeout: 20_000 })
  expect(api.chat.lines).toHaveLength(1)
})

test('the day\'s uploads are used up: it says so and keeps the message to send again', async ({ page, context, api }) => {
  await open(page, context, api)
  api.ticketFiles.uploadsLeft = 0
  await addFile(page, 'Photo or video from your phone', { name: 'bill.png', mimeType: 'image/png', buffer: PNG })
  await page.getByRole('dialog').getByLabel('Send').click()
  await expect(page.getByText(/That's the most files for one day/)).toBeVisible({ timeout: 20_000 })
  expect(api.chat.lines).toHaveLength(0)
})

// ---------- small phones, large text, long names ----------

for (const [lang, zoom] of [['en', 100], ['hi', 130], ['te', 130], ['ta', 130], ['kn', 130], ['mr', 130]] as const) {
  test(`360 px wide, text at ${zoom}%, ${lang}: long names and words never run off the screen, and the composer stays in reach`, async ({ page, context, api }) => {
    await page.setViewportSize({ width: 360, height: 640 })
    await context.addInitScript(([l, z]) => {
      localStorage.setItem('language', l as string)
      document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${z}%` })
    }, [lang, zoom] as const)
    api.salonName = 'శ్రీ వెంకటేశ్వర సుందరం యూనిసెక్స్ సెలూన్ అండ్ స్పా, సెక్టర్ 62 బ్రాంచ్'
    const long = 'వెంకట సుబ్రహ్మణ్యేశ్వరరావు'
    api.completedVisit('b9')
    api.chat.mine('Averyveryverylongwordwithoutanyspacesatalltoseeifitwrapsinsidethebubbleandnotoutsideofit https://example.com/a/very/long/link/that/goes/on/and/on/and/on', { at: at(90) })
    api.chat.supportWrites('హలో, మీ బుకింగ్ గురించి మేము చూస్తున్నాము. దయచేసి కొంచెం వేచి ఉండండి. धन्यवाद, हम आपकी मदद करेंगे।', { name: long, at: at(80) })
    api.chat.mine('Please check', { at: at(70), topic: 'BOOKING', visit: api.chat.visitFor('b9') })
    api.chat.readSeq = 3
    await signedIn(context, api)
    await page.goto('/help/chat')
    await expect(page.getByText(new RegExp(long)).first()).toBeVisible()
    const fits = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth - document.documentElement.clientWidth, width: innerWidth }))
    expect(fits.wide).toBeLessThanOrEqual(0)
    // The box, the microphone and the plus are all on screen
    for (const name of [words(lang).add, words(lang).speak]) {
      const b = (await page.getByRole('button', { name }).boundingBox())!
      expect(b.x).toBeGreaterThanOrEqual(0)
      expect(b.x + b.width).toBeLessThanOrEqual(360)
      expect(b.y + b.height).toBeLessThanOrEqual(640)
      expect(b.width).toBeGreaterThanOrEqual(44)
    }
    // Nothing in the page is wider than the screen
    const over = await page.evaluate(() => [...document.querySelectorAll('body *')].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 1 && getComputedStyle(el).position !== 'fixed' }).map((el) => el.tagName + ':' + (el.textContent ?? '').slice(0, 30)))
    expect(over).toEqual([])
  })
}

test('the choices of a new chat, in Telugu at 130%, fit on a 360 px screen without scrolling sideways', async ({ page, context, api }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await context.addInitScript(() => {
    localStorage.setItem('language', 'te')
    document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '130%' })
  })
  await open(page, context, api)
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(wide).toBeLessThanOrEqual(0)
})

// ---------- where the focus goes when a panel closes (Ananya M1, round 2026-12; scenario FC1-FC3) ----------

test('after Stop the "Listen first" line has the focus; Send, Delete and Cancel hand it back to the message box (a screen reader never starts from the top)', async ({ page, context, api }) => {
  await withMicrophone(context)
  await open(page, context, api)
  await page.getByRole('button', { name: 'Record a voice message' }).click()
  await page.waitForTimeout(1400)
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.getByText('Listen first, then send')).toBeFocused()
  await page.getByRole('button', { name: 'Delete' }).click()
  await expect(box(page)).toBeFocused()
  // Cancel while recording
  await page.getByRole('button', { name: 'Record a voice message' }).click()
  await expect(page.getByRole('button', { name: 'Stop' })).toBeFocused()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(box(page)).toBeFocused()
  // Send
  await page.getByRole('button', { name: 'Record a voice message' }).click()
  await page.waitForTimeout(1400)
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.getByText('Listen first, then send')).toBeFocused()
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(box(page)).toBeFocused()
})

test('a recording kept from before a reload does not take the focus when the chat opens', async ({ page, context, api }) => {
  await withMicrophone(context)
  await open(page, context, api)
  await page.getByRole('button', { name: 'Record a voice message' }).click()
  await page.waitForTimeout(1400)
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.getByText('Listen first, then send')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Listen first, then send')).toBeVisible()
  await expect(page.getByText('Listen first, then send')).not.toBeFocused()
})

test('"Change" on the topic line takes itself away: the focus goes to the choices', async ({ page, context, api }) => {
  await open(page, context, api)
  await page.getByRole('button', { name: /Something else/ }).click()
  await page.getByRole('button', { name: 'Change', exact: true }).click()
  await expect(page.getByRole('button', { name: /Something else/ })).toBeVisible()
  await expect(page.getByText(/^Hi/)).toBeFocused()
})
