import type { Chat, ChatEvent, ChatMessage } from '../../api/chat'
import { teamIsIn, timeline, waitsForFirstAnswer } from './timeline'

const msg = (seq: number, fromSupport: boolean, at: string, over: Partial<ChatMessage> = {}): ChatMessage => ({
  seq, fromSupport, supportName: fromSupport ? 'Neha' : null, body: `m${seq}`, at, files: [], requestNumber: 'CLZ-1001', topic: null, visit: null, seen: false, ...over,
})
const chat = (messages: ChatMessage[], events: ChatEvent[] = [], over: Partial<Chat> = {}): Chat => ({ messages, events, request: null, hasOlder: false, ...over })
const kinds = (c: Chat, read: number | null = null) => timeline(c, read).map((i) => i.kind)

describe('the conversation, top to bottom', () => {
  it('a day line above the first message of each day, with the request number only on the very first', () => {
    const items = timeline(chat([msg(1, false, '2026-12-10T05:00:00Z'), msg(2, true, '2026-12-10T06:00:00Z'), msg(3, false, '2026-12-11T05:00:00Z')]), null)
    expect(items.filter((i) => i.kind === 'day')).toEqual([
      { kind: 'day', date: '2026-12-10', number: 'CLZ-1001' },
      { kind: 'day', date: '2026-12-11', number: null },
    ])
  })

  it('no request number when older messages are above that are not loaded yet', () => {
    const items = timeline(chat([msg(31, false, '2026-12-10T05:00:00Z')], [], { hasOlder: true }), null)
    expect(items[0]).toEqual({ kind: 'day', date: '2026-12-10', number: null })
  })

  it('"New reply" stands above the first answer after what was read, once', () => {
    const c = chat([msg(1, false, '2026-12-10T05:00:00Z'), msg(2, true, '2026-12-10T06:00:00Z'), msg(3, true, '2026-12-10T06:01:00Z')])
    expect(kinds(c, 1)).toEqual(['day', 'message', 'new', 'message', 'message'])
    expect(kinds(c, Infinity)).toEqual(['day', 'message', 'message', 'message'])
    expect(kinds(c, null)).toEqual(['day', 'message', 'message', 'message'])
  })

  it('the name stands above the first of several answers from the same person only', () => {
    const items = timeline(chat([msg(1, true, '2026-12-10T05:00:00Z'), msg(2, true, '2026-12-10T05:01:00Z'), msg(3, true, '2026-12-10T05:02:00Z', { supportName: 'Ravi' })]), null)
    expect(items.filter((i) => i.kind === 'message').map((i) => i.kind === 'message' && i.named)).toEqual([true, false, true])
  })

  it('a solved line stays on the evening before, a reopened or new-question line stands inside the next day', () => {
    const events: ChatEvent[] = [
      { id: 1, type: 'SOLVED', number: 'CLZ-1001', at: '2026-12-10T06:00:00Z', beforeSeq: 3 },
      { id: 2, type: 'NEW_REQUEST', number: 'CLZ-1002', at: '2026-12-12T05:00:00Z', beforeSeq: 3 },
    ]
    const c = chat([msg(1, false, '2026-12-10T05:00:00Z'), msg(2, true, '2026-12-10T05:30:00Z'), msg(3, false, '2026-12-12T05:00:00Z', { requestNumber: 'CLZ-1002' })], events)
    expect(kinds(c)).toEqual(['day', 'message', 'message', 'solved', 'day', 'question', 'message'])
  })

  it('a line below the newest message: its hint shows only while writing still opens the request again', () => {
    const solved: ChatEvent = { id: 1, type: 'SOLVED', number: 'CLZ-1001', at: '2026-12-10T06:00:00Z', beforeSeq: null }
    const request = (writingReopens: boolean) => ({ id: 'r1', number: 'CLZ-1001', status: 'RESOLVED' as const, dueBy: null, resolvedAt: solved.at, writingReopens })
    const last = (writingReopens: boolean) => timeline(chat([msg(1, false, '2026-12-10T05:00:00Z')], [solved], { request: request(writingReopens) }), null).at(-1)
    expect(last(true)).toMatchObject({ kind: 'solved', now: true })
    expect(last(false)).toMatchObject({ kind: 'solved', now: false })
  })

  it('a line for messages not loaded yet waits for them', () => {
    const events: ChatEvent[] = [{ id: 1, type: 'REOPENED', number: 'CLZ-1001', at: '2026-12-10T06:00:00Z', beforeSeq: 5 }]
    expect(kinds(chat([msg(31, false, '2026-12-11T05:00:00Z')], events))).toEqual(['day', 'message'])
  })
})

describe('waiting for the first answer', () => {
  const request = (status: 'OPEN' | 'WAITING' | 'RESOLVED') => ({ id: 'r1', number: 'CLZ-1001', status, dueBy: null, resolvedAt: null, writingReopens: false })
  it('their message is the last word on an open request nobody answered', () => {
    expect(waitsForFirstAnswer(chat([msg(1, false, '2026-12-10T05:00:00Z')], [], { request: request('OPEN') }))).toBe(true)
  })
  it('not on another request than theirs ("Tell me when one opens" has its own)', () => {
    expect(waitsForFirstAnswer(chat([msg(1, false, '2026-12-10T05:00:00Z')], [], { request: { ...request('OPEN'), number: 'CLZ-1002' } }))).toBe(false)
  })
  it('not once we answered, nor when the last word is ours', () => {
    expect(waitsForFirstAnswer(chat([msg(1, false, '2026-12-10T05:00:00Z'), msg(2, true, '2026-12-10T05:05:00Z'), msg(3, false, '2026-12-10T05:06:00Z')], [], { request: request('OPEN') }))).toBe(false)
    expect(waitsForFirstAnswer(chat([msg(1, true, '2026-12-10T05:00:00Z')], [], { request: request('WAITING') }))).toBe(false)
  })
})

describe('when our team is in (India time)', () => {
  it('10 AM up to 7 PM', () => {
    expect(teamIsIn(new Date('2026-12-10T04:29:00Z'))).toBe(false)   // 9:59 AM
    expect(teamIsIn(new Date('2026-12-10T04:30:00Z'))).toBe(true)    // 10:00 AM
    expect(teamIsIn(new Date('2026-12-10T13:29:00Z'))).toBe(true)    // 6:59 PM
    expect(teamIsIn(new Date('2026-12-10T13:30:00Z'))).toBe(false)   // 7:00 PM
  })
})
