import type { Booking, CantFind } from '../../api/types'
import { lostLeads, lostView } from './lost'

const START = Date.parse('2026-12-26T11:30:00Z')
const MIN = 60_000
const at = (minutes: number) => new Date(START + minutes * MIN).toISOString()
const none: CantFind = { state: 'NONE', canSend: false, sendFrom: at(-30), sendUntil: at(10), sentAt: null, seenAt: null, answeredAt: null, noAnswerAt: null, canSendAgain: false, wontCount: false, canMoveLater: false }
const view = (minutes: number, cantFind: Partial<CantFind> | null, status: Booking['status'] = 'CONFIRMED', failed = false) =>
  lostView({ status, cantFind: cantFind && { ...none, ...cantFind } }, START + minutes * MIN, failed)

describe('"I can\'t find the salon": what the box shows', () => {
  it('the button from half an hour before until the kept time ends, by the clock too', () => {
    expect(view(-31, {})).toBeNull()
    expect(view(-30, {})).toBe('ready')
    expect(view(9, {})).toBe('ready')
    expect(view(10, {})).toBeNull()
    // A phone's clock that is behind: the server's word
    expect(view(-32, { canSend: true })).toBe('ready')
    expect(view(-5, {}, 'CONFIRMED', true)).toBe('notSent')
  })
  it('the server’s states', () => {
    expect(view(-5, { state: 'SENT' })).toBe('waiting')
    expect(view(-5, { state: 'SEEN' })).toBe('waiting')
    expect(view(-5, { state: 'COMING_OUT' })).toBe('comingOut')
    expect(view(-5, { state: 'WILL_CALL' })).toBe('willCall')
    expect(view(-5, { state: 'NO_ANSWER' })).toBe('noAnswer')
  })
  it('the kept time over: said only when it doesn’t count, or was marked missed', () => {
    expect(view(11, { state: 'ENDED', wontCount: true })).toBe('overWontCount')
    expect(view(11, { state: 'ENDED' })).toBeNull()
    // Offline since: nobody is told to wait for an answer any more
    expect(view(11, { state: 'SENT' })).toBeNull()
    expect(view(11, { state: 'ENDED' }, 'NO_SHOW')).toBe('overCounts')
    expect(view(11, { state: 'ENDED', wontCount: true }, 'NO_SHOW')).toBe('overWontCount')
    expect(view(11, {}, 'NO_SHOW')).toBeNull()
    // A "missed" our team took away: it won't count, though nothing was ever sent
    expect(view(11, { wontCount: true }, 'NO_SHOW')).toBe('overWontCount')
  })
  it('nothing once started, cancelled or done, for a walk-in, or from an older backend', () => {
    for (const s of ['IN_SERVICE', 'COMPLETED', 'CANCELLED_BY_SALON', 'CANCELLED_BY_CUSTOMER'] as const) expect(view(-5, { state: 'COMING_OUT' }, s)).toBeNull()
    expect(view(-5, null)).toBeNull()
    expect(lostView({ status: 'CONFIRMED' }, START)).toBeNull()
  })
  it('"Get directions" stays the main button only while nothing else is next', () => {
    expect([null, 'ready', 'waiting'].map((v) => lostLeads(v as never))).toEqual([false, false, false])
    expect(['notSent', 'comingOut', 'willCall', 'noAnswer', 'overWontCount', 'overCounts'].every((v) => lostLeads(v as never))).toBe(true)
  })
})
