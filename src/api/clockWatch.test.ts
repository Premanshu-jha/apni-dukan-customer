import { readServerClock, serverNow } from '../lib/serverClock'
import { useSession } from '../store/session'
import { watchClock } from './clockWatch'
import type { Tokens } from './types'

const MIN = 60_000
const SERVER = Date.parse('2026-12-23T11:00:00+05:30')
const jwt = (at: number) => `x.${btoa(JSON.stringify({ iat: Math.floor(at / 1000) })).replace(/=+$/, '')}.x`
/** The server's own time: it runs on with the timers, whatever the phone's clock is set to */
let started = 0
const serverTime = () => SERVER + performance.now() - started
const tokens = (n: number): Tokens => ({
  accessToken: jwt(serverTime()), accessExpiresAt: '2030-01-01T00:00:00Z', refreshToken: `refresh-${n}`, refreshExpiresAt: '2030-01-01T00:00:00Z', newUser: false,
  user: { id: 'u1', phone: '9848012345', name: 'Riya', email: 'r@x.in', emailVerified: true, admin: false },
})
let asked: number
let answer: () => Response | Promise<Response>
let stop: () => void
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)

/** The app is open on a phone 20 minutes fast; then the phone puts itself right. */
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(SERVER + 20 * MIN)
  started = performance.now()
  asked = 0
  answer = () => new Response(JSON.stringify(tokens(asked + 1)), { status: 200 })
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
    expect(String(url)).toMatch(/\/auth\/refresh$/)
    asked++
    return answer()
  })
  useSession.getState().signIn(tokens(1))
  useSession.setState({ status: 'signedIn' })
  readServerClock(jwt(SERVER), Date.now(), Date.now())
  stop = watchClock()
})
afterEach(() => {
  stop()
  vi.restoreAllMocks()
  readServerClock(jwt(Date.now()), Date.now(), Date.now())
  vi.useRealTimers()
})
const putRight = () => vi.setSystemTime(serverTime())
const right = () => Math.abs(serverNow() - serverTime()) < 1500

describe('the phone’s clock is changed while the app is open', () => {
  it('nothing is asked for while it isn’t', async () => {
    await wait(10 * MIN)
    expect(asked).toBe(0)
  })

  it('one new token, within a quarter of a minute, and the time is right; then nothing more', async () => {
    putRight()
    await wait(15_000)
    expect([asked, right()]).toEqual([1, true])
    await wait(10 * MIN)
    expect(asked).toBe(1)
  })

  it('back in the app: at once', async () => {
    putRight()
    window.dispatchEvent(new Event('focus'))
    document.dispatchEvent(new Event('visibilitychange'))
    await wait(0)
    expect([asked, right()]).toEqual([1, true])
  })

  it.each([['no answer', () => Promise.reject(new TypeError('Failed to fetch'))], ['a busy server', () => new Response('{"code":"SERVICE_BUSY"}', { status: 503 })], ['too many', () => new Response('{"code":"TOO_MANY_REQUESTS"}', { status: 429 })]])(
    '%s: at most once a minute, nobody is signed out, and the time is right all the same', async (_, fails) => {
      answer = fails
      putRight()
      await wait(5 * MIN)
      expect(asked).toBeGreaterThan(1)
      expect(asked).toBeLessThanOrEqual(5)
      expect(useSession.getState()).toMatchObject({ status: 'signedIn', refreshToken: 'refresh-1' })
      expect(right()).toBe(true)
      answer = () => new Response(JSON.stringify(tokens(2)), { status: 200 })
      await wait(1.5 * MIN)
      const now = asked
      await wait(5 * MIN)
      expect(asked).toBe(now)
    })

  it('offline nothing is asked; back online, at once', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    putRight()
    await wait(5 * MIN)
    expect([asked, useSession.getState().status]).toEqual([0, 'signedIn'])
    online.mockReturnValue(true)
    window.dispatchEvent(new Event('online'))
    await wait(0)
    expect(asked).toBe(1)
  })

  it('signed out: nothing', async () => {
    useSession.getState().signOut()
    putRight()
    await wait(5 * MIN)
    expect(asked).toBe(0)
  })
})
