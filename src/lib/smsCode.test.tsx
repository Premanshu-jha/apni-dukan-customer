import { act, render } from '@testing-library/react'
import {
  canFillFromSms,
  listenForSmsCode,
  resetSmsCode,
  stopListeningForSmsCode,
  useSmsCode,
} from './smsCode'

/** A fake Android app: the SmsCode plugin, as SmsCodePlugin.java answers. */
const fake = vi.hoisted(() => ({
  native: true,
  platform: 'android',
  plugin: true,
  calls: [] as string[],
  startFails: false,
  startHangs: false,
  sms: null as null | ((e: { code?: unknown }) => void),
}))

vi.mock('./platform', () => ({ isApp: () => fake.native }))
vi.mock('@capacitor/core', () => ({
  Capacitor: {
    getPlatform: () => fake.platform,
    isPluginAvailable: (name: string) => fake.plugin && name === 'SmsCode',
  },
  registerPlugin: () => ({
    start: () => {
      fake.calls.push('start')
      if (fake.startHangs) return new Promise(() => {})
      return fake.startFails ? Promise.reject(new Error('UNAVAILABLE')) : Promise.resolve()
    },
    stop: () => {
      fake.calls.push('stop')
      return Promise.resolve()
    },
    addListener: (_event: string, fn: (e: { code?: unknown }) => void) => {
      fake.calls.push('listener')
      fake.sms = fn
      return Promise.resolve({ remove: async () => {} })
    },
  }),
}))

// Finding the code in our SMS (both templates; a bank's or a fake SMS ignored) is SmsCodePlugin's: its JUnit test
// android/app/src/test/.../SmsCodeTextTest.java. The page gets only the digits.

function CodeBox({ onCode, length = 6 }: { onCode: (code: string) => void; length?: number }) {
  useSmsCode(length, onCode)
  return null
}

describe('listening for the SMS', () => {
  beforeEach(() => {
    resetSmsCode()
    Object.assign(fake, { native: true, platform: 'android', plugin: true, calls: [], startFails: false, startHangs: false, sms: null })
  })

  it('starts listening, and a code from the SMS goes to the screen', async () => {
    const got = vi.fn()
    render(<CodeBox onCode={got} />)
    await listenForSmsCode()
    expect(fake.calls).toEqual(['listener', 'start'])
    act(() => fake.sms!({ code: '482913' }))
    expect(got).toHaveBeenCalledWith('482913')
  })

  it.each([
    ['the website', { native: false }],
    ['an iPhone', { platform: 'ios' }],
    ['an older Android app without the plugin', { plugin: false }],
  ])('does nothing on %s', async (_, setting) => {
    Object.assign(fake, setting)
    expect(canFillFromSms()).toBe(false)
    render(<CodeBox onCode={() => {}} />)
    await listenForSmsCode()
    stopListeningForSmsCode()
    expect(fake.calls).toEqual([])
  })

  it('no Google Play services: sending goes on, nothing is thrown', async () => {
    fake.startFails = true
    await expect(listenForSmsCode()).resolves.toBeUndefined()
  })

  it('never holds up sending for more than a second (a slow phone)', async () => {
    vi.useFakeTimers()
    try {
      fake.startHangs = true
      let done = false
      void listenForSmsCode().then(() => (done = true))
      await vi.advanceTimersByTimeAsync(999)
      expect(done).toBe(false)
      await vi.advanceTimersByTimeAsync(1)
      expect(done).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it('a non-Clozest SMS is ignored and listening continues; then our SMS is filled', async () => {
    const got = vi.fn()
    render(<CodeBox onCode={got} />)
    await listenForSmsCode()
    // Whatever reaches the page that isn't digits from our SMS (an older plugin's message, nothing) is dropped
    act(() => fake.sms!({ code: '482913 is your OTP for HDFC Bank' }))
    act(() => fake.sms!({ code: undefined }))
    act(() => fake.sms!({ code: 482913 }))
    act(() => fake.sms!({ code: '48a913' }))
    expect(got).not.toHaveBeenCalled()
    expect(fake.calls).not.toContain('stop')
    act(() => fake.sms!({ code: '482913' }))
    expect(got).toHaveBeenCalledWith('482913')
  })

  it('a code of another length than the box is not filled', async () => {
    const got = vi.fn()
    render(<CodeBox onCode={got} />)
    await listenForSmsCode()
    act(() => fake.sms!({ code: '4821' }))
    act(() => fake.sms!({ code: '12345678' }))
    expect(got).not.toHaveBeenCalled()
  })

  it('a code that came while the code screen was still opening is given to it once', async () => {
    await listenForSmsCode()
    act(() => fake.sms!({ code: '482913' }))
    const got = vi.fn()
    const { unmount } = render(<CodeBox onCode={got} />)
    expect(got).toHaveBeenCalledTimes(1)
    unmount()
    const again = vi.fn()
    render(<CodeBox onCode={again} />)
    expect(again).not.toHaveBeenCalled()
  })

  it('a code older than 5 minutes is never filled', async () => {
    const now = Date.now()
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now)
    await listenForSmsCode()
    act(() => fake.sms!({ code: '482913' }))
    clock.mockReturnValue(now + 5 * 60 * 1000)
    const got = vi.fn()
    render(<CodeBox onCode={got} />)
    expect(got).not.toHaveBeenCalled()
    clock.mockRestore()
  })

  it('asking for a new code forgets one that waited and starts again', async () => {
    await listenForSmsCode()
    act(() => fake.sms!({ code: '111111' }))
    await listenForSmsCode()
    const got = vi.fn()
    render(<CodeBox onCode={got} />)
    expect(got).not.toHaveBeenCalled()
    expect(fake.calls).toEqual(['listener', 'start', 'start'])
    act(() => fake.sms!({ code: '222222' }))
    expect(got).toHaveBeenCalledWith('222222')
  })

  it('leaving the code screen stops listening; drawn again at once, it keeps listening', async () => {
    const first = render(<CodeBox onCode={() => {}} />)
    await listenForSmsCode()
    first.unmount()
    render(<CodeBox onCode={() => {}} />)
    await act(async () => new Promise((r) => setTimeout(r, 5)))
    expect(fake.calls).not.toContain('stop')
  })

  it('leaving the code screen for good stops listening', async () => {
    const box = render(<CodeBox onCode={() => {}} />)
    await listenForSmsCode()
    box.unmount()
    await act(async () => new Promise((r) => setTimeout(r, 5)))
    expect(fake.calls).toContain('stop')
  })
})
