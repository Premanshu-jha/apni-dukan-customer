import { describe, expect, it } from 'vitest'
import { busyText, dayWords, levelText } from './busy'

// 2 Dec 2026, 9:00 AM in India
const NOW = new Date('2026-12-02T03:30:00Z')
const at = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00+05:30`).toISOString()

describe('busy labels', () => {
  it('today: the level and the next free time, without naming the day', () => {
    expect(busyText({ date: '2026-12-02', level: 'MANY', nextFree: at('2026-12-02', '11:30'), nextFreeTime: '11:30' }, NOW))
      .toEqual({ level: 'Many free times', next: 'Next free: 11:30 AM' })
    expect(busyText({ date: '2026-12-02', level: 'FILLING', nextFree: at('2026-12-02', '17:30'), nextFreeTime: '17:30' }, NOW))
      .toEqual({ level: 'Filling fast', next: 'Next free: 5:30 PM' })
  })

  it('full today names the day of the next free time, or says there is none this week', () => {
    expect(busyText({ date: '2026-12-02', level: 'FULL', nextFree: at('2026-12-03', '10:00'), nextFreeTime: '10:00' }, NOW))
      .toEqual({ level: 'Full today', next: 'Next free: Tomorrow 10:00 AM' })
    expect(busyText({ date: '2026-12-02', level: 'FULL', nextFree: null, nextFreeTime: null }, NOW))
      .toEqual({ level: 'Full today', next: 'No free time this week' })
  })

  it('a label about another day (today over or closed) names that day first', () => {
    expect(busyText({ date: '2026-12-03', level: 'MANY', nextFree: at('2026-12-03', '10:00'), nextFreeTime: '10:00' }, NOW))
      .toEqual({ level: 'Tomorrow: Many free times', next: 'Next free: 10:00 AM' })
    expect(busyText({ date: '2026-12-03', level: 'FULL', nextFree: at('2026-12-05', '10:00'), nextFreeTime: '10:00' }, NOW).level)
      .toBe('Tomorrow: Full')
  })

  it('day buttons: what a screen reader says, and nothing extra without colours', () => {
    expect(dayWords('Today', { date: '2026-12-02', level: 'FULL' })).toBe('Today, Full')
    expect(dayWords('Fri 4 Dec', { date: '2026-12-04', level: null })).toBe("Fri 4 Dec, Can't be booked")
    expect(dayWords('Today', undefined)).toBeUndefined()
    expect(levelText('FILLING')).toBe('Filling fast')
  })
})
