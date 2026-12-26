import { beforeEach, describe, expect, it } from 'vitest'
import { ApiError } from '../api/errors'
import { resetLanguageForTests, setLanguage, t } from '../i18n'
import { waitEndsText, addressProblems, addressSearchOff, canSearchAddress, searchQuery, fillEmpty, insideIndia, metresBetween, precisionHint, resetAddressSearch, round3, round6, searchFailure, searchMessageText, zoomFor } from './addressPin'

/** A failure as the screen shows it: hidden, or its words. */
function shown(e: unknown) {
  const f = searchFailure(e)
  return f.hide ? f : { hide: false, text: searchMessageText(f.message) }
}

const address = { addressLine: 'Shop 12, Ithum Tower', area: 'Sector 62', city: 'Noida', pincode: '201309' }

describe('Find on map (a saved place)', () => {
  beforeEach(() => resetAddressSearch())

  it('needs the address, area, city and a 6-digit pincode, as the backend checks them', () => {
    expect(canSearchAddress(address)).toBe(true)
    // The house or flat line isn't needed to search (the area stands in for it)
    expect(canSearchAddress({ ...address, addressLine: '4' })).toBe(true)
    expect(canSearchAddress({ ...address, addressLine: '' })).toBe(true)
    expect(searchQuery({ ...address, addressLine: ' ' })).toEqual({ ...address, addressLine: address.area.trim(), area: address.area.trim(), city: address.city.trim(), pincode: address.pincode.trim() })
    expect(searchQuery({ ...address, addressLine: ' 4B ' }).addressLine).toBe('4B')
    expect(canSearchAddress({ ...address, addressLine: '4B' })).toBe(true)
    expect(canSearchAddress({ ...address, area: ' ' })).toBe(false)
    expect(canSearchAddress({ ...address, city: 'N' })).toBe(false)
    expect(canSearchAddress({ ...address, pincode: '01309' })).toBe(false)
    expect(canSearchAddress({ ...address, pincode: '20130' })).toBe(false)
    expect(canSearchAddress({ ...address, pincode: ' 201309 ' })).toBe(true)
  })

  it('tells the customer to check an exact pin and to drag a rough one', () => {
    expect(precisionHint('EXACT')).toBe('Check the pin is on your building.')
    expect(precisionHint('STREET')).toBe("This is only close by. Drag the pin onto your building.")
    expect(precisionHint('AREA')).toBe("This is only close by. Drag the pin onto your building.")
  })

  it('hides the button for the visit when the backend has it turned off', () => {
    expect(addressSearchOff()).toBe(false)
    expect(searchFailure(new ApiError(503, { code: 'GEOCODING_OFF', message: 'x' }))).toEqual({ hide: true })
    expect(addressSearchOff()).toBe(true)
  })

  it('says what went wrong in plain words', () => {
    expect(shown(new ApiError(404, { code: 'ADDRESS_NOT_FOUND', message: 'x' }))).toEqual({
      hide: false,
      text: "Couldn't find that address. Check the pincode and area, or use your current location.",
    })
    expect(shown(new ApiError(429, { code: 'TRY_LATER', message: 'x' }, 61))).toEqual({
      hide: false,
      text: 'Many address searches in a short time. Try again in 2 minutes, or use your current location.',
    })
    expect(shown(new ApiError(429, { code: 'TRY_LATER', message: 'x' }, 30))).toEqual({
      hide: false,
      text: 'Many address searches in a short time. Try again in 1 minute, or use your current location.',
    })
    expect(searchFailure(new ApiError(429, { code: 'TRY_LATER', message: 'x' }, 80_000)).hide).toBe(false)
    expect((shown(new ApiError(429, { code: 'TRY_LATER', message: 'x' }, 80_000)) as { text: string }).text).toMatch(
      /^You've used your searches for new addresses for now\. Try again after (tomorrow, )?\d{1,2}:\d{2}\s[AP]M, or use your current location\.$/,
    )
    const down = "Address search isn't working right now. Use your current location, or try again later."
    expect(shown(new ApiError(503, { code: 'GEOCODING_UNAVAILABLE', message: 'x' }))).toEqual({ hide: false, text: down })
    expect(shown(ApiError.network())).toEqual({ hide: false, text: down })
    expect(shown(new Error('boom'))).toEqual({ hide: false, text: down })
    expect(addressSearchOff()).toBe(false)
  })

  it('asks to check the fields when the backend still refuses them', () => {
    const refused = new ApiError(400, { code: 'VALIDATION_FAILED', message: 'x', details: { pincode: 'must be a 6-digit pincode' } })
    expect(shown(refused)).toEqual({
      hide: false,
      text: 'Check the address, area, city and pincode above, then try again.',
    })
  })

  it('starts the map closer the more exact the pin is', () => {
    expect(zoomFor('EXACT')).toBe(18)
    expect(zoomFor('STREET')).toBe(17)
    expect(zoomFor('AREA')).toBe(15)
  })
})

describe('filling the address from the GPS point', () => {
  const at = { addressLine: 'Ithum Tower, Sector 62 Road', area: 'Sector 62', city: 'Noida', pincode: '201309', formattedAddress: 'x' }
  const blank = { name: 'Shine', addressLine: '', area: '', city: '', pincode: '' }

  it('fills every empty address field and nothing else', () => {
    expect(fillEmpty(blank, at)).toEqual({ name: 'Shine', addressLine: 'Ithum Tower, Sector 62 Road', area: 'Sector 62', city: 'Noida', pincode: '201309' })
  })

  it('never overwrites what the customer typed', () => {
    const typed = { ...blank, addressLine: 'Shop 12', city: 'Delhi' }
    expect(fillEmpty(typed, at)).toEqual({ ...typed, area: 'Sector 62', pincode: '201309' })
  })

  it('leaves out what Google didn’t give, or a pincode that isn’t one, and says when nothing changed', () => {
    expect(fillEmpty(blank, { ...at, addressLine: '', pincode: '5000' })).toEqual({ ...blank, area: 'Sector 62', city: 'Noida' })
    const full = { ...blank, addressLine: 'a', area: 'b', city: 'c', pincode: '110001' }
    expect(fillEmpty(full, at)).toBe(full)
    expect(fillEmpty({ ...blank, area: '  ' }, { ...at, area: '' }).area).toBe('  ')
  })
})

describe('the address and the pin, as the backend checks them', () => {
  it('names each field that is missing, the way the form shows it', () => {
    expect(addressProblems({ addressLine: ' ', area: 'K', city: '', pincode: '12345' })).toEqual({
      addressLine: 'Enter your house or flat number and street.',
      area: 'Enter the area.',
      city: 'Enter the city.',
      pincode: 'Enter the 6-digit pincode.',
    })
    expect(addressProblems({ addressLine: '4B', area: 'Kondapur', city: 'Hyderabad', pincode: '500084' })).toEqual({})
  })

  it('takes India only, six decimals, and measures how far the pin moved', () => {
    expect(insideIndia(17.46, 78.36)).toBe(true)
    expect(insideIndia(51.5, -0.12)).toBe(false)
    expect(insideIndia(5.99, 78)).toBe(false)
    expect(round6(17.4651234)).toBe(17.465123)
    expect(metresBetween({ lat: 17.4651, lng: 78.3644 }, { lat: 17.4651, lng: 78.3644 })).toBe(0)
    expect(metresBetween({ lat: 17.4651, lng: 78.3644 }, { lat: 17.4660, lng: 78.3644 })).toBe(100)
  })
})

describe('when the day\'s address searches come back', () => {
  // 22:30 India time on 11 Nov (17:00 UTC)
  const now = new Date('2026-11-11T17:00:00Z')

  it('is a time today, or tomorrow with its time (a 24-hour window from the first search, not midnight)', () => {
    expect(waitEndsText(2 * 3600, now)).toBe('tomorrow, 12:30\u00a0AM')
    expect(waitEndsText(45 * 60, now)).toBe('11:15\u00a0PM')
    expect(waitEndsText(11 * 3600, now)).toBe('tomorrow, 9:30\u00a0AM')
  })

  it('in another language: the app\'s own time words; a message already shown is worded again', async () => {
    const failure = searchFailure(new ApiError(429, { code: 'TRY_LATER', message: 'x' }, 45 * 60 + 3600), now)
    if (failure.hide) throw new Error('shown')
    expect(searchMessageText(failure.message, now)).toMatch(/12:15\sAM/)
    await setLanguage('te')
    try {
      expect(waitEndsText(45 * 60, now)).toBe(t('misc.clockPm', { time: '11:15' }))
      const text = searchMessageText(failure.message, now)
      expect(text).toContain(t('misc.clockAm', { time: '12:15' }))
      expect(text).not.toMatch(/searches/)
    } finally {
      resetLanguageForTests()
    }
  })
})

it('to 100 m for a web address: never more than 80 m off in India, so a card’s "0.8 km" stays right to about 0.1', () => {
  expect([round3(17.450123), round3(78.501234)]).toEqual([17.45, 78.501])
  for (const lat of [8.0005, 17.4504999, 28.6274999, 37.0005]) {
    for (const lng of [68.5005, 78.5014999, 97.1004999]) expect(metresBetween({ lat, lng }, { lat: round3(lat), lng: round3(lng) })).toBeLessThanOrEqual(80)
  }
})
