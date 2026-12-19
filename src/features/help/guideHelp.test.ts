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
    expect(t('howto.missedA')).toContain('3 within 60 days stop online booking for 30 days')
    expect(t('howto.bookingA')).toContain('2 upcoming bookings')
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
