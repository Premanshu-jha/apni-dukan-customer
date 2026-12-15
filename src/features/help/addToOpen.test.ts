import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/errors'
import type { MyRequest, MyRequestDetail } from '../../api/types'
import { addToOpen, within, type AddApi } from './addToOpen'

const open: MyRequest = { id: 't1', number: 'CLZ-1001', subject: 'Refund', status: 'OPEN', createdAt: '2026-12-12T09:00:00Z', lastMessageAt: '2026-12-12T09:00:00Z', source: 'CUSTOMER' }
const detail = (body: string, files = 0): MyRequestDetail => ({
  ticket: open,
  messages: [{ seq: 1, fromSupport: false, supportName: null, body, attachments: 0, at: '2026-12-12T09:05:00Z', files: Array.from({ length: files }, (_, i) => ({ id: `f${i}`, contentType: 'image/jpeg', sizeBytes: 1, name: null, url: null, removed: false })) }],
})

function fake(over: Partial<AddApi> = {}): AddApi & { added: number } {
  const api = {
    added: 0,
    openMine: vi.fn(async () => [open]),
    one: vi.fn(async () => detail('Earlier words')),
    add: vi.fn(async (_id: string, message: string) => {
      api.added++
      return detail(message)
    }),
    ...over,
  }
  return api
}

afterEach(() => vi.unstubAllGlobals())

describe('adding to an open request', () => {
  it('re-checks, then adds once', async () => {
    const api = fake()
    const out = await addToOpen(api, open, 'More words', [], 'bookings')
    expect(out.kind).toBe('added')
    expect(api.add).toHaveBeenCalledWith('t1', 'More words', [], 'bookings')
  })

  it('no longer open: nothing sent; closed (still readable) or gone (404)', async () => {
    const closed = fake({ openMine: vi.fn(async () => []) })
    expect(await addToOpen(closed, open, 'More words', [], null)).toMatchObject({ kind: 'fellBack', why: 'closed' })
    expect(closed.added).toBe(0)
    const gone = fake({ openMine: vi.fn(async () => []), one: vi.fn(async () => { throw new ApiError(404, { code: 'NOT_FOUND', message: 'Ticket not found' }) }) })
    expect(await addToOpen(gone, open, 'More words', [], null)).toMatchObject({ kind: 'fellBack', why: 'gone' })
  })

  it('409 TICKET_CLOSED and 429 TOO_MANY_REOPENS fall back to a new request; 404 says not theirs', async () => {
    for (const code of ['TICKET_CLOSED', 'TOO_MANY_REOPENS']) {
      const api = fake({ add: vi.fn(async () => { throw new ApiError(code === 'TICKET_CLOSED' ? 409 : 429, { code, message: 'x' }) }) })
      expect(await addToOpen(api, open, 'More words', [], null)).toEqual({ kind: 'fellBack', why: 'closed' })
    }
    const api = fake({ add: vi.fn(async () => { throw new ApiError(404, { code: 'NOT_FOUND', message: 'x' }) }) })
    expect(await addToOpen(api, open, 'More words', [], null)).toEqual({ kind: 'fellBack', why: 'gone' })
  })

  it('a slow or failing re-check never blocks the add', async () => {
    const api = fake({ openMine: vi.fn(async () => { throw new ApiError(503, { code: 'SERVICE_BUSY', message: 'busy' }) }) })
    expect((await addToOpen(api, open, 'More words', [], null)).kind).toBe('added')
  })

  it('the answer lost (status 0) but the message arrived: counted as sent, never sent twice', async () => {
    const api = fake({
      add: vi.fn(async () => { throw ApiError.network() }),
      one: vi.fn(async () => detail('More words', 1)),
    })
    expect(await addToOpen(api, open, 'More words', ['f0'], null)).toMatchObject({ kind: 'added' })
  })

  it('the answer lost and the message is not there: may be sent again; offline: says so and sends nothing', async () => {
    const api = fake({ add: vi.fn(async () => { throw ApiError.network() }) })
    expect((await addToOpen(api, open, 'More words', [], null)).kind).toBe('failed')
    vi.stubGlobal('navigator', { onLine: false })
    const off = fake()
    expect(await addToOpen(off, open, 'More words', [], null)).toEqual({ kind: 'offline' })
    expect(off.openMine).not.toHaveBeenCalled()
    expect(off.add).not.toHaveBeenCalled()
  })
})

describe('a follow-up read', () => {
  afterEach(() => vi.useRealTimers())

  it('gives up on its own timer even when the call never ends, and aborts it', async () => {
    vi.useFakeTimers()
    let aborted = false
    const hanging = (signal: AbortSignal) =>
      new Promise<string>(() => {
        signal.addEventListener('abort', () => (aborted = true))
      })
    const result = within(3_000, hanging)
    await vi.advanceTimersByTimeAsync(3_000)
    await expect(result).resolves.toBeNull()
    expect(aborted).toBe(true)
  })

  it('answers with the value when it comes in time', async () => {
    await expect(within(3_000, async () => 'ok')).resolves.toBe('ok')
  })
})
