import { render, screen } from '@testing-library/react'
import { SalonSays, saysLine } from './SalonSays'

const t = (key: string) => key

describe('The salon says', () => {
  it('a ready line has our words, the owner’s own stay as typed, and a code we don’t know is never shown', () => {
    expect(saysLine({ readyLine: 'ready3', ownWords: null }, t)).toBe('says.ready3')
    expect(saysLine({ readyLine: null, ownWords: 'Since 1998' }, t)).toBe('Since 1998')
    expect(saysLine({ readyLine: 'ready9', ownWords: null }, t)).toBeNull()
    expect(saysLine(null, t)).toBeNull()
    expect(saysLine(undefined, t)).toBeNull()
  })

  it('nothing told, or only what this app has no words for: no box; "women staff" alone isn’t one either', () => {
    const { container } = render(<SalonSays salon={{ says: { readyLine: 'ready9', ownWords: null }, knownFor: [], goodToKnow: ['WOMEN_STAFF', 'SWIMMING_POOL'] }} onKnownFor={() => {}} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('what we have words for is shown, in our order', () => {
    render(<SalonSays salon={{ says: null, knownFor: [], goodToKnow: ['SWIMMING_POOL', 'PARKING', 'AC'] }} onKnownFor={() => {}} />)
    expect(screen.getAllByRole('listitem').map((x) => x.textContent)).toEqual(['AC', 'Parking'])
  })
})
