import { isWalkInVisit } from './walkIn'

describe('a walk-in visit the salon added for this number', () => {
  it('has no booking number; a booking always has one', () => {
    expect(isWalkInVisit({ bookingNo: null })).toBe(true)
    expect(isWalkInVisit({ bookingNo: 'SB7K3Q9X' })).toBe(false)
  })
})
