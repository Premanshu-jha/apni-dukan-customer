import type { ChatEvent } from '../../api/chat'
import { farAway } from '../../lib/salonCard'
import { forgetChatDrafts, useChatDraft, type ChatDraft } from './draft'
import { askIn, asks, forgetOver, hasAsked, holdsPlace, isAsk, isOver, markAsked, readSpot, spotText, TELL_ME } from './tellMe'

const yapral = { lat: 17.512, lng: 78.533 }
const pune = { lat: 18.52, lng: 73.857 }
const WORDS = 'Please tell me when a salon opens near me.\nLocation: 17.512, 78.533'
const message = (seq: number, at = new Date().toISOString()) => ({ seq, requestNumber: `CLZ-${seq}`, at })
const event = (id: number, type: ChatEvent['type'], number: string): ChatEvent => ({ id, type, number, at: new Date().toISOString(), beforeSeq: null })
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
    markAsked('u1', yapral, message(7))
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

  it('ends when the chat says so: she was told, or the request ended by itself (L1)', () => {
    markAsked('u1', yapral, message(7))
    markAsked('u1', pune, message(8))
    forgetOver('u1', [event(1, 'NEW_REQUEST', 'CLZ-7'), event(2, 'SOLVED', 'CLZ-1')])
    expect(hasAsked('u1', yapral)).toBe(true)
    forgetOver('u1', [event(3, 'SOLVED', 'CLZ-7')])
    expect([hasAsked('u1', yapral), isAsk('u1', 7), hasAsked('u1', pune)]).toEqual([false, false, true])
    expect(isOver([event(3, 'SOLVED', 'CLZ-7'), event(4, 'REOPENED', 'CLZ-7')], 'CLZ-7')).toBe(false)
  })

  it('ends after 12 months, when our team no longer has it (L1)', () => {
    const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()
    markAsked('u1', yapral, message(7, ago(364)))
    markAsked('u1', pune, message(8, ago(366)))
    expect([hasAsked('u1', yapral), hasAsked('u1', pune)]).toEqual([true, false])
  })

  it('is asked only while the app’s own words are there (F2)', () => {
    const tellMe = { ...yapral, words: WORDS }
    for (const text of [WORDS, `My bill was wrong\n\n${WORDS}`, 'Please tell me when a salon opens near me', WORDS.replace('Location', 'Yapral. Location'), WORDS.replace('when a', 'when  a')]) expect(asks({ text, tellMe })).toBe(true)
    for (const text of ['How do I change my number?', '', 'Location: 17.512, 78.533', 'Please tell me when']) expect(asks({ text, tellMe })).toBe(false)
    expect(asks({ text: WORDS, tellMe: null })).toBe(false)
    // Asked again after writing over it: the request goes under what she wrote
    expect(askIn({ ...EMPTY, about: TELL_ME, tellMe, text: 'How do I pay?' }, yapral, WORDS).text).toBe(`How do I pay?\n\n${WORDS}`)
  })

  it('the place in the words is known, in each language’s own line', () => {
    const all = Object.values(import.meta.glob<{ addSalonsHelpText: string }>('../../i18n/*/salon.json', { eager: true, import: 'default' }))
    expect(all).toHaveLength(6)
    for (const { addSalonsHelpText } of all) {
      const lines = addSalonsHelpText.split('\n')
      // The area to fill in, then the place: only the second goes with this request (Kabir)
      expect(lines).toHaveLength(2)
      expect(lines[1]).toContain('{lat}, {lng}')
      expect(holdsPlace(lines[1].replace('{lat}', '17.512').replace('{lng}', '78.533'))).toBe(true)
    }
    for (const text of ['', 'My booking SB7K3Q9X at 11.30, 2 people', '₹150.500, ok']) expect(holdsPlace(text)).toBe(false)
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
