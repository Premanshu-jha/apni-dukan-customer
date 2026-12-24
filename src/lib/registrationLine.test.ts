import { registrationLine } from './registrationLine'

describe('the registration line', () => {
  it('names the paper and its number, never "registered"', () => {
    expect(registrationLine({ paper: 'UDYAM', number: 'UDYAM-TS-02-0012345' })).toBe('Business registration: Udyam, UDYAM-TS-02-0012345')
    expect(registrationLine({ paper: 'TRADE_LICENCE' })).toBe('Trade licence: yes')
    expect(registrationLine({ paper: 'NONE_GIVEN' })).toBe('Business registration: none given by the salon')
    for (const unknown of [{ paper: 'NOT_TOLD' }, { paper: 'SOMETHING_NEW' }, undefined]) {
      expect(registrationLine(unknown)).toBe("Business registration: the salon hasn't told us yet")
    }
  })
})
