import { chatApi, withPage, type Chat, type ChatMessage } from './chat'

const m = (seq: number, over: Partial<ChatMessage> = {}): ChatMessage => ({
  seq, fromSupport: false, supportName: null, body: `m${seq}`, at: '2026-12-10T05:00:00Z', files: [], requestNumber: 'CLZ-1', topic: null, visit: null, seen: false, ...over,
})
const empty: Chat = { messages: [], events: [], request: null, hasOlder: false }

describe('joining pages of the conversation', () => {
  it('keeps each message once, in order, the later copy winning (Seen arrives on a message already shown)', () => {
    const a = withPage(empty, { messages: [m(1), m(2), m(3)] })
    const b = withPage(a, { messages: [m(3, { seen: true }), m(4)] })
    expect(b.messages.map((x) => x.seq)).toEqual([1, 2, 3, 4])
    expect(b.messages[2].seen).toBe(true)
  })

  it('older messages go above, and what says there is more above follows the page read last', () => {
    const a = withPage(empty, { messages: [m(31), m(32)] }, true)
    const b = withPage(a, { messages: [m(1), m(2)] }, false)
    expect(b.messages.map((x) => x.seq)).toEqual([1, 2, 31, 32])
    expect(b.hasOlder).toBe(false)
    expect(withPage(a, { messages: [m(33)] }).hasOlder).toBe(true)
  })

  it('a line comes again with its new place and replaces the earlier one', () => {
    const a = withPage(empty, { events: [{ id: 7, type: 'SOLVED', number: 'CLZ-1', at: 't', beforeSeq: null }] })
    const b = withPage(a, { events: [{ id: 7, type: 'SOLVED', number: 'CLZ-1', at: 't', beforeSeq: 9 }] })
    expect(b.events).toEqual([{ id: 7, type: 'SOLVED', number: 'CLZ-1', at: 't', beforeSeq: 9 }])
  })
})

describe('what is asked of the server', () => {
  it('sends only what there is, always with the one id of the message', async () => {
    const seen: Array<{ url: string; body: unknown }> = []
    const real = globalThis.fetch
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      seen.push({ url: String(url), body: init?.body ? JSON.parse(String(init.body)) : undefined })
      return new Response(JSON.stringify({ outcome: 'STARTED', request: null, message: m(1) }), { status: 201, headers: { 'Content-Type': 'application/json' } })
    }) as typeof fetch
    try {
      await chatApi.send({ clientMessageId: 'c1', message: 'Hello', fileIds: [], topic: null, bookingId: null, about: null })
      await chatApi.send({ clientMessageId: 'c2', message: '', fileIds: ['f1'], topic: 'BOOKING', bookingId: 'b1', about: 'bookings/b1' })
    } finally {
      globalThis.fetch = real
    }
    expect(seen[0].body).toEqual({ app: 'CUSTOMER', clientMessageId: 'c1', message: 'Hello' })
    expect(seen[1].body).toEqual({ app: 'CUSTOMER', clientMessageId: 'c2', fileIds: ['f1'], topic: 'BOOKING', bookingId: 'b1', about: 'bookings/b1' })
  })
})
