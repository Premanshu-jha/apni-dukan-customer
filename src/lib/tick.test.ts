import { tick } from './tick'

/** A fake Android app with the Tick plugin (TickPlugin.java). */
const fake = vi.hoisted(() => ({ native: true, plugin: true, reduced: false, answer: 'done' as 'done' | 'rejects' | 'throws', ticks: 0 }))

vi.mock('./platform', () => ({ isApp: () => fake.native }))
vi.mock('@capacitor/core', () => ({
  Capacitor: { isPluginAvailable: (name: string) => fake.plugin && name === 'Tick' },
  registerPlugin: () => ({
    tick: () => {
      fake.ticks++
      if (fake.answer === 'throws') throw new Error('no bridge')
      return fake.answer === 'rejects' ? Promise.reject(new Error('UNIMPLEMENTED')) : Promise.resolve()
    },
  }),
}))

beforeEach(() => {
  Object.assign(fake, { native: true, plugin: true, reduced: false, answer: 'done', ticks: 0 })
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: fake.reduced && query === '(prefers-reduced-motion: reduce)' }))
})
afterEach(() => vi.unstubAllGlobals())

describe('one light tick', () => {
  it('in the app: one per call', () => {
    tick()
    expect(fake.ticks).toBe(1)
    tick()
    expect(fake.ticks).toBe(2)
  })

  it('nothing on the website, nor in an older app without the plugin', () => {
    fake.native = false
    tick()
    fake.native = true
    fake.plugin = false
    tick()
    expect(fake.ticks).toBe(0)
  })

  it('nothing with "Remove animations" on, read at every tick', () => {
    fake.reduced = true
    tick()
    expect(fake.ticks).toBe(0)
    fake.reduced = false
    tick()
    expect(fake.ticks).toBe(1)
    fake.reduced = true
    tick()
    expect(fake.ticks).toBe(1)
  })

  it('a web view that can\'t say whether motion is reduced still ticks', () => {
    vi.stubGlobal('matchMedia', undefined)
    tick()
    expect(fake.ticks).toBe(1)
  })

  // A rejection nobody catches fails the whole test run
  it.each(['rejects', 'throws'] as const)('the plugin %s: the screen notices nothing', async (answer) => {
    fake.answer = answer
    expect(() => tick()).not.toThrow()
    await Promise.resolve()
    expect(fake.ticks).toBe(1)
  })
})
