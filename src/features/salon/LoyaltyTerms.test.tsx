import { ordinal } from './LoyaltyTerms'

describe('the loyalty terms’ ordinal ({nth})', () => {
  it('is English’s in English: 1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st, 22nd, 23rd', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23].map((n) => ordinal(n, 'en'))).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd'])
  })
  it('is each language’s own form, as its rewardTerms sentence needs (Lakshmi)', () => {
    expect([1, 2, 3, 4, 5, 6, 10, 21].map((n) => ordinal(n, 'hi'))).toEqual(['पहली', 'दूसरी', 'तीसरी', 'चौथी', '5वीं', '6वीं', '10वीं', '21वीं'])
    expect([1, 2, 3, 4, 6, 10].map((n) => ordinal(n, 'mr'))).toEqual(['पहिल्या', 'दुसऱ्या', 'तिसऱ्या', 'चौथ्या', '6व्या', '10व्या'])
    expect([3, 6].map((n) => ordinal(n, 'te'))).toEqual(['3వ', '6వ'])
    expect([3, 6].map((n) => ordinal(n, 'ta'))).toEqual(['3-வது', '6-வது'])
    expect([3, 6].map((n) => ordinal(n, 'kn'))).toEqual(['3ನೇ', '6ನೇ'])
  })
})
