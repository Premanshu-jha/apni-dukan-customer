import { noteOpenedLink, openedFromItsLink } from './flow'

describe('a salon page opened from its own link', () => {
  it('is the link Android handed over, with or without the last slash; nothing else', () => {
    noteOpenedLink('/salons/s1/')
    expect(openedFromItsLink('/salons/s1')).toBe(true)
    expect(openedFromItsLink('/salons/s2')).toBe(false)
    expect(openedFromItsLink('/saved')).toBe(false)
  })
})
