import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AdView } from '../../api/featured'
import { seenCounter } from '../../lib/seenCounter'
import { useHiddenAds } from './hidden'
import { adCardInput, sharedCard } from './model'

const ad = (over: Partial<AdView> = {}) =>
  ({
    id: 'a1', salon: { id: 's1', name: 'Sri Sai', area: 'Yapral', city: 'Hyderabad' }, salonKind: 'MEN', design: 21,
    line: null, words: null, photoUrl: null, madeWithAi: false, seen: false,
    prices: [{ id: 'p1', name: 'Haircut', icon: 'HAIRCUT', durationMinutes: 30, pricePaise: 20000, priceIsFrom: false }],
    ...over,
  }) as AdView

afterEach(() => {
  vi.useRealTimers()
  useHiddenAds.getState().clear()
})

describe('an ad', () => {
  it('the picture that is shared says the day of its prices', () => {
    const input = adCardInput(ad(), 'en')
    expect(sharedCard(input, ad({ pricesOn: '2026-12-24' }), (d) => `Prices on ${d}`).note).toBe('Prices on 2026-12-24')
    expect(sharedCard(input, ad(), (d) => d).note).toBeUndefined()
  })

  it('"Our prices" with no price left draws "My salon", never an empty list', () => {
    expect(adCardInput(ad({ prices: [] }), 'en')).toMatchObject({ design: 20, line: 'NEW_HERE' })
  })

  it('what was seen is counted once a day, also in an app that stays open', async () => {
    vi.useFakeTimers()
    let day = '2026-12-24'
    const post = vi.fn(async () => {})
    const counter = seenCounter(post, () => day)
    for (const d of ['2026-12-24', '2026-12-24', '2026-12-25']) {
      day = d
      counter.seen('a1', 'SHOWN')
      await vi.advanceTimersByTimeAsync(3000)
    }
    expect(post).toHaveBeenCalledTimes(2)
  })

  it('a "no" holds for that day in India, "Undo" takes it back, and signing out forgets it', () => {
    vi.useFakeTimers({ now: new Date('2026-12-24T06:00:00Z') })
    const store = () => useHiddenAds.getState()
    store().hide('s1', 'Sri Sai', 'a1')
    store().quieten('s2')
    expect(store().quiet.map((q) => [q.salonId, q.day])).toEqual([['s1', '2026-12-24'], ['s2', '2026-12-24']])
    store().show('s1')
    expect(store().quiet.map((q) => q.salonId)).toEqual(['s2'])
    store().bookedAt('s1')
    store().clear()
    expect([store().salons, store().quiet, store().booked, store().undo]).toEqual([[], [], [], null])
  })
})
