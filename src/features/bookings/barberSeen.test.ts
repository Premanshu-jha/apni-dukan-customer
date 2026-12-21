import { changedAgain } from './barberSeen'

describe('whether the salon changed the barber again', () => {
  beforeEach(() => localStorage.clear())

  it('the first change is not "again"; another barber later is, and stays so on a reload', () => {
    expect(changedAgain('u1', 'b1', 'imran')).toBe(false)
    expect(changedAgain('u1', 'b1', 'imran')).toBe(false)
    expect(changedAgain('u1', 'b1', 'suresh')).toBe(true)
    expect(changedAgain('u1', 'b1', 'suresh')).toBe(true)
  })

  it('another booking, and another person on the same phone, start afresh', () => {
    changedAgain('u1', 'b1', 'imran')
    expect(changedAgain('u1', 'b2', 'suresh')).toBe(false)
    expect(changedAgain('u2', 'b1', 'suresh')).toBe(false)
  })
})
