import { describe, expect, it } from 'vitest'
import type { MyRequest } from '../../api/types'
import { addedText, modeOf, openRequests, targetFrom } from './openRequests'

function req(id: string, status: MyRequest['status'], createdAt: string, lastMessageAt = createdAt): MyRequest {
  return { id, number: `CLZ-${id}`, subject: `About ${id}`, status, createdAt, lastMessageAt, lastReplyAt: null }
}

const a = req('1001', 'OPEN', '2026-12-01T10:00:00Z', '2026-12-10T10:00:00Z')
const b = req('1002', 'WAITING', '2026-12-05T10:00:00Z')
const c = req('1003', 'RESOLVED', '2026-12-08T10:00:00Z')

describe('open requests', () => {
  it('are the ones not resolved (with our team, or we replied), newest sent first', () => {
    expect(openRequests([a, b, c]).map((r) => r.id)).toEqual(['1002', '1001'])
    expect(openRequests(undefined)).toEqual([])
  })
})

describe('where the message goes', () => {
  it('none open: a new request, as before', () => {
    expect(modeOf(undefined, [c], false)).toEqual({ kind: 'new' })
    expect(modeOf(undefined, [], false)).toEqual({ kind: 'new' })
  })

  it('one open: into it, without a tap', () => {
    expect(modeOf(undefined, [a, c], false)).toEqual({ kind: 'add', request: a })
  })

  it('several open: they choose; then into the one chosen', () => {
    expect(modeOf(undefined, [a, b, c], false)).toEqual({ kind: 'choose' })
    expect(modeOf({ id: a.id, number: a.number }, [a, b, c], false)).toEqual({ kind: 'add', request: a })
  })

  it('"It\'s about something else": a new request, whatever is open', () => {
    expect(modeOf('new', [a, b], false)).toEqual({ kind: 'new' })
    expect(modeOf('new', undefined, false)).toEqual({ kind: 'new' })
  })

  it('the chosen one resolved meanwhile: a new request, saying which one closed', () => {
    const resolved = { ...a, status: 'RESOLVED' as const }
    expect(modeOf({ id: a.id, number: a.number }, [resolved, b], false)).toEqual({
      kind: 'new',
      fellBack: { number: 'CLZ-1001', why: 'closed' },
    })
  })

  it('the chosen one no longer in their list (another account on this phone, or gone): a new request', () => {
    expect(modeOf({ id: 'someone-elses', number: 'CLZ-9' }, [b], false)).toEqual({
      kind: 'new',
      fellBack: { number: 'CLZ-9', why: 'gone' },
    })
  })

  it('list not read yet: waits; list failed (offline, 503): the normal new-request form', () => {
    expect(modeOf(undefined, undefined, false)).toEqual({ kind: 'checking' })
    expect(modeOf(undefined, undefined, true)).toEqual({ kind: 'new' })
    expect(modeOf({ id: a.id, number: a.number }, undefined, true)).toEqual({ kind: 'new' })
  })
})

describe('the draft', () => {
  it('keeps a choice; anything else read back is no choice', () => {
    expect(targetFrom('new')).toBe('new')
    expect(targetFrom({ id: 't1', number: 'CLZ-1' })).toEqual({ id: 't1', number: 'CLZ-1' })
    expect(targetFrom(undefined)).toBeUndefined()
    expect(targetFrom({ id: 5 })).toBeUndefined()
    expect(targetFrom('t1')).toBeUndefined()
  })
})

describe('the words added', () => {
  it('a subject goes as the first line; none, just the message', () => {
    expect(addedText(' Booking SB12 ', ' It happened again. ')).toBe('Booking SB12\nIt happened again.')
    expect(addedText('', 'It happened again.')).toBe('It happened again.')
    expect(addedText('Booking SB12', '  ')).toBe('Booking SB12')
  })
})
