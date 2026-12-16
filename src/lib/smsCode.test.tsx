import { act, render } from '@testing-library/react'
import {
  canFillFromSms,
  codeFromSms,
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
  sms: null as null | ((e: { message: string }) => void),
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
    addListener: (_event: string, fn: (e: { message: string }) => void) => {
      fake.calls.push('listener')
      fake.sms = fn
      return Promise.resolve({ remove: async () => {} })
    },
  }),
}))

/** Our approved DLT template (clozest_signin_code), as the phone receives it. */
const TEMPLATE = (code: string) =>
  `${code} is your Clozest code. It works for a few minutes only. Do not share it with anyone. - Clozest Network`
/** The template waiting for Jio's approval, with the app hash for the SMS Retriever. */
const WITH_HASH = (code: string, hash: string) =>
  `${code} is your Clozest code. It works for a few minutes only. Do not share it with anyone. App code ${hash} - Clozest Network`

describe('codeFromSms', () => {
  it('finds the code in our approved template', () => {
    expect(codeFromSms(TEMPLATE('482913'))).toBe('482913')
    expect(codeFromSms(TEMPLATE('000123'))).toBe('000123')
  })

  it('finds the code in the template with the app hash, never a run of digits inside the hash', () => {
    expect(codeFromSms(WITH_HASH('482913', 'Ab12345CdEf'))).toBe('482913')
    expect(codeFromSms(WITH_HASH('482913', '12345678901'))).toBe('482913')
    expect(codeFromSms('App code Ab12345CdEf, your code: 7788')).toBe('7788')
  })

  it('takes the first number of 4 to 8 digits standing on its own', () => {
    expect(codeFromSms('Use 1234 to sign in')).toBe('1234')
    expect(codeFromSms('Code 12345678.')).toBe('12345678')
    expect(codeFromSms('Code: 482913, valid 5 min')).toBe('482913')
    expect(codeFromSms('(482913)')).toBe('482913')
  })

  it('skips shorter and longer numbers, like a phone number', () => {
    expect(codeFromSms('Call 9848012345 or use 482913')).toBe('482913')
    expect(codeFromSms('Only 123 here')).toBeNull()
    expect(codeFromSms('123456789')).toBeNull()
  })

  it('reads Hindi, Telugu, Tamil and Kannada digits (not expected in our SMS) as numbers', () => {
    expect(codeFromSms('४८२९१३ आपका Clozest कोड है')).toBe('482913')
    expect(codeFromSms('౪౮౨౯౧౩ మీ Clozest కోడ్')).toBe('482913')
    expect(codeFromSms('௪௮௨௯௧௩')).toBe('482913')
    expect(codeFromSms('೪೮೨೯೧೩')).toBe('482913')
    expect(codeFromSms('48२9१3')).toBe('482913')
  })

  it("doesn't crash on messages without a code", () => {
    expect(codeFromSms('')).toBeNull()
    expect(codeFromSms('आपका कोड जल्द आएगा 😀')).toBeNull()
    expect(codeFromSms('x'.repeat(10000))).toBeNull()
  })
})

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
    act(() => fake.sms!({ message: TEMPLATE('482913') }))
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

  it('a code of another length than the box is not filled', async () => {
    const got = vi.fn()
    render(<CodeBox onCode={got} />)
    await listenForSmsCode()
    act(() => fake.sms!({ message: 'Your code is 4821' }))
    act(() => fake.sms!({ message: 'No code here' }))
    expect(got).not.toHaveBeenCalled()
  })

  it('a code that came while the code screen was still opening is given to it once', async () => {
    await listenForSmsCode()
    act(() => fake.sms!({ message: TEMPLATE('482913') }))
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
    act(() => fake.sms!({ message: TEMPLATE('482913') }))
    clock.mockReturnValue(now + 5 * 60 * 1000)
    const got = vi.fn()
    render(<CodeBox onCode={got} />)
    expect(got).not.toHaveBeenCalled()
    clock.mockRestore()
  })

  it('asking for a new code forgets one that waited and starts again', async () => {
    await listenForSmsCode()
    act(() => fake.sms!({ message: TEMPLATE('111111') }))
    await listenForSmsCode()
    const got = vi.fn()
    render(<CodeBox onCode={got} />)
    expect(got).not.toHaveBeenCalled()
    expect(fake.calls).toEqual(['listener', 'start', 'start'])
    act(() => fake.sms!({ message: TEMPLATE('222222') }))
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
