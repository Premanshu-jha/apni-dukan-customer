import { readServerClock, serverNow } from '../lib/serverClock'
import { useSession } from '../store/session'
import { api, refreshSession, refreshUnanswered } from './client'
import { watchClock } from './clockWatch'
import type { Tokens } from './types'

const SEC = 1000
const MIN = 60_000
const SERVER = Date.parse('2026-12-23T11:00:00+05:30')
const jwt = (at: number, n = 0) => `x.${btoa(JSON.stringify({ iat: Math.floor(at / 1000), n })).replace(/=+$/, '')}.x`

/** The server's own time: it runs on, whatever the phone's clock is set to, also while the phone sleeps. */
let started = 0
let slept = 0
const serverTime = () => SERVER + performance.now() - started + slept
const tokens = (n: number): Tokens => ({
  accessToken: jwt(serverTime(), n), accessExpiresAt: '2030-01-01T00:00:00Z', refreshToken: `refresh-${n}`, refreshExpiresAt: '2030-01-01T00:00:00Z', newUser: false,
  user: { id: 'u1', phone: '9848012345', name: 'Riya', email: 'r@x.in', emailVerified: true, admin: false },
})

/** AuthService.refresh (749d40c6): each token works once; swapped, it gives another pair for 30 s while its successor is unused; then 401. */
let swapped: Map<string, { at: number; next: string }>
let ended: Set<string>
let asked: Array<{ at: number; token: string }>
let everywhere: number
let made: number
/** What becomes of the next answers: lost after the swap, refused by a busy server, or never sent */
let next: Array<'lost' | 'busy' | 'many' | 'unsent'>
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
function refresh(token: string): Response {
  const fate = next.shift()
  if (fate === 'unsent') throw new TypeError('Failed to fetch')
  if (fate === 'busy') return json(503, { code: 'SERVICE_BUSY' })
  if (fate === 'many') return json(429, { code: 'TOO_MANY_REQUESTS' })
  const swap = swapped.get(token)
  if (ended.has(token)) return json(401, { code: 'INVALID_REFRESH_TOKEN' })
  if (swap) {
    const since = serverTime() - swap.at
    if (since > 30 * SEC || swapped.has(swap.next)) {
      if (since > MIN) everywhere++
      return json(401, { code: since > MIN ? 'REFRESH_TOKEN_REUSED' : 'INVALID_REFRESH_TOKEN' })
    }
    ended.add(swap.next)
  }
  const fresh = tokens(++made)
  swapped.set(token, { at: swap?.at ?? serverTime(), next: fresh.refreshToken })
  if (fate === 'lost') throw new TypeError('Failed to fetch')
  return json(200, fresh)
}

let stop: () => void
/** Her first access token is over (its 15 minutes) */
let expired: boolean
let oldAccess: string | null
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
const signedIn = () => useSession.getState().status === 'signedIn'

/** The app is open on a phone 20 minutes fast, which has a token. */
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(SERVER + 20 * MIN)
  started = performance.now()
  slept = 0
  swapped = new Map()
  ended = new Set()
  asked = []
  next = []
  everywhere = 0
  made = 1
  expired = false
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
    if (String(url).endsWith('/auth/refresh')) {
      const { refreshToken } = JSON.parse(String(init?.body)) as { refreshToken: string }
      asked.push({ at: serverTime(), token: refreshToken })
      return refresh(refreshToken)
    }
    const ok = !expired || (init?.headers as Record<string, string>).Authorization !== `Bearer ${oldAccess}`
    return ok ? json(200, { ok: true }) : json(401, { code: 'TOKEN_EXPIRED' })
  })
  useSession.getState().signIn(tokens(1))
  oldAccess = useSession.getState().accessToken
  readServerClock(jwt(SERVER), Date.now(), Date.now())
  stop = watchClock()
})
afterEach(async () => {
  stop()
  // An answer: nothing of this test is left waiting in the next
  next = []
  swapped.clear()
  ended.clear()
  useSession.getState().signIn(tokens(90))
  await refreshSession()
  vi.restoreAllMocks()
  useSession.getState().signOut()
  readServerClock(jwt(Date.now()), Date.now(), Date.now())
  vi.useRealTimers()
})
const putRight = () => vi.setSystemTime(serverTime())
/** The phone sleeps: its clock goes on, the browser's other one and the timers stand still. */
const sleep = (ms: number) => {
  slept += ms
  vi.setSystemTime(Date.now() + ms)
}
const right = () => Math.abs(serverNow() - serverTime()) < 1500

describe('the phone’s clock is changed while the app is open', () => {
  it('nothing is asked for while it isn’t', async () => {
    await wait(10 * MIN)
    expect(asked).toEqual([])
  })

  it('one new token within half a minute, and the time is right all along; then nothing more', async () => {
    putRight()
    expect(right()).toBe(true)
    await wait(30 * SEC)
    expect([asked.length, right(), signedIn()]).toEqual([1, true, true])
    await wait(10 * MIN)
    expect(asked).toHaveLength(1)
  })

  it('a right phone that only slept asks for nothing; one whose clock was wrong asks once', async () => {
    sleep(10 * MIN)
    await wait(MIN)
    expect(asked).toHaveLength(1)
    // From here on the phone is right
    putRight()
    await wait(MIN)
    const before = asked.length
    for (let i = 0; i < 5; i++) {
      sleep(10 * MIN)
      await wait(MIN)
    }
    expect(asked).toHaveLength(before)
    expect(signedIn()).toBe(true)
  })

  it.each(['busy', 'many'] as const)('the server is %s: at most once a minute, nobody is signed out', async (fate) => {
    next = Array(20).fill(fate)
    putRight()
    await wait(5 * MIN)
    expect(asked.length).toBeGreaterThan(1)
    expect(asked.length).toBeLessThanOrEqual(5)
    expect([signedIn(), right()]).toEqual([true, true])
    next = []
    await wait(1.5 * MIN)
    const now = asked.length
    await wait(5 * MIN)
    expect(asked).toHaveLength(now)
  })

  it('offline nothing is asked; back online, once', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    putRight()
    await wait(5 * MIN)
    expect([asked.length, signedIn()]).toEqual([0, true])
    online.mockReturnValue(true)
    await wait(MIN)
    expect(asked).toHaveLength(1)
  })

  it('signed out: nothing', async () => {
    useSession.getState().signOut()
    putRight()
    await wait(5 * MIN)
    expect(asked).toEqual([])
  })
})

/** Sneha, R1: the server swapped the token, and the new pair never arrived. */
describe('the answer to a refresh is lost', () => {
  const inTime = () => asked.at(-1)!.at - asked[0].at <= 30 * SEC

  it('asked for by the watch: again by itself, the same token, inside the server’s 30 seconds', async () => {
    next = ['lost']
    putRight()
    await wait(5 * MIN)
    expect(asked.map((a) => a.token)).toEqual(['refresh-1', 'refresh-1'])
    expect([inTime(), signedIn(), everywhere, refreshUnanswered()]).toEqual([true, true, 0, false])
    expect(useSession.getState().refreshToken).toBe('refresh-3')
    // The new token is the live one
    expect(await refreshSession()).toBe(true)
  })

  it('lost again, and again: still inside the 30 seconds', async () => {
    next = ['lost', 'lost', 'lost']
    putRight()
    await wait(5 * MIN)
    expect(asked).toHaveLength(4)
    expect([inTime(), signedIn(), everywhere]).toEqual([true, true, 0])
  })

  it('every one lost: then nothing asks by itself, however long the app stays open, and what she does still works', async () => {
    next = Array(4).fill('lost')
    putRight()
    await wait(14 * MIN)
    expect(asked).toHaveLength(4)
    expect([inTime(), signedIn(), everywhere, refreshUnanswered()]).toEqual([true, true, 0, true])
    await expect(api('GET', '/a')).resolves.toEqual({ ok: true })
    expect(asked).toHaveLength(4)
  })

  it('the phone sleeps before the second try: no try by itself after waking, and she is still signed in', async () => {
    next = ['lost']
    void refreshSession()
    await wait(1 * SEC)
    sleep(5 * MIN)
    await wait(5 * MIN)
    expect([asked.length, signedIn(), everywhere]).toEqual([1, true, 0])
  })

  it('the request hangs and is lost only after 28 seconds: too late to ask again by itself', async () => {
    vi.mocked(fetch).mockImplementationOnce(async () => {
      asked.push({ at: serverTime(), token: 'refresh-1' })
      swapped.set('refresh-1', { at: serverTime(), next: 'refresh-2' })
      await new Promise((r) => setTimeout(r, 28 * SEC))
      throw new TypeError('Failed to fetch')
    })
    void refreshSession()
    await wait(5 * MIN)
    expect([asked.length, signedIn(), everywhere]).toEqual([1, true, 0])
  })

  it('a short sleep: the second try is still in time', async () => {
    next = ['lost']
    void refreshSession()
    await wait(1 * SEC)
    sleep(15 * SEC)
    await wait(5 * MIN)
    expect([asked.length, inTime(), signedIn(), everywhere]).toEqual([2, true, true, 0])
  })

  it('never sent (no internet, though the phone doesn’t know): a later call that needs a token gets one, and is asked again if lost', async () => {
    next = Array(4).fill('unsent')
    void refreshSession()
    await wait(10 * MIN)
    expect([asked.length, signedIn()]).toEqual([4, true])
    expired = true
    next = ['lost']
    await expect(api('GET', '/a')).rejects.toMatchObject({ status: 401 })
    await wait(MIN)
    expect([asked.length, signedIn(), everywhere]).toEqual([6, true, 0])
    await expect(api('GET', '/a')).resolves.toEqual({ ok: true })
  })

  it('a call’s 401, the start of the app and the asking again share one request', async () => {
    next = ['lost']
    void refreshSession()
    await wait(0)
    expired = true
    await wait(2 * SEC - 1)
    const calls = Promise.all([refreshSession(), api('GET', '/a'), api('GET', '/b')])
    await wait(MIN)
    await expect(calls).resolves.toEqual([true, { ok: true }, { ok: true }])
    expect([asked.length, signedIn(), everywhere]).toEqual([2, true, 0])
  })

  it('another tab got a pair meanwhile: this one leaves the old token alone', async () => {
    next = ['lost']
    void refreshSession()
    await wait(0)
    useSession.getState().signIn(tokens(7))
    await wait(5 * MIN)
    expect([asked.length, refreshUnanswered()]).toEqual([1, false])
  })

  it('a proxy’s 502 in place of the server’s answer counts as lost', async () => {
    vi.mocked(fetch).mockImplementationOnce(async () => {
      asked.push({ at: serverTime(), token: 'refresh-1' })
      refresh('refresh-1')
      return new Response('<html>Bad gateway</html>', { status: 502 })
    })
    void refreshSession()
    await wait(MIN)
    expect([asked.length, inTime(), signedIn(), everywhere]).toEqual([2, true, true, 0])
  })
})
