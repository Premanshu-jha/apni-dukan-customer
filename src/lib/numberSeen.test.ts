import { act, renderHook } from '@testing-library/react'
import { authApi } from '../api/auth'
import type { User } from '../api/types'
import { useSeenByCustomers } from './numberSeen'

/** GET /auth/me answers when the test says so. */
function asked() {
  let answer: (sees: boolean) => void = () => {}
  vi.spyOn(authApi, 'me').mockReturnValue(new Promise((done) => {
    answer = (sees) => done({ customersSeePhone: sees } as User)
  }))
  const { result } = renderHook(() => useSeenByCustomers())
  return { result, answer: (sees: boolean) => act(async () => answer(sees)) }
}

describe('do customers see this number: how long Change number waits', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('4 seconds, no longer', () => {
    const { result } = asked()
    act(() => { vi.advanceTimersByTime(3_900) })
    expect(result.current).toBe('asking')
    act(() => { vi.advanceTimersByTime(200) })
    expect(result.current).toBe('unknown')
  })

  it.each([[true, 'yes'], [false, 'unknown']])('an answer after that, %s: %s (only a yes still counts)', async (sees, now) => {
    const { result, answer } = asked()
    act(() => { vi.advanceTimersByTime(4_100) })
    await answer(sees)
    expect(result.current).toBe(now)
  })
})
