import { formatInTimeZone } from 'date-fns-tz'
import { lostView } from '../features/bookings/lost'
import { cancelIsLate } from '../features/bookings/lateCancel'
import { minutesUntil, todayIst } from './ist'
import { onServerClock, readServerClock, serverNow } from './serverClock'

const MIN = 60_000
/** The server's time: Wednesday 23 December 2026, 11:00 in India. */
const SERVER = Date.parse('2026-12-23T11:00:00+05:30')
const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
// ("?>~" gives the - and _ of base64url)
const token = (iat: unknown) => `${b64({ alg: 'HS256' })}.${b64({ sub: '?>~?>~', iat })}.x`
/** A phone `ahead` ms ahead gets a token; the answer took `took` ms. */
function phone(ahead: number, took = 200) {
  vi.setSystemTime(SERVER + ahead)
  readServerClock(token(SERVER / 1000), Date.now() - took, Date.now())
}

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  phone(0)   // back to right
  vi.useRealTimers()
})

describe('the time by the server', () => {
  it.each([['15 minutes fast', 15 * MIN], ['15 minutes slow', -15 * MIN], ['set by hand in the wrong time zone (5½ hours)', -330 * MIN]])('a phone %s', (_, ahead) => {
    phone(ahead)
    expect(Math.abs(serverNow() - SERVER)).toBeLessThan(1500)
    vi.setSystemTime(SERVER + ahead + 10 * MIN)
    expect(Math.abs(serverNow() - (SERVER + 10 * MIN))).toBeLessThan(1500)
    expect(Math.abs(onServerClock(SERVER + ahead) - SERVER)).toBeLessThan(1500)
  })

  it('a right phone is left alone, however slow the answer', () => {
    phone(0, 0)
    expect(serverNow()).toBe(SERVER)
    phone(25_000, 30_000)   // made at the start of a 30-second answer
    expect(serverNow()).toBe(SERVER + 25_000)
  })

  it('set right again: the next token says so', () => {
    phone(20 * MIN)
    phone(0)
    expect(serverNow()).toBe(SERVER)
  })

  it('an answer without a token, or one that can’t be read, changes nothing', () => {
    phone(15 * MIN)
    const before = serverNow()
    for (const t of [undefined, null, 'access-1', 'a.b.c', token('soon'), token(0), 12]) readServerClock(t, Date.now(), Date.now())
    expect(serverNow()).toBe(before)
  })
})

describe('what follows from it (Sneha, QA10)', () => {
  const at = (minutes: number) => new Date(SERVER + minutes * MIN).toISOString()
  const visit = {
    status: 'CONFIRMED' as const, salonSaysYes: false,
    cantFind: { state: 'NONE', canSend: true, sendFrom: at(-25), sendUntil: at(15), wontCount: false } as never,
  }

  it('fast: "I can\'t find the salon" stays while the salon waits', () => {
    phone(20 * MIN)
    expect(lostView(visit, Date.now())).toBeNull()   // by the phone's own clock it was over
    expect(lostView(visit, serverNow())).toBe('ready')
  })

  it('slow: a late cancel is never called free, and the minutes to go are right', () => {
    phone(-15 * MIN)
    expect(cancelIsLate({ startsAt: at(55), lateCancelFrom: at(-5) })).toBe(true)
    expect(minutesUntil(at(55))).toBe(55)
  })

  it('today is India’s today, whatever the phone says', () => {
    phone(14 * 60 * MIN)
    expect(formatInTimeZone(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd')).toBe('2026-12-24')
    expect(todayIst()).toBe('2026-12-23')
  })
})
