import { describe, expect, it } from 'vitest'
import { canRate } from './ratings'
import { offerWhen, openText, ratingText, servicesText } from './salonCard'

describe('salon cards', () => {
  it('shows the average from 5 ratings, "New" before', () => {
    expect(ratingText({ count: 0, average: null, tags: [] })).toBe('New')
    expect(ratingText({ count: 1, average: null, tags: [] })).toBe('New · 1 rating')
    expect(ratingText({ count: 4, average: null, tags: [] })).toBe('New · 4 ratings')
    expect(ratingText({ count: 120, average: 4.6, tags: [] })).toBe('★ 4.6 (120)')
    expect(ratingText({ count: 5, average: 4, tags: [] })).toBe('★ 4.0 (5)')
  })

  it('names the first services with prices and counts the rest', () => {
    const top = [
      { name: 'Haircut', pricePaise: 15000, priceIsFrom: false },
      { name: 'Hair colour', pricePaise: 80000, priceIsFrom: true },
    ]
    expect(servicesText(top, 2)).toBe('Haircut ₹150 · Hair colour from ₹800')
    expect(servicesText(top, 7)).toBe('Haircut ₹150 · Hair colour from ₹800 · +5 more')
    expect(servicesText([], 0)).toBe('')
  })

  it('says whether it is open, opens later, or is closed today', () => {
    const today = { weekday: 2, open: '10:00', close: '21:00' }
    expect(openText({ openNow: true, today, closedToday: false }, '12:00')).toBe('Open · till 9:00 PM')
    expect(openText({ openNow: false, today, closedToday: false }, '08:30')).toBe('Opens at 10:00 AM')
    expect(openText({ openNow: false, today, closedToday: false }, '21:30')).toBe('Closed now')
    expect(openText({ openNow: false, today: null, closedToday: true }, '12:00')).toBe('Closed today')
    expect(openText({ openNow: null, today: null, closedToday: false }, '12:00')).toBeNull()
  })

  it('lets a visit be rated only until rateUntil', () => {
    const now = Date.parse('2026-11-10T06:00:00Z')
    expect(canRate(null, now)).toBe(false)
    expect(canRate('2026-11-24T06:00:00Z', now)).toBe(true)
    expect(canRate('2026-11-10T06:00:00Z', now)).toBe(false)
  })
})

describe('offers', () => {
  it('says when: the days, and the hours only when set, on a 12-hour clock', () => {
    expect(offerWhen({ startsOn: '2026-12-29', endsOn: '2026-12-29', from: '10:00', until: '12:00' })).toBe('29 Dec, 10:00 AM to 12:00 PM')
    expect(offerWhen({ startsOn: '2026-11-12', endsOn: '2026-11-14', from: null, until: null })).toBe('12 Nov – 14 Nov')
    expect(offerWhen({ startsOn: '2026-12-01', endsOn: '2026-12-01' })).toBe('1 Dec')
  })
})

describe('the licence day', () => {
  it('reads as a date', async () => {
    const { licenceDay } = await import('./salonCard')
    expect(licenceDay('2027-03-31')).toBe('31 Mar 2027')
  })
})

describe('salon cards in Hindi', () => {
  afterEach(async () => {
    const { setLanguage } = await import('../i18n')
    await setLanguage('en')
  })

  it('spells service list names in Hindi; a name the salon typed stays as typed', async () => {
    const { setLanguage } = await import('../i18n')
    await setLanguage('hi')
    const top = [
      { name: 'Haircut', pricePaise: 15000, priceIsFrom: false },
      { name: 'Fade cut', pricePaise: 20000, priceIsFrom: false },
    ]
    expect(servicesText(top, 2)).toMatch(/^हेयरकट ₹150 · Fade cut /)
  })
})
