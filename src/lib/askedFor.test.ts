import { bookAgainLink, bookAgainState } from '../features/home/bookAgain'
import { canStillAsk } from './askedFor'

const her = { id: 'r2', name: 'Lakshmi', photoUrl: null }
const newPerson = { id: 'r2', name: 'Raju', photoUrl: null }
const ravi = { id: 'r1', name: 'Ravi', photoUrl: null }

describe('the one they chose, when the salon gave the booking to somebody else', () => {
  it('can be asked for again under their own id, but not once that profile is another person', () => {
    expect(canStillAsk({ barber: her, requestedBarber: her, barberChanged: false })).toBe(true)
    expect(canStillAsk({ barber: ravi, requestedBarber: her, barberChanged: true })).toBe(true)
    expect(canStillAsk({ barber: newPerson, requestedBarber: her, barberChanged: true })).toBe(false)
    // The new person kept, or only a name corrected: nothing changed as the server sees it
    expect(canStillAsk({ barber: newPerson, requestedBarber: her, barberChanged: false })).toBe(true)
    expect(canStillAsk({ barber: her, requestedBarber: null })).toBe(false)
  })

  it('Book again names nobody then: the link would open with the new person chosen', () => {
    const b = { salonId: 's1', services: [{ serviceId: 'v1' }] as never, barber: newPerson, requestedBarber: her, barberChanged: true }
    expect(bookAgainLink(b)).toBe('/salons/s1?services=v1')
    expect(bookAgainState(b)).toEqual({})
    expect(bookAgainLink({ ...b, barber: ravi })).toBe('/salons/s1?services=v1&barber=r2')
  })
})
