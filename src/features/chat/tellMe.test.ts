import { farAway } from '../../lib/salonCard'
import { forgetChatDrafts, useChatDraft, type ChatDraft } from './draft'
import { askIn, hasAsked, isAsk, markAsked, readSpot, spotText, TELL_ME } from './tellMe'

const yapral = { lat: 17.512, lng: 78.533 }
const pune = { lat: 18.52, lng: 73.857 }
const WORDS = 'Please tell me when a salon opens near me.\nMy area: \nLocation: 17.512, 78.533'
const EMPTY: ChatDraft = { text: '', topic: null, visit: null, about: null, tellMe: null }

beforeEach(() => {
  window.localStorage.clear()
  useChatDraft.setState({ userId: null, draft: EMPTY })
})

describe('how far the nearest is', () => {
  it.each([
    [400, 0, null], [5_000, 0, null], [5_400, 0, 5], [24_300, 30, 24], [128_400, 0, 128],
    // The point itself may be off: nothing is claimed that could be wrong
    [5_400, 900, null], [24_000, 20_000, null], [24_000, 3_000, 24],
  ])('%i m away, known to %i m: %s', (metres, accuracy, km) => expect(farAway(metres, accuracy)).toBe(km))
})

describe('"Tell me when one opens"', () => {
  it('is remembered for the area, for this person, and goes at sign-out', () => {
    markAsked('u1', yapral, 7)
    expect(hasAsked('u1', yapral)).toBe(true)
    expect(hasAsked('u1', { lat: 17.53, lng: 78.55 })).toBe(true)
    expect(hasAsked('u1', pune)).toBe(false)
    expect(hasAsked('u2', yapral)).toBe(false)
    expect([isAsk('u1', 7), isAsk('u1', 8), isAsk('u1', undefined)]).toEqual([true, false, false])
    forgetChatDrafts()
    expect(hasAsked('u1', yapral)).toBe(false)
  })

  it('never loses what was typed before: the request goes under it', () => {
    const visit = { bookingId: 'b1' } as never
    expect(askIn({ ...EMPTY, text: 'My bill was wrong ', topic: 'BOOKING', visit }, yapral, WORDS)).toEqual({ text: `My bill was wrong\n\n${WORDS}`, topic: 'BOOKING', visit, about: TELL_ME, tellMe: { ...yapral, words: WORDS } })
  })

  it('opened again it is as she left it; for another area, only untouched words are replaced', () => {
    const asked = { ...EMPTY, about: TELL_ME, tellMe: { ...yapral, words: WORDS } }
    expect(askIn({ ...asked, text: `${WORDS} Yapral` }, yapral, WORDS)).toEqual({ about: TELL_ME })
    expect(askIn({ ...asked, text: WORDS }, pune, 'Pune words').text).toBe('Pune words')
    expect(askIn({ ...asked, text: `${WORDS} Yapral` }, pune, 'Pune words').text).toBe(`${WORDS} Yapral\n\nPune words`)
  })

  it('all of it deleted: what is typed next is an ordinary message', () => {
    useChatDraft.getState().open('u1')
    useChatDraft.getState().change(askIn(EMPTY, yapral, WORDS))
    useChatDraft.getState().change({ text: '' })
    useChatDraft.getState().change({ text: 'How do I cancel?' })
    expect(useChatDraft.getState().draft).toMatchObject({ about: null, tellMe: null })
  })

  it('reads only a point from a link, never more exact than 100 m', () => {
    expect(readSpot(spotText(yapral))).toEqual(yapral)
    expect(readSpot('17.51234567,78.53312345')).toEqual(yapral)
    for (const bad of [null, '', 'here', '17.5', '17.5,78.5,1']) expect(readSpot(bad)).toBeNull()
  })
})
