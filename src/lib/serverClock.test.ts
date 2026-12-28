import { formatInTimeZone } from 'date-fns-tz'
import { lostView } from '../features/bookings/lost'
import { cancelIsLate } from '../features/bookings/lateCancel'
import { minutesUntil, todayIst } from './ist'
import { clockMoved, clockUnsure, latestNow, onServerClock, readServerClock, serverNow } from './serverClock'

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

  // (Fake timers: advanceTimersByTime moves both of the phone's clocks, setSystemTime only the one that can be set)
  describe('changed while the app is open (Sneha, F3)', () => {
    it('is the server to be asked: put back, or a wrong phone ahead; never for a right one, which only slept', () => {
      phone(0)
      vi.setSystemTime(SERVER + 60 * MIN)
      expect([clockMoved(), clockUnsure()]).toEqual([true, false])
      expect(serverNow()).toBe(SERVER + 60 * MIN)
      vi.setSystemTime(SERVER - 5 * MIN)
      expect(clockUnsure()).toBe(true)
      phone(20 * MIN)
      vi.setSystemTime(SERVER + 60 * MIN)
      expect(clockUnsure()).toBe(true)
    })

    it('20 minutes fast, then put right: at once the right time, also without internet', () => {
      phone(20 * MIN)
      vi.advanceTimersByTime(2 * MIN)
      expect(clockMoved()).toBe(false)
      vi.setSystemTime(SERVER + 2 * MIN)
      expect(clockMoved()).toBe(true)
      expect(Math.abs(serverNow() - (SERVER + 2 * MIN))).toBeLessThan(1500)
      // A visit at 11:50, free to cancel until 10:50: never called free
      expect(cancelIsLate({ startsAt: new Date(SERVER + 50 * MIN).toISOString(), lateCancelFrom: new Date(SERVER - 10 * MIN).toISOString() })).toBe(true)
      readServerClock(token((SERVER + 2 * MIN) / 1000), Date.now(), Date.now())
      expect(clockMoved()).toBe(false)
      expect(serverNow()).toBe(SERVER + 2 * MIN)
    })

    it('20 minutes fast, asleep for 3 hours and put right meanwhile: late rather than wrongly free, until the token comes', () => {
      phone(20 * MIN)
      const now = SERVER + 180 * MIN
      vi.setSystemTime(now)
      expect(clockMoved()).toBe(true)
      expect(latestNow()).toBe(now)
      expect(cancelIsLate({ startsAt: new Date(now + 50 * MIN).toISOString(), lateCancelFrom: new Date(now - 10 * MIN).toISOString() })).toBe(true)
    })

    it('a few seconds, as phones correct themselves all day: nothing', () => {
      phone(0)
      vi.setSystemTime(SERVER - 30_000)
      expect(clockMoved()).toBe(false)
      expect(serverNow()).toBe(SERVER - 30_000)
    })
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
