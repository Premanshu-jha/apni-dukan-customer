import { ApiError } from './errors'
import { deviceLimited, retryAfterLimit } from './pushLimit'

describe('the new-device limit on saving a phone or browser for notifications (backend 795da3f)', () => {
  it('is a 429 only', () => {
    expect(deviceLimited(new ApiError(429, { code: 'TOO_MANY_REQUESTS', message: 'x' }, 60))).toBe(true)
    expect(deviceLimited(new ApiError(503, { code: 'SERVICE_BUSY', message: 'x' }, 5))).toBe(false)
    expect(deviceLimited(new Error('offline'))).toBe(false)
  })

  it('tries again once after Retry-After (a minute without one; at most an hour), never throwing', async () => {
    vi.useFakeTimers()
    try {
      const again = vi.fn(async () => {
        throw new Error('still refused')
      })
      retryAfterLimit(new ApiError(429, { code: 'TOO_MANY_REQUESTS', message: 'x' }, 120), again)
      await vi.advanceTimersByTimeAsync(119_000)
      expect(again).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1_000)
      expect(again).toHaveBeenCalledTimes(1)
      retryAfterLimit(new ApiError(429, { code: 'TOO_MANY_REQUESTS', message: 'x' }), again)
      await vi.advanceTimersByTimeAsync(60_000)
      expect(again).toHaveBeenCalledTimes(2)
      retryAfterLimit(new ApiError(429, { code: 'TOO_MANY_REQUESTS', message: 'x' }, 99_999), again)
      await vi.advanceTimersByTimeAsync(3_600_000)
      expect(again).toHaveBeenCalledTimes(3)
    } finally {
      vi.useRealTimers()
    }
  })
})
