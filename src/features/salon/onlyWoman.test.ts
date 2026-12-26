import type { BarberCard } from '../../api/types'
import { canChoose, onlyWoman } from './BarberPicker'

const person = (id: string, woman: boolean): BarberCard => ({ id, name: id, photoUrl: null, bestAt: [], freeThatDay: null, woman })

describe('who can be chosen', () => {
  it('one man alone: nothing to choose; one woman alone: she is shown', () => {
    expect(canChoose({ choose: true, barbers: [person('ravi', false)] })).toBe(false)
    expect(canChoose({ choose: true, barbers: [person('lakshmi', true)] })).toBe(true)
    expect(onlyWoman({ choose: true, barbers: [person('lakshmi', true)] })?.id).toBe('lakshmi')
  })
  it('two or more: a choice, and nobody stands alone; the backend’s "no choice" is kept', () => {
    const two = [person('ravi', false), person('lakshmi', true)]
    expect(canChoose({ choose: true, barbers: two })).toBe(true)
    expect(onlyWoman({ choose: true, barbers: two })).toBeNull()
    expect(canChoose({ choose: false, barbers: two })).toBe(false)
    expect(canChoose(undefined)).toBe(false)
    expect(onlyWoman(undefined)).toBeNull()
  })
})
