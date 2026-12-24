/**
 * The fake backend's ads "To new people nearby" (CustomerAdController), as the contract says: one ad on Home, "See all"
 * 20 a page, one opened, counts, "Don't show me this ad" and reports. Fields it doesn't know are refused, as the
 * backend does.
 */
export interface MockAd {
  id: string
  salon: Record<string, any>
  salonKind: 'MEN' | 'PARLOUR' | 'PREMIUM' | 'UNISEX' | 'SPA'
  design: number
  line: string | null
  words: string | null
  prices: { id: string; name: string; icon: string; durationMinutes: number; pricePaise: number; priceIsFrom: boolean; offer: null | { offerPricePaise: number; lowestPricePaise: number } }[] | null
  photoUrl: string | null
  madeWithAi: boolean
  pricesOn?: string | null
  seen: boolean
}

export const adSalon = (over: Record<string, unknown> = {}) => ({
  id: 's7', name: 'Sri Sai Hair Salon', addressLine: 'Shop 4, Main Road', area: 'Sector 62', city: 'Noida', distanceKm: 0.8, distanceMetres: 800,
  photoUrl: null, rating: { count: 54, average: 4.7, tags: [] }, topServices: [], serviceCount: 0, today: null, openNow: null, closedToday: false,
  registered: false, category: 'MENS_SALON', level: 'NEIGHBOURHOOD', brandName: null, farInCity: null,
  load: { date: new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10), level: 'MANY', nextFree: new Date(Date.now() + 3600_000).toISOString() },
  ...over,
})

export const ad = (over: Partial<MockAd> = {}): MockAd => ({
  id: 'a1', salon: adSalon(), salonKind: 'MEN', design: 21, line: null, words: null, pricesOn: '2026-12-24',
  prices: [
    { id: 'p1', name: 'Haircut', icon: 'HAIRCUT', durationMinutes: 30, pricePaise: 20000, priceIsFrom: false, offer: null },
    { id: 'p2', name: 'Beard trim', icon: 'BEARD', durationMinutes: 15, pricePaise: 10000, priceIsFrom: false, offer: null },
  ],
  photoUrl: null, madeWithAi: false, seen: false, ...over,
})

const refused = (status: number, code: string, message: string) => ({ status, json: { code, message, details: {} } })

export class FeaturedMock {
  /** Every salon's ad to this customer, the one for Home first; empty: none */
  ads: MockAd[] = []
  /** Answer like a server from before ads: none of these calls */
  missing = false
  /** Every salon near is full this week: no ad for Home, the list still there */
  allFull = false
  link: { site: string; page: 'VIDEO' | 'POST' | 'PAGE'; url: string } | null = null
  phone: string | null = null
  /** Ids whose card was changed or stopped meanwhile */
  unavailable = new Set<string>()
  hidden = new Set<string>()
  reported = new Set<string>()
  seen: { id: string; what: string }[] = []
  /** "See all": refuse the next page once, as the backend does when the list was read more than a day ago */
  staleOnce = false
  reports: { id: string; reason: string }[] = []
  asked: string[] = []

  /** What is left out for her: hidden salons and ads she said aren't right to show */
  private visible() {
    return this.ads.filter((a) => !this.hidden.has(a.salon.id) && !this.reports.some((r) => r.id === a.id && r.reason === 'NOT_RIGHT'))
  }

  handle(method: string, path: string, url: URL, body: any): { status: number; json?: unknown } | null {
    if (path !== '/featured' && !path.startsWith('/featured/')) return null
    if (this.missing) return refused(404, 'NOT_FOUND', 'Not found')
    this.asked.push(`${method} ${path}${url.search}`)
    if (path === '/featured' && method === 'GET') {
      const list = this.visible()
      return { status: 200, json: this.allFull ? { ad: null, more: list.length > 0 } : { ad: list[0] ?? null, more: list.length > 1 } }
    }
    if (path === '/featured/all' && method === 'GET') {
      const after = url.searchParams.get('after')
      const asOf = url.searchParams.get('asOf')
      if ((after === null) !== (asOf === null)) return refused(400, 'VALIDATION_FAILED', 'Some fields are not valid')
      if (after !== null && this.staleOnce) {
        this.staleOnce = false
        return refused(400, 'VALIDATION_FAILED', 'Some fields are not valid')
      }
      const list = [...this.visible()].sort((a, b) => Number(a.seen) - Number(b.seen))
      const from = after === null ? 0 : list.findIndex((a) => a.salon.id === after) + 1
      return { status: 200, json: { ads: list.slice(from, from + 20), asOf: asOf ?? new Date().toISOString(), more: from + 20 < list.length } }
    }
    if (path === '/featured/seen' && method === 'POST') {
      if (Object.keys(body).join() !== 'cards' || body.cards.length > 50) return refused(400, 'VALIDATION_FAILED', 'Some fields are not valid')
      this.seen.push(...body.cards)
      return { status: 204 }
    }
    const hide = path.match(/^\/featured\/hidden\/([^/]+)$/)
    if (hide && (method === 'PUT' || method === 'DELETE')) {
      if (method === 'PUT') this.hidden.add(hide[1])
      else this.hidden.delete(hide[1])
      return { status: 200, json: { hidden: method === 'PUT' } }
    }
    const report = path.match(/^\/featured\/([^/]+)\/report$/)
    const id = report?.[1] ?? path.slice('/featured/'.length)
    const found = this.ads.find((a) => a.id === id)
    if (!found) return refused(404, 'CARD_NOT_FOUND', 'This card is not there.')
    if (report && method === 'POST') {
      if (!['NOT_RIGHT', 'NOT_AS_SHOWN', 'SOMETHING_ELSE'].includes(body.reason) || Object.keys(body).some((k) => k !== 'reason' && k !== 'message')) {
        return refused(400, 'VALIDATION_FAILED', 'Some fields are not valid')
      }
      this.reports.push({ id, reason: body.reason })
      this.reported.add(id)
      return { status: 200, json: { reported: true } }
    }
    const available = !this.unavailable.has(id) && !this.reports.some((r) => r.id === id && r.reason === 'NOT_RIGHT')
    const { salon } = found
    return {
      status: 200,
      json: {
        id, available, salon: { id: salon.id, name: salon.name, area: salon.area, city: salon.city },
        ad: available ? found : null, link: available ? this.link : null, phone: available ? this.phone : null, reported: this.reported.has(id),
      },
    }
  }
}
