import { describe, expect, it } from 'vitest'
import type { ListedSalon, SalonLoad } from '../api/types'
import { setLanguage } from '../i18n'
import { canRate } from './ratings'
import { hoursToday, kmBetween, kmText, offerToday, offerWhen, pillOf, weekdayOf } from './salonCard'

// Tuesday 1 December 2026, 4:48 PM in India
const NOW = Date.parse('2026-12-01T16:48:00+05:30')
const today = { weekday: 2, open: '10:00', close: '21:00' }
const load = (level: SalonLoad['level'], day: string, time: string | null): SalonLoad => ({
  date: '2026-12-01', level, nextFree: time && new Date(`${day}T${time}:00+05:30`).toISOString(), nextFreeTime: time,
})
const open = { openNow: true, today, closedToday: false }

describe('the pill on a card: when you can come', () => {
  it('open: the next free time, and that it fills fast or is full, each with its own dot', () => {
    expect(pillOf({ ...open, load: load('MANY', '2026-12-01', '17:00') }, NOW)).toEqual({ dot: 'good', first: null, rest: 'Next free: 5:00\u00a0PM' })
    expect(pillOf({ ...open, load: load('FILLING', '2026-12-01', '17:45') }, NOW)).toEqual({ dot: 'warn', first: 'Filling fast', rest: 'Next free: 5:45\u00a0PM' })
    expect(pillOf({ ...open, load: load('FULL', '2026-12-02', '10:00') }, NOW)).toEqual({ dot: 'full', first: 'Full today', rest: 'Next free: Tomorrow 10:00\u00a0AM' })
    expect(pillOf({ ...open, load: load('FULL', '2026-12-02', null) }, NOW)).toEqual({ dot: 'full', first: 'Full today', rest: 'No free time this week' })
  })

  it('closed is never green: when it opens, closed today, or closed now with the next free time', () => {
    const later = { ...today, open: '18:00' }
    expect(pillOf({ openNow: false, today: later, closedToday: false, load: load('MANY', '2026-12-01', '18:00') }, NOW)).toEqual({ dot: 'none', first: null, rest: 'Closed · Opens 6:00\u00a0PM' })
    expect(pillOf({ openNow: false, today: null, closedToday: true, load: null }, NOW)).toEqual({ dot: 'none', first: null, rest: 'Closed today' })
    expect(pillOf({ openNow: false, today: { ...today, close: '16:00' }, closedToday: false, load: load('MANY', '2026-12-02', '10:00') }, NOW)).toEqual({ dot: 'none', first: 'Closed now', rest: 'Next free: Tomorrow 10:00\u00a0AM' })
    expect(pillOf({ openNow: false, today: { ...today, close: '16:00' }, closedToday: false, load: null }, NOW)).toEqual({ dot: 'none', first: null, rest: 'Closed now' })
  })

  it('nothing known of its free times: till when it is open; no hours either: nothing', () => {
    expect(pillOf({ ...open, load: null }, NOW)).toEqual({ dot: 'none', first: null, rest: 'Open · till 9:00\u00a0PM' })
    expect(pillOf({ openNow: null, today: null, closedToday: false, load: null }, NOW)).toBeNull()
  })
})

describe('the offer on a card', () => {
  const offer = (over: object = {}) => ({
    percentOff: 20, startsOn: '2026-12-01', endsOn: '2026-12-01', from: '14:00', until: '19:00', lower: true,
    service: { name: 'Haircut', price: { offerPricePaise: 12000, priceIsFrom: false } }, ...over,
  }) as unknown as NonNullable<ListedSalon['offer']>

  it('is said only when it is really lower, runs today and a time in its hours is still free', () => {
    expect(offerToday({ offer: offer(), offerFreeToday: true })).toEqual({ service: 'Haircut', text: 'Haircut ₹120 today, 2:00\u00a0PM to 7:00\u00a0PM' })
    expect(offerToday({ offer: offer({ from: null, until: null }), offerFreeToday: true })?.text).toBe('Haircut ₹120 today')
    expect(offerToday({ offer: offer(), offerFreeToday: false })).toBeNull()
    expect(offerToday({ offer: offer(), offerFreeToday: null })).toBeNull()
    expect(offerToday({ offer: offer({ lower: false }), offerFreeToday: true })).toBeNull()
    expect(offerToday({ offer: null, offerFreeToday: null })).toBeNull()
  })

  it('on the salon page: the days, and the hours only when set, on a 12-hour clock', () => {
    expect(offerWhen({ startsOn: '2026-12-29', endsOn: '2026-12-29', from: '10:00', until: '12:00' })).toBe('29 Dec, 10:00\u00a0AM to 12:00\u00a0PM')
    expect(offerWhen({ startsOn: '2026-11-12', endsOn: '2026-11-14', from: null, until: null })).toBe('12 Nov – 14 Nov')
    expect(offerWhen({ startsOn: '2026-12-01', endsOn: '2026-12-01' })).toBe('1 Dec')
  })

  it('names the service in the reader’s language', async () => {
    await setLanguage('hi')
    expect(offerToday({ offer: offer(), offerFreeToday: true })?.text).toMatch(/^हेयरकट .*₹120/)
    await setLanguage('en')
  })
})

describe('a salon’s hours now, from its page', () => {
  const page = { hours: [today, { weekday: 3, open: '10:00', close: '21:00' }], closedDates: [] as string[] }
  it('open, before opening, after closing, a weekly off and a holiday; null without hours', () => {
    expect(hoursToday(page, NOW)).toMatchObject({ openNow: true, closedToday: false })
    expect(hoursToday(page, Date.parse('2026-12-01T09:59:00+05:30'))).toMatchObject({ openNow: false, closedToday: false })
    expect(hoursToday(page, Date.parse('2026-12-01T21:00:00+05:30'))).toMatchObject({ openNow: false, closedToday: false })
    expect(hoursToday(page, Date.parse('2026-12-03T12:00:00+05:30'))).toMatchObject({ openNow: false, closedToday: true })
    expect(hoursToday({ ...page, closedDates: ['2026-12-01'] }, NOW)).toMatchObject({ openNow: false, closedToday: true })
    expect(hoursToday({ hours: [], closedDates: [] }, NOW)).toBeNull()
  })
  it('counts weekdays from Monday', () => {
    expect(weekdayOf('2026-11-30')).toBe(1)
    expect(weekdayOf('2026-12-06')).toBe(7)
  })
})

describe('distances', () => {
  it('are as the crow flies, with one decimal', () => {
    expect(kmBetween({ lat: 17.466, lng: 78.365 }, { lat: 17.466, lng: 78.365 })).toBe(0)
    expect(kmBetween({ lat: 17, lng: 78 }, { lat: 18, lng: 78 })).toBeCloseTo(111.2, 0)
    expect(kmText(0.4)).toBe('0.4')
    expect(kmText(1240.52)).toBe('1,240.5')
  })
})

describe('rating a visit', () => {
  it('is possible only until rateUntil', () => {
    const now = Date.parse('2026-11-10T06:00:00Z')
    expect(canRate(null, now)).toBe(false)
    expect(canRate('2026-11-24T06:00:00Z', now)).toBe(true)
    expect(canRate('2026-11-10T06:00:00Z', now)).toBe(false)
  })
})
