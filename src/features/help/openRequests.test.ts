import { describe, expect, it } from 'vitest'
import type { MyRequest } from '../../api/types'
import { aboutClosed, choosable, modeOf, openRequests, screenKey, targetFrom, validKey, type Context } from './openRequests'

const NOW = Date.parse('2026-12-12T10:00:00Z')
const DAY = 86_400_000

function req(id: string, status: MyRequest['status'], createdAt: string, over: Partial<MyRequest> = {}): MyRequest {
  return { id, number: `CLZ-${id}`, subject: `About ${id}`, status, createdAt, lastMessageAt: createdAt, lastReplyAt: null, source: 'CUSTOMER', dueBy: null, ...over }
}

const ctx = (over: Partial<Context> = {}): Context => ({ app: 'CUSTOMER', linkFilled: false, linkText: false, late: false, why: {}, now: NOW, ...over })

const a = req('1001', 'OPEN', '2026-12-10T10:00:00Z')
const b = req('1002', 'WAITING', '2026-12-11T10:00:00Z')
const c = req('1003', 'RESOLVED', '2026-12-11T12:00:00Z')

describe('open requests', () => {
  it('are the ones not resolved (with our team, or we replied), newest sent first', () => {
    expect(openRequests([a, b, c]).map((r) => r.id)).toEqual(['1002', '1001'])
    expect(openRequests(undefined)).toEqual([])
  })
  it('times written with different lengths keep their order (the same millisecond: .120 is before .120456)', () => {
    const shorter = req('1004', 'OPEN', '2026-12-11T10:00:00.120Z')
    const longer = req('1005', 'OPEN', '2026-12-11T10:00:00.120456Z')
    const whole = req('1006', 'OPEN', '2026-12-11T10:00:00Z')
    expect(openRequests([shorter, whole, longer]).map((r) => r.id)).toEqual(['1005', '1004', '1006'])
    expect(openRequests([whole, longer, shorter]).map((r) => r.id)).toEqual(['1005', '1004', '1006'])
  })
  it('sent at the same moment: the lower id first, as the backend (TicketStore.openOfRequester: created_at DESC, id)', () => {
    const at = '2026-12-11T10:00:00Z'
    const low = req('0a1b2c3d-0000-4000-8000-000000000001', 'OPEN', at)
    const high = req('f1e2d3c4-0000-4000-8000-000000000002', 'WAITING', at)
    expect(openRequests([a, high, low]).map((r) => r.id)).toEqual([low.id, high.id, a.id])
    expect(openRequests([low, a, high]).map((r) => r.id)).toEqual([low.id, high.id, a.id])
  })
})

describe('which may be chosen for them', () => {
  it('only this app\'s, not past due, written on in the last 7 days', () => {
    expect(choosable(a, { app: 'CUSTOMER', now: NOW })).toBe(true)
    expect(choosable({ ...a, source: 'PARTNER' }, { app: 'CUSTOMER', now: NOW })).toBe(false)
    expect(choosable({ ...a, source: 'WHATSAPP' }, { app: 'CUSTOMER', now: NOW })).toBe(false)
    expect(choosable({ ...a, dueBy: new Date(NOW - 1).toISOString() }, { app: 'CUSTOMER', now: NOW })).toBe(false)
    expect(choosable({ ...a, lastMessageAt: new Date(NOW - 8 * DAY).toISOString() }, { app: 'CUSTOMER', now: NOW })).toBe(false)
    expect(choosable({ ...a, source: undefined }, { app: 'CUSTOMER', now: NOW })).toBe(true)   // an older backend
  })
})

describe('where the message goes', () => {
  it('none open: a new request, as before', () => {
    expect(modeOf(undefined, [c], false, ctx())).toEqual({ kind: 'new' })
    expect(modeOf(undefined, [], false, ctx())).toEqual({ kind: 'new' })
  })

  it('one open from this app, recent: into it, without a tap', () => {
    expect(modeOf(undefined, [a, c], false, ctx())).toEqual({ kind: 'add', request: a })
  })

  it('one open but from another app, quiet, past due, or after a slow list: nothing chosen', () => {
    expect(modeOf(undefined, [{ ...a, source: 'PARTNER' }], false, ctx())).toEqual({ kind: 'choose' })
    expect(modeOf(undefined, [{ ...a, lastMessageAt: new Date(NOW - 8 * DAY).toISOString() }], false, ctx())).toEqual({ kind: 'choose' })
    expect(modeOf(undefined, [a], false, ctx({ late: true }))).toEqual({ kind: 'choose' })
  })

  it('a link that filled the subject in (a screen, a booking): nothing chosen; with words for the message: new', () => {
    expect(modeOf(undefined, [a], false, ctx({ linkFilled: true }))).toEqual({ kind: 'choose' })
    expect(modeOf(undefined, [a], false, ctx({ linkFilled: true, linkText: true }))).toEqual({ kind: 'new' })
  })

  it('several open: they choose; then into the one chosen (from any source)', () => {
    expect(modeOf(undefined, [a, b, c], false, ctx())).toEqual({ kind: 'choose' })
    const w = { ...b, source: 'WHATSAPP' as const }
    expect(modeOf({ id: w.id, number: w.number }, [a, w], false, ctx())).toEqual({ kind: 'add', request: w })
  })

  it('"It\'s about something else": a new request, whatever is open', () => {
    expect(modeOf('new', [a, b], false, ctx())).toEqual({ kind: 'new' })
    expect(modeOf('new', undefined, false, ctx())).toEqual({ kind: 'new' })
  })

  it('the chosen one is no longer open: a new request, saying it closed (or that it is not theirs)', () => {
    const chosen = { id: a.id, number: a.number, subject: a.subject }
    expect(modeOf(chosen, [b], false, ctx())).toEqual({ kind: 'new', fellBack: { number: 'CLZ-1001', subject: 'About 1001', why: 'closed' } })
    expect(modeOf(chosen, [b], false, ctx({ why: { [a.id]: 'gone' } }))).toEqual({ kind: 'new', fellBack: { number: 'CLZ-1001', subject: 'About 1001', why: 'gone' } })
    // Refused by the backend (409 TICKET_CLOSED) though the list still had it
    expect(modeOf(chosen, [a, b], false, ctx({ why: { [a.id]: 'closed' } }))).toMatchObject({ kind: 'new', fellBack: { why: 'closed' } })
  })

  it('list not read yet: waits; failed or too slow (offline, 503): the normal new-request form', () => {
    expect(modeOf(undefined, undefined, false, ctx())).toEqual({ kind: 'checking' })
    expect(modeOf(undefined, undefined, true, ctx())).toEqual({ kind: 'new' })
    expect(modeOf({ id: a.id, number: a.number }, undefined, true, ctx())).toEqual({ kind: 'new' })
  })
})

describe('the draft', () => {
  it('keeps a choice; anything else read back is no choice', () => {
    expect(targetFrom('new')).toBe('new')
    expect(targetFrom({ id: 't1', number: 'CLZ-1', subject: 'Refund' })).toEqual({ id: 't1', number: 'CLZ-1', subject: 'Refund' })
    expect(targetFrom({ id: 't1', number: 'CLZ-1' })).toEqual({ id: 't1', number: 'CLZ-1', subject: null })
    expect(targetFrom(undefined)).toBeUndefined()
    expect(targetFrom({ id: 5 })).toBeUndefined()
    expect(targetFrom('t1')).toBeUndefined()
  })
})

describe('the screen key', () => {
  it('is the path as a key, ids as :id, never the help pages', () => {
    expect(screenKey('/bookings')).toBe('bookings')
    expect(screenKey('/bookings/0b5f2c9e-1111-2222-3333-444455556666')).toBe('bookings/:id')
    expect(screenKey('/salon/day?date=2026-12-12')).toBe('salon/day')
    expect(screenKey('/')).toBeNull()
    expect(screenKey('/help/requests')).toBeNull()
    expect(screenKey(null)).toBeNull()
  })

  it('keeps an item short code (booking SB12…) but never a phone number or long id', () => {
    expect(screenKey('/bookings/SB7K3Q9X')).toBe('bookings/sb7k3q9x')
    expect(screenKey('/bookings/9876543210')).toBe('bookings/:id')
    expect(screenKey('/bookings/98765-43210')).toBe('bookings/:id')
    expect(screenKey('/bookings/abcdefghijklmnop1')).toBe('bookings/:id')
  })

  it('a `from` the backend would refuse is dropped', () => {
    expect(validKey('bookings/sb12')).toBe('bookings/sb12')
    expect(validKey('Bookings Page')).toBeNull()
    expect(validKey('/bookings')).toBeNull()
    expect(validKey('x'.repeat(61))).toBeNull()
    expect(validKey('')).toBeNull()
    expect(validKey(null)).toBeNull()
  })
})

describe('the subject after a closed one', () => {
  it('names it, at most 100 characters', () => {
    expect(aboutClosed('CLZ-1001', 'Refund', 'About {number}:')).toBe('About CLZ-1001: Refund')
    expect(aboutClosed('CLZ-1001', null, 'About {number}:')).toBe('About CLZ-1001:')
    expect(aboutClosed('CLZ-1001', 'x'.repeat(200), 'About {number}:')).toHaveLength(100)
  })
})
