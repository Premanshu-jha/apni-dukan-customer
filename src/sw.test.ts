import source from '../public/sw.js?raw'

/**
 * public/sw.js, run against a stand-in for the browser's service worker globals: notifications, the offline page
 * and the wait for "Reload".
 */
const ORIGIN = 'https://app.test'

type Handler = (event: Record<string, unknown>) => void

function loadWorker() {
  const handlers: Record<string, Handler> = {}
  const stored = new Map<string, Response>()
  const self = {
    addEventListener: (type: string, fn: Handler) => (handlers[type] = fn),
    skipWaiting: vi.fn(),
    location: { origin: ORIGIN },
    registration: { showNotification: vi.fn(async () => {}), navigationPreload: { enable: vi.fn(async () => {}) } },
    clients: { matchAll: vi.fn(async () => []), claim: vi.fn(async () => {}), openWindow: vi.fn() },
  }
  const caches = {
    open: vi.fn(async (_name: string) => ({
      addAll: async (requests: Array<{ url: string }>) => {
        for (const r of requests) stored.set(new URL(r.url).pathname, new Response(`kept ${new URL(r.url).pathname}`))
      },
    })),
    keys: async () => ['offline-v1', 'offline-v2', 'offline-v3', 'offline-v4', 'offline-v5'],
    delete: vi.fn(async () => true),
    match: async (path: string) => stored.get(path)?.clone(),
  }
  class WorkerRequest {
    url: string
    constructor(url: string) {
      this.url = new URL(url, ORIGIN).href
    }
  }
  const network = vi.fn<(request: unknown) => Promise<Response>>()
  new Function('self', 'caches', 'fetch', 'Request', source)(self, caches, network, WorkerRequest)

  /** Fires an event; resolves with what it passed to waitUntil / respondWith. */
  async function fire(type: string, event: Record<string, unknown> = {}) {
    const waits: Array<Promise<unknown>> = []
    let response: Promise<Response> | undefined
    handlers[type]({ ...event, waitUntil: (p: Promise<unknown>) => waits.push(p), respondWith: (p: Promise<Response>) => (response = p) })
    await Promise.all(waits)
    return { response }
  }
  return { self, caches, network, fire }
}

describe('service worker', () => {
  it('two reminders of the same type are two notifications (no tag replaces the first)', async () => {
    const { self, fire } = loadWorker()
    const reminder = { type: 'BOOKING_REMINDER', title: 'Your booking is in 1 hour', body: 'Shine Unisex Salon', url: '/bookings/b1' }
    await fire('push', { data: { json: () => reminder } })
    await fire('push', { data: { json: () => ({ ...reminder, url: '/bookings/b2' }) } })
    const shown = self.registration.showNotification.mock.calls as unknown as Array<[string, Record<string, unknown>]>
    expect(shown).toHaveLength(2)
    for (const [, options] of shown) expect(options).not.toHaveProperty('tag')
    expect(shown.map(([, o]) => (o.data as { url: string }).url)).toEqual(['/bookings/b1', '/bookings/b2'])
  })

  it('installs without taking over; only the app\'s "Reload" makes it skip waiting', async () => {
    const { self, fire } = loadWorker()
    await fire('install')
    expect(self.skipWaiting).not.toHaveBeenCalled()
    await fire('message', { data: { kind: 'something else' } })
    expect(self.skipWaiting).not.toHaveBeenCalled()
    await fire('message', { data: { kind: 'skip-waiting' } })
    expect(self.skipWaiting).toHaveBeenCalledOnce()
  })

  it('installing stores the offline page, its CSS, its script (its lines in the chosen language), the icon and the logo in the new offline-v5 store', async () => {
    const { caches, fire } = loadWorker()
    await fire('install')
    expect(caches.open).toHaveBeenCalledWith('offline-v5')
    for (const file of ['/offline.html', '/offline.css', '/offline.js', '/icon.svg', '/brand/logo-on-dark.svg']) expect(await caches.match(file), file).toBeDefined()
  })

  it('on activating, drops older offline copies and takes control', async () => {
    const { self, caches, fire } = loadWorker()
    await fire('activate')
    expect(caches.delete).toHaveBeenCalledWith('offline-v1')
    expect(caches.delete).toHaveBeenCalledWith('offline-v2')
    expect(caches.delete).toHaveBeenCalledWith('offline-v3')
    expect(caches.delete).toHaveBeenCalledWith('offline-v4')
    expect(caches.delete).not.toHaveBeenCalledWith('offline-v5')
    expect(self.clients.claim).toHaveBeenCalled()
  })

  it('opening a page without a connection shows the offline page', async () => {
    const { network, fire } = loadWorker()
    await fire('install')
    network.mockRejectedValue(new TypeError('Failed to fetch'))
    const { response } = await fire('fetch', {
      request: { mode: 'navigate', url: `${ORIGIN}/bookings` },
      preloadResponse: Promise.resolve(undefined),
    })
    expect(await (await response!).text()).toBe('kept /offline.html')
  })

  it('opening a page with a connection gets the page from the network (the preloaded answer first)', async () => {
    const { network, fire } = loadWorker()
    await fire('install')
    const preloaded = await fire('fetch', {
      request: { mode: 'navigate', url: `${ORIGIN}/` },
      preloadResponse: Promise.resolve(new Response('the app, preloaded')),
    })
    expect(await (await preloaded.response!).text()).toBe('the app, preloaded')
    network.mockResolvedValue(new Response('the app'))
    const fetched = await fire('fetch', { request: { mode: 'navigate', url: `${ORIGIN}/` }, preloadResponse: Promise.resolve(undefined) })
    expect(await (await fetched.response!).text()).toBe('the app')
  })

  it('leaves API calls and the app\'s own files to the network; the offline page\'s CSS comes from its copy offline', async () => {
    const { network, fire } = loadWorker()
    await fire('install')
    const api = await fire('fetch', { request: { mode: 'cors', url: 'https://api.example.com/api/v1/bookings' } })
    expect(api.response).toBeUndefined()
    const asset = await fire('fetch', { request: { mode: 'no-cors', url: `${ORIGIN}/assets/index-abc.js` } })
    expect(asset.response).toBeUndefined()
    network.mockRejectedValue(new TypeError('Failed to fetch'))
    const css = await fire('fetch', { request: { mode: 'no-cors', url: `${ORIGIN}/offline.css` } })
    expect(await (await css.response!).text()).toBe('kept /offline.css')
  })
})
