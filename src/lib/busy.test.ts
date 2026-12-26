import { describe, expect, it } from 'vitest'
import { dayWords, levelText } from './busy'

describe('busy labels', () => {
  it('day buttons: what a screen reader says, and nothing extra without colours', () => {
    expect(dayWords('Today', { date: '2026-12-02', level: 'FULL' })).toBe('Today, Full')
    expect(dayWords('Fri 4 Dec', { date: '2026-12-04', level: null })).toBe("Fri 4 Dec, Can't be booked")
    expect(dayWords('Today', undefined)).toBeUndefined()
    expect(levelText('FILLING')).toBe('Filling fast')
  })
})
