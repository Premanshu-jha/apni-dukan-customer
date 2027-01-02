/** For unit tests: a page where things can move. Each movement ends when its time is over on the (fake) clock; what ran is kept. */
export interface Ran {
  el: Element
  frames: Record<string, string>[]
  ms: number
  cancelled: boolean
}

export function fakeAnimations({ reduced = false } = {}) {
  const ran: Ran[] = []
  const listeners = new Set<() => void>()
  const query = { matches: reduced, addEventListener: (_: string, f: () => void) => listeners.add(f), removeEventListener: (_: string, f: () => void) => listeners.delete(f) }
  vi.stubGlobal('matchMedia', () => query)
  Element.prototype.animate = function (this: Element, frames: unknown, how: unknown) {
    const { duration = 0, delay = 0 } = how as { duration?: number; delay?: number }
    const one: Ran = { el: this, frames: frames as Ran['frames'], ms: duration + delay, cancelled: false }
    ran.push(one)
    let stop = () => {}
    const finished = new Promise((there, gone) => {
      const timer = setTimeout(there, duration + delay)
      stop = () => {
        clearTimeout(timer)
        gone(new Error('cancelled'))
      }
    })
    finished.catch(() => {})
    return { finished, cancel: () => { one.cancelled = true; stop() } } as unknown as Animation
  }
  return {
    ran,
    /** The phone's "Remove animations", switched while the app is open */
    reduce(on: boolean) {
      query.matches = on
      listeners.forEach((f) => f())
    },
    restore() {
      delete (Element.prototype as { animate?: unknown }).animate
      vi.unstubAllGlobals()
    },
  }
}
