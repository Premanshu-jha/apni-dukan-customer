import { ordinal } from './LoyaltyTerms'

describe('the loyalty terms’ ordinal ({nth})', () => {
  it('is English’s in English: 1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st, 22nd, 23rd', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23].map((n) => ordinal(n, 'en'))).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd'])
  })
  it('is the number in the other languages until Lakshmi gives their forms', () => {
    expect(ordinal(6, 'hi')).toBe('6')
    expect(ordinal(6, 'te')).toBe('6')
  })
})
