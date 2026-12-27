import { draftKey, forgetChatDrafts, outgoing, useChatDraft, type ChatDraft } from './draft'

beforeEach(() => {
  window.localStorage.clear()
  useChatDraft.setState({ userId: null, draft: { text: '', topic: null, visit: null, about: null, tellMe: null } })
})

describe('what was typed in the chat', () => {
  it('is kept for this person on this phone, and read back', () => {
    useChatDraft.getState().open('u1')
    useChatDraft.getState().change({ text: 'Half written', topic: 'BOOKING' })
    useChatDraft.setState({ userId: null })
    useChatDraft.getState().open('u1')
    expect(useChatDraft.getState().draft).toMatchObject({ text: 'Half written', topic: 'BOOKING' })
  })

  it('is never shown to another person on the same phone', () => {
    useChatDraft.getState().open('u1')
    useChatDraft.getState().change({ text: 'Private' })
    useChatDraft.getState().open('u2')
    expect(useChatDraft.getState().draft.text).toBe('')
  })

  it('an empty draft leaves nothing behind', () => {
    useChatDraft.getState().open('u1')
    useChatDraft.getState().change({ text: 'x' })
    useChatDraft.getState().clear()
    expect(window.localStorage.getItem(draftKey('u1'))).toBeNull()
  })

  it('words typed in the older "Write to us" and "My requests" come along once, nothing lost', () => {
    window.localStorage.setItem('ad.helpDraft.u1', JSON.stringify({ message: 'Old form words' }))
    window.localStorage.setItem('ad.requestDraft.u1.t1001', JSON.stringify('Reply I never sent'))
    useChatDraft.getState().open('u1')
    expect(useChatDraft.getState().draft.text).toBe('Old form words\n\nReply I never sent')
    expect(window.localStorage.getItem('ad.helpDraft.u1')).toBeNull()
    expect(window.localStorage.getItem('ad.requestDraft.u1.t1001')).toBeNull()
    expect(window.localStorage.getItem(draftKey('u1'))).toContain('Old form words')
  })

  it('signing out forgets drafts, recordings and what waited to be sent', () => {
    for (const k of ['ad.chatDraft.u1', 'ad.chatVoice.u1', 'ad.chatOut.u1', 'ad.helpDraft.u1']) window.localStorage.setItem(k, '1')
    window.localStorage.setItem('language', 'hi')
    forgetChatDrafts()
    expect(Object.keys(window.localStorage)).toEqual(['language'])
    expect(useChatDraft.getState().draft.text).toBe('')
  })
})

describe('what goes with a message', () => {
  const WORDS = 'Please tell me when a salon opens near me.\nLocation: 17.512, 78.533'
  const asked: ChatDraft = { text: WORDS, topic: null, visit: null, about: 'salons/tell-me', tellMe: { lat: 17.512, lng: 78.533, words: WORDS } }
  const place = { lat: 17.512, lng: 78.533 }

  it('the request untouched and alone needs no answer; with anything more it does', () => {
    expect(outgoing(asked, true, 0)).toEqual({ text: WORDS, topic: null, visit: null, about: 'salons/tell-me', tellMe: place, readyWords: true })
    expect(outgoing(asked, true, 1)).toMatchObject({ about: 'salons/tell-me', tellMe: place, readyWords: false })
    for (const text of [`${WORDS}\nMy area: Yapral`, `How do I pay?\n\n${WORDS}`]) expect(outgoing({ ...asked, text }, true, 0)).toMatchObject({ text, about: 'salons/tell-me', tellMe: place, readyWords: false })
  })

  it('written over, it goes as an ordinary message', () => {
    expect(outgoing({ ...asked, text: 'How do I change my number?' }, true, 0)).toEqual({ text: 'How do I change my number?', topic: null, visit: null, about: null, tellMe: null, readyWords: false })
  })

  it('a voice message sent before it takes neither the words nor the request’s key', () => {
    expect(outgoing(asked, false, 1)).toEqual({ text: '', topic: null, visit: null, about: null, tellMe: null, readyWords: false })
    expect(outgoing({ ...asked, tellMe: null, about: 'bookings' }, false, 1).about).toBe('bookings')
  })
})
