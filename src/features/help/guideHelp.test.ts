import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { HOWTOS, searchHowTos } from './howto'
import { chatLink, isHelpScreen, screenSubject } from './helpLink'
import { t } from '../../i18n'

describe('the how-to answers', () => {
  it('every answer has a question and an answer in English', () => {
    for (const h of HOWTOS) {
      expect(t(`howto.${h.id}Q`)).not.toBe(`howto.${h.id}Q`)
      expect(t(`howto.${h.id}A`)).not.toBe(`howto.${h.id}A`)
    }
  })

  it('search matches every word typed, in any case; nothing typed shows all', () => {
    expect(searchHowTos('', t)).toHaveLength(HOWTOS.length)
    expect(searchHowTos('FREE cancel', t).map((h) => h.id)).toContain('freeCancel')
    expect(searchHowTos('zzzz', t)).toEqual([])
  })

  it('the answers say the backend rules', () => {
    expect(t('howto.freeCancelA')).toContain('1 hour')
    expect(t('howto.freeCancelA')).toContain('10 minutes')
    expect(t('howto.freeCancelA')).not.toContain('always')
    expect(t('howto.freeCancelA')).toContain(t('lost.button'))
    expect(t('howto.chatLateA')).toContain('if the salon has given its number')
    expect(t('howto.missedA')).toContain('3 within 60 days stop online booking for 30 days')
    expect(t('howto.bookingA')).toContain('2 upcoming bookings')
    expect(t('howto.missedCountA')).toContain('3 in all within 60 days stop online booking for 30 days')
    expect(t('howto.doorA')).toContain('30 minutes before the start')
    expect(t('howto.changedA')).toContain('until 1 hour before')
  })
})

describe('what Kabir found missing (27 December 2026)', () => {
  const LANGS = ['en', 'hi', 'te', 'ta', 'kn', 'mr']
  const words = (lang: string, area: string) => JSON.parse(readFileSync(join(process.cwd(), 'src/i18n', lang, `${area}.json`), 'utf8')) as Record<string, string>
  it.each([
    ['women staff', 'woman'], ['salon changed', 'changed'], ["can't find", 'door'], ['cost anything', 'free'], ['how many missed', 'missedCount'], ['chat after 7', 'chatLate'],
  ])('"%s" finds it', (typed, id) => {
    expect(searchHowTos(typed, t).map((h) => h.id)).toContain(id)
  })
  it.each(LANGS)('%s: the answers name the buttons as they are on the screen', (lang) => {
    const how = words(lang, 'howto')
    for (const w of [words(lang, 'look').filter, words(lang, 'look').womenStaff, words(lang, 'page').woman, words(lang, 'barber').any]) expect(how.womanA).toContain(`"${w}"`)
    expect(how.doorA).toContain(`"${words(lang, 'lost').button}"`)
    expect(how.missedCountA).toContain(`"${words(lang, 'bookings').past}"`)
    expect(how.missedCountA).toContain(`"${words(lang, 'bookings').statusNoShow}"`)
  })
})

describe('Help button', () => {
  it('is not on the help screens', () => {
    expect(isHelpScreen('/help')).toBe(true)
    expect(isHelpScreen('/help/requests/t1')).toBe(true)
    expect(isHelpScreen('/contact')).toBe(true)
    expect(isHelpScreen('/helpful')).toBe(false)
    expect(isHelpScreen('/profile')).toBe(false)
  })

  it('names the screen it was opened from', () => {
    expect(screenSubject('/places/new', t)).toBe('Saved addresses')
    expect(screenSubject('/profile/phone', t)).toBe('Changing my mobile number')
    expect(screenSubject('/', t)).toBe('Finding a salon')
    expect(screenSubject('/salons/s1', t)).toBeUndefined()
  })
})

describe('links into the chat', () => {
  it('carry the topic, the booking, the first words and the screen; nothing: the chat itself', () => {
    expect(chatLink()).toBe('/help/chat')
    expect(chatLink({ topic: 'BOOKING', booking: 'b1', text: 'కొత్త', from: 'confirm' })).toBe(`/help/chat?topic=BOOKING&booking=b1&text=${encodeURIComponent('కొత్త')}&from=confirm`)
  })
})

describe('hidden search words', () => {
  it('"OTP" finds the SMS-code answer without the word being shown in it', () => {
    expect(searchHowTos('OTP', t).map((h) => h.id)).toEqual(['smsCode'])
    expect(t('howto.smsCodeA')).not.toContain('OTP')
    expect(searchHowTos('zzzz', t)).toEqual([])
  })
})
