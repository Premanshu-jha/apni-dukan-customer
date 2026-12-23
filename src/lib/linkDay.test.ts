import { dayParam } from './linkDay'
import { codeFromLink, dayFromLink, forgetFromSalon, FROM_INSTALL_FOR_MS, keepFromSalon, waitingDay } from './fromSalon'

describe('the day a free-times link names', () => {
  it('takes a real date only', () => {
    expect(dayParam('2026-12-29')).toBe('2026-12-29')
    for (const bad of ['2026-02-30', 'tomorrow', '2026-1-2', '', null, undefined, 20261229]) expect(dayParam(bad)).toBeNull()
  })

  it("comes along with a salon's code, from a link or an install, and goes with it", () => {
    expect(codeFromLink('/?from=1042&day=2026-12-29')).toBe('1042')
    expect(dayFromLink('/?from=1042&day=2026-12-29')).toBe('2026-12-29')
    expect(dayFromLink('/?from=1042')).toBeNull()
    keepFromSalon('1042', FROM_INSTALL_FOR_MS, '2026-12-29', true)
    expect(waitingDay()).toEqual({ day: '2026-12-29', installed: true })
    keepFromSalon('1043', FROM_INSTALL_FOR_MS)
    expect(waitingDay()).toBeNull()
    forgetFromSalon()
  })
})
