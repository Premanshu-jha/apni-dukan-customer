import {
  codeFromLink,
  codeFromReferrer,
  forgetFromSalon,
  FROM_INSTALL_FOR_MS,
  FROM_LINK_FOR_MS,
  keepFromSalon,
  onFromSalon,
  readInstallReferrer,
  salonCode,
  waitingDay,
  waitingFromSalon,
} from './fromSalon'

/** A fake Android app: the InstallReferrer plugin, as InstallReferrerPlugin.java answers. */
const fake = vi.hoisted(() => ({
  native: true,
  plugin: true,
  reads: 0,
  answer: { final: true } as Record<string, unknown> | Error,
}))

vi.mock('./platform', () => ({ isApp: () => fake.native }))
vi.mock('@capacitor/core', () => ({
  Capacitor: {
    getPlatform: () => 'android',
    isPluginAvailable: (name: string) => fake.plugin && name === 'InstallReferrer',
  },
  registerPlugin: () => ({
    read: () => {
      fake.reads++
      return fake.answer instanceof Error ? Promise.reject(fake.answer) : Promise.resolve(fake.answer)
    },
  }),
}))

beforeEach(() => {
  localStorage.clear()
  fake.native = true
  fake.plugin = true
  fake.reads = 0
  fake.answer = { final: true }
  vi.useRealTimers()
})

describe('a salon code', () => {
  it('digits only, from 1001 (the first shop code), at most 12 digits', () => {
    expect(salonCode('1001')).toBe('1001')
    expect(salonCode('1042')).toBe('1042')
    expect(salonCode('01042')).toBe('1042')
    expect(salonCode('123456789012')).toBe('123456789012')
    for (const junk of ['1000', '999', '12', '', '10a2', '1042 ', ' 1042', '-1042', '1e4', '1042.0', '1234567890123', null, undefined, 1042]) {
      expect(salonCode(junk)).toBeNull()
    }
  })

  it("a link code, as in clozest.in/s/87v5vig: 7 letters and digits, none that look alike, at least one a letter", () => {
    expect(salonCode('87v5vig')).toBe('87v5vig')
    expect(salonCode('abcdefg')).toBe('abcdefg')
    // Digits only is a shop's number, whatever its length
    expect(salonCode('2345678')).toBe('2345678')
    for (const junk of ['87v5vi', '87v5vigg', '87V5VIG', '87v5vil', '87v5vio', '07v5vig', '17v5vig', '87v5 ig', '87v5vi/', '87v5vi%', '../87v5', '87v5vіg']) expect(salonCode(junk)).toBeNull()
    expect(codeFromLink('/?from=87v5vig')).toBe('87v5vig')
    expect(codeFromLink('/?from=87v5vig&day=2026-12-29')).toBe('87v5vig')
    expect(codeFromLink('/?from=87v5vil')).toBeNull()
    keepFromSalon('87v5vig', FROM_LINK_FOR_MS)
    expect(waitingFromSalon()).toBe('87v5vig')
  })

  it('from the install referrer (the website passes from=<code>); Google’s own organic referrer has none', () => {
    expect(codeFromReferrer('from=1042')).toBe('1042')
    expect(codeFromReferrer('utm_source=x&from=1042')).toBe('1042')
    expect(codeFromReferrer('from=87v5vig')).toBe('87v5vig')
    expect(codeFromReferrer('utm_source=google-play&utm_medium=organic')).toBeNull()
    expect(codeFromReferrer('from=javascript:alert(1)')).toBeNull()
    expect(codeFromReferrer('from=' + '1'.repeat(600))).toBeNull()
    expect(codeFromReferrer(42)).toBeNull()
  })

  it('from a link opened in the app: only the front page’s ?from; a salon’s own link or another screen is not one', () => {
    expect(codeFromLink('/?from=1042')).toBe('1042')
    expect(codeFromLink('/?lang=te&from=1042')).toBe('1042')
    expect(codeFromLink('/?from=1042#walk-in')).toBe('1042')
    expect(codeFromLink('/salons/abc?from=1042')).toBeNull()
    expect(codeFromLink('/privacy?from=1042')).toBeNull()
    expect(codeFromLink('/?from=12')).toBeNull()
    expect(codeFromLink('/?from=abc')).toBeNull()
    expect(codeFromLink('//evil.example/?from=1042')).toBeNull()
    expect(codeFromLink('/')).toBeNull()
  })
})

describe('the code kept on the phone', () => {
  it('waits through reloads (an app kill) until forgotten; a newer one replaces it; listeners are told', () => {
    const told = vi.fn()
    const stop = onFromSalon(told)
    keepFromSalon('1042', FROM_INSTALL_FOR_MS)
    expect(waitingFromSalon()).toBe('1042')
    expect(JSON.parse(localStorage.getItem('ad.fromSalon')!).code).toBe('1042')   // on the phone, not in memory
    keepFromSalon('1187', FROM_LINK_FOR_MS)
    expect(waitingFromSalon()).toBe('1187')
    expect(told).toHaveBeenCalledTimes(2)
    keepFromSalon('junk', FROM_LINK_FOR_MS)   // never kept
    expect(waitingFromSalon()).toBe('1187')
    expect(told).toHaveBeenCalledTimes(2)
    forgetFromSalon()
    expect(waitingFromSalon()).toBeNull()
    stop()
  })

  it('a link’s code is forgotten after 30 minutes (a shared phone), an install’s after a day', () => {
    vi.useFakeTimers({ now: Date.parse('2026-12-17T10:00:00Z') })
    keepFromSalon('1042', FROM_LINK_FOR_MS)
    vi.setSystemTime(Date.parse('2026-12-17T10:29:00Z'))
    expect(waitingFromSalon()).toBe('1042')
    vi.setSystemTime(Date.parse('2026-12-17T10:31:00Z'))
    expect(waitingFromSalon()).toBeNull()
    expect(localStorage.getItem('ad.fromSalon')).toBeNull()
    keepFromSalon('1042', FROM_INSTALL_FOR_MS)
    vi.setSystemTime(Date.parse('2026-12-18T10:30:00Z'))
    expect(waitingFromSalon()).toBe('1042')
    vi.setSystemTime(Date.parse('2026-12-18T10:32:00Z'))
    expect(waitingFromSalon()).toBeNull()
  })

  it('something broken saved under its key is dropped', () => {
    localStorage.setItem('ad.fromSalon', JSON.stringify({ code: '<b>', until: Date.now() + 1e6 }))
    expect(waitingFromSalon()).toBeNull()
    localStorage.setItem('ad.fromSalon', 'not json')
    expect(waitingFromSalon()).toBeNull()
  })
})

describe('the install referrer, read once per install', () => {
  const now = Date.parse('2026-12-17T10:00:00Z')

  it('a fresh install from a walk-in’s link: the code kept; never read again', async () => {
    fake.answer = { code: '1042', clickedAt: now - 10 * 60_000, final: true }
    await readInstallReferrer(now)
    expect(waitingFromSalon()).toBe('1042')
    forgetFromSalon()
    await readInstallReferrer(now)
    expect(fake.reads).toBe(1)
    expect(waitingFromSalon()).toBeNull()
  })

  it('a link clicked over a day before (an old install getting this version): nothing kept', async () => {
    fake.answer = { code: '1042', clickedAt: now - 25 * 3600_000, final: true }
    await readInstallReferrer(now)
    expect(waitingFromSalon()).toBeNull()
    fake.answer = { code: '1042', clickedAt: 0, final: true }
    localStorage.clear()
    await readInstallReferrer(now)
    expect(waitingFromSalon()).toBeNull()
  })

  it('Play’s service not reachable now: asked again at the next start; a refusal or junk keeps nothing', async () => {
    fake.answer = { final: false }
    await readInstallReferrer(now)
    expect(localStorage.getItem('ad.referrerRead')).toBeNull()
    fake.answer = new Error('no Play services')
    await readInstallReferrer(now)
    expect(localStorage.getItem('ad.referrerRead')).toBeNull()
    fake.answer = { code: '12; DROP', clickedAt: now, final: true }
    await readInstallReferrer(now)
    expect(fake.reads).toBe(3)
    expect(localStorage.getItem('ad.referrerRead')).toBe('1')
    expect(waitingFromSalon()).toBeNull()
  })

  it('the website, or an app from before the plugin (native level 4): nothing is asked', async () => {
    fake.native = false
    await readInstallReferrer(now)
    fake.native = true
    fake.plugin = false
    await readInstallReferrer(now)
    expect(fake.reads).toBe(0)
  })
})

describe('the day of a free-times link, through an install (native level 7)', () => {
  const now = Date.parse('2026-12-17T10:00:00Z')

  it('the day the referrer named is kept with the salon, marked as from an install', async () => {
    fake.answer = { code: '1042', day: '2026-12-29', clickedAt: now - 10 * 60_000, final: true }
    await readInstallReferrer(now)
    expect(waitingDay()).toEqual({ day: '2026-12-29', installed: true })
  })

  it('a day that isn’t a date is dropped; the salon still opens', async () => {
    fake.answer = { code: '1042', day: '2026-02-31', clickedAt: now - 10 * 60_000, final: true }
    await readInstallReferrer(now)
    expect(waitingDay()).toBeNull()
    expect(waitingFromSalon()).toBe('1042')
  })
})
