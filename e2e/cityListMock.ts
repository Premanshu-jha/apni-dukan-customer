import './clock'   // the fixed clock first
/**
 * The fake backend's city list: GET /salons/list and /salons/list/count, answering as SalonListController and CitySalons do
 * (backend feat/city-and-profile-2026-12, aac35baa): which city, the order, pages of 30 with their cursor, the tabs, what a
 * search is about and the tab it opens, the filters, the limits and the error codes.
 */
export type Row = Record<string, any>
type Group = 'POCKET' | 'MID' | 'HIGHER'
type Kind = 'NAME' | 'SERVICE'
interface Ask {
  /** false: everywhere (the city has no salon, or isn't known) */
  city: boolean
  group: Group | null
  kinds: string[]
  women: boolean
  q: string
}
interface Choice {
  ask: Ask
  by: Kind | null
  foundIn: { where: 'GROUP' | 'ALL'; group: Group | null } | null
}
type Answer = { status: number; json: unknown; headers?: Record<string, string> }

const GROUPS: Group[] = ['POCKET', 'MID', 'HIGHER']
const KINDS = ['MENS_SALON', 'BEAUTY_PARLOUR', 'UNISEX_SALON', 'SPA_WELLNESS', 'OTHER']
const PAGE = 30
const TABS_FROM = 10
const COUNT_MAX = 100
const ACROSS_THE_BORDER = 2000
const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
const hex = (n: number) => {
  const view = new DataView(new ArrayBuffer(8))
  view.setFloat64(0, n)
  return view.getBigUint64(0).toString(16)
}
const unhex = (h: string) => {
  const view = new DataView(new ArrayBuffer(8))
  view.setBigUint64(0, BigInt(`0x${h}`))
  return view.getFloat64(0)
}
const refused = (details: Record<string, string>): Answer => ({ status: 400, json: { code: 'VALIDATION_FAILED', message: 'Some fields are not valid', details } })
const limited = (message: string, wait: number): Answer => ({ status: 429, json: { code: 'TOO_MANY_REQUESTS', message, details: {} }, headers: { 'Retry-After': String(wait) } })
const busy: Answer = { status: 503, json: { code: 'SERVICE_BUSY', message: "We're having a short problem. Try again in a few seconds.", details: {} }, headers: { 'Retry-After': '1' } }

export class CityListMock {
  /** The city around the customer; null: not known. */
  name: string | null = 'Hyderabad'
  /**
   * Every approved salon there is; `pausedUntil` (its owner's break) and `notTakingBookings` (not paid, no number) are left out of
   * every answer, as CityListReads.live does, without a word that they are there. `priceGroup`, `brand`, `womenStaff`, `offerFreeToday`, `photoSmallUrl`; `elsewhere`: in another
   * city (listed only within 2 km, or when this one has none). `prices` as the backend picks them; else the card's topServices.
   */
  constructor(private all: () => Row[], private matches: (s: Row, q: string) => boolean, private namesAService: (q: string) => boolean) {}

  private rows(): Row[] {
    return this.all().filter((s) => !(s.pausedUntil && Date.parse(s.pausedUntil) > Date.now()) && s.notTakingBookings !== true)
  }

  /** What was asked: the first pages, the later ones, the counts, as "?lat=…". */
  asked: string[] = []
  counted: string[] = []
  pagesPerMinute = 60
  pagesPerDay = 100
  searchesPerMinute = 30
  /** The next this many first pages of a search answer 429 with this Retry-After (a test needn't wait a whole minute). */
  limitSearches = { times: 0, retryAfter: 2 }
  /** The next this many pages answer 503 SERVICE_BUSY; 500 */
  busyPages = 0
  failPages = 0
  /** Later pages only (Try again at the end of the list) */
  failNextPages = 0
  private pages: number[] = []
  private searches: number[] = []

  private select(a: Ask): Row[] {
    return this.rows()
      .filter((s) => (a.city ? !s.elsewhere || s.distanceMetres <= ACROSS_THE_BORDER : true))
      .filter((s) => (a.group === null || s.priceGroup === a.group) && (a.kinds.length === 0 || a.kinds.includes(s.category)) && (!a.women || s.womenStaff === true) && (a.q === '' || this.matches(s, a.q)))
      .sort((x, y) => x.distanceMetres - y.distanceMetres || byId(x.id, y.id))
  }

  private byName(s: Row, q: string): boolean {
    return this.matches({ name: s.name, topServices: [], searchServices: [] }, q)
  }

  /** CitySalons.moved */
  private moved(ask: Ask, by: Kind, found: Row[]): Choice {
    const groups = new Set(found.map((s) => (s.priceGroup ?? null) as Group | null))
    if (ask.group === null || groups.size === 0 || (groups.size === 1 && groups.has(ask.group))) return { ask, by, foundIn: null }
    const only = groups.size === 1 ? [...groups][0] : null
    return { ask: { ...ask, group: only }, by, foundIn: { where: only === null ? 'ALL' : 'GROUP', group: only } }
  }

  /** CitySalons.choose */
  private choose(ask: Ask, said: Kind | null, stay = false): Choice {
    const unfiltered = { ...ask, kinds: [], women: false }
    const kind = said ?? (this.namesAService(ask.q) ? 'SERVICE' : null)
    const filtered = ask.kinds.length > 0 || ask.women
    if (kind === 'SERVICE' || (kind === null && ask.group === null && !filtered)) return { ask, by: kind, foundIn: null }
    if (kind === 'NAME' && (stay || ask.group === null)) return { ask: unfiltered, by: kind, foundIn: null }
    const found = this.select({ ...unfiltered, group: null })
    if (kind === null && found.length > 0 && !found.some((s) => this.byName(s, ask.q))) return { ask, by: 'SERVICE', foundIn: null }
    return stay ? { ask: unfiltered, by: 'NAME', foundIn: null } : this.moved(unfiltered, 'NAME', found)
  }

  private wanted(url: URL): { ask: Ask; kind: Kind | null; stay: boolean } | Answer {
    const p = url.searchParams
    const lat = Number(p.get('lat'))
    // The exact point never stands in an address (Nikhil's N7)
    for (const k of ['lat', 'lng']) if (/\.\d{4}/.test(p.get(k) ?? '')) throw new Error(`GET /salons/list: ${k} is more exact than 100 m`)
    if (lat < 6 || lat > 37.6) return refused({ lat: 'the point must be in India' })
    const known = new Set(['lat', 'lng', 'q', 'qKind', 'group', 'category', 'womenStaff', 'stayInGroup', 'cursor'])
    // Spring ignores a parameter it doesn't know: here it is a mistake of the app's
    for (const k of p.keys()) if (!known.has(k)) throw new Error(`GET /salons/list has no "${k}"`)
    const group = p.get('group')
    const kind = p.get('qKind')
    if ((group && !GROUPS.includes(group as Group)) || (kind && kind !== 'NAME' && kind !== 'SERVICE') || p.getAll('category').some((k) => !KINDS.includes(k))) {
      return { status: 400, json: { code: 'BAD_REQUEST', message: 'The request is not valid', details: {} } }
    }
    const q = (p.get('q') ?? '').trim().replace(/\s+/g, ' ')
    if (q !== '' && ([...q].length < 2 || [...q].length > 60)) return refused({ q: [...q].length < 2 ? 'type at least 2 letters' : 'at most 60 letters' })
    const total = this.inCity().length
    return { ask: { city: this.name !== null && total > 0, group: group as Group | null, kinds: p.getAll('category'), women: p.get('womenStaff') === 'true', q }, kind: kind as Kind | null, stay: p.get('stayInGroup') === 'true' }
  }
  private inCity(): Row[] {
    return this.name === null ? [] : this.rows().filter((s) => !s.elsewhere)
  }

  handle(method: string, path: string, url: URL): Answer | null {
    if (method !== 'GET' || (path !== '/salons/list' && path !== '/salons/list/count')) return null
    const w = this.wanted(url)
    if ('status' in w) return w
    if (path === '/salons/list/count') {
      this.counted.push(url.search)
      // With words it counts as a search
      if (w.ask.q) {
        const now = Date.now()
        this.searches = this.searches.filter((t) => now - t < 60_000)
        if (this.searches.length >= this.searchesPerMinute) return limited('Too many searches at once. Wait a few seconds and try again.', Math.max(1, Math.ceil((this.searches[0] + 60_000 - now) / 1000)))
        this.searches.push(now)
      }
      const n = this.select(w.ask.q ? this.choose(w.ask, w.kind, w.stay).ask : w.ask).length
      return { status: 200, json: { count: Math.min(n, COUNT_MAX), more: n > COUNT_MAX } }
    }
    const text = url.searchParams.get('cursor')
    const cursor = text ? /^1([CE])([0-3])([NS-])([0-9a-f]{1,16})\.(.+)$/.exec(text) : null
    if (text && !cursor) return refused({ cursor: 'send the next of the page before, as it was' })
    this.asked.push(url.search)
    const now = Date.now()
    this.pages = this.pages.filter((t) => now - t < 86_400_000)
    const lastMinute = this.pages.filter((t) => now - t < 60_000)
    if (lastMinute.length >= this.pagesPerMinute) return limited('Too many salons at once. Wait a few seconds and try again.', Math.max(1, Math.ceil((lastMinute[0] + 60_000 - now) / 1000)))
    if (this.pages.length >= this.pagesPerDay) return limited("You've looked at a lot of salons today. Try again tomorrow, or search for one by name.", 3600)
    this.pages.push(now)
    if (w.ask.q && !cursor) {
      this.searches = this.searches.filter((t) => now - t < 60_000)
      if (this.limitSearches.times > 0) {
        this.limitSearches.times -= 1
        return limited('Too many searches at once. Wait a few seconds and try again.', this.limitSearches.retryAfter)
      }
      if (this.searches.length >= this.searchesPerMinute) return limited('Too many searches at once. Wait a few seconds and try again.', Math.max(1, Math.ceil((this.searches[0] + 60_000 - now) / 1000)))
      this.searches.push(now)
    }
    if (this.busyPages > 0) {
      this.busyPages -= 1
      return busy
    }
    if (this.failPages > 0 || (cursor && this.failNextPages > 0)) {
      if (this.failPages > 0) this.failPages -= 1
      else this.failNextPages -= 1
      return { status: 500, json: { code: 'INTERNAL_ERROR', message: 'Something went wrong on our side.', details: {} } }
    }

    let choice: Choice
    let found: Row[]
    let allCount: number | null = null
    if (cursor) {
      const by: Kind | null = cursor[3] === 'N' ? 'NAME' : cursor[3] === 'S' ? 'SERVICE' : null
      const ask: Ask = { ...w.ask, city: cursor[1] === 'C', group: GROUPS[Number(cursor[2]) - 1] ?? null, ...(by === 'NAME' ? { kinds: [], women: false } : {}) }
      choice = { ask, by, foundIn: null }
      const after = unhex(cursor[4])
      found = this.select(ask).filter((s) => s.distanceMetres > after || (s.distanceMetres === after && byId(s.id, cursor[5]) > 0))
    } else {
      choice = w.ask.q ? this.choose(w.ask, w.kind, w.stay) : { ask: w.ask, by: null, foundIn: null }
      found = this.select(choice.ask)
      if (!w.stay && w.ask.q && choice.by === 'SERVICE' && found.length === 0 && choice.ask.group !== null) {
        const move = this.moved(choice.ask, 'SERVICE', this.select({ ...choice.ask, group: null }))
        if (move.foundIn) {
          choice = move
          found = this.select(choice.ask)
        }
      }
      if (w.ask.q && choice.by === null) choice = { ...choice, by: found.slice(0, PAGE + 1).some((s) => this.byName(s, w.ask.q)) ? 'NAME' : 'SERVICE' }
      const filtered = choice.ask.kinds.length > 0 || choice.ask.women
      if (found.length === 0 && choice.ask.group !== null && (w.ask.q ? w.stay : filtered)) allCount = Math.min(COUNT_MAX, this.select({ ...choice.ask, group: null }).length)
    }
    const page = found.slice(0, PAGE)
    const by = page.length === 0 ? null : choice.by
    const last = page.at(-1)
    const total = this.inCity().length
    const groups = GROUPS.filter((g) => this.inCity().some((s) => s.priceGroup === g))
    const wasFiltered = w.ask.kinds.length > 0 || w.ask.women
    const isFiltered = choice.ask.kinds.length > 0 || choice.ask.women
    return {
      status: 200,
      json: {
        salons: page.map((s) => listed(s, by === 'SERVICE' ? w.ask.q : '', this.matches)),
        next: found.length > PAGE && last ? `1${choice.ask.city ? 'C' : 'E'}${choice.ask.group ? GROUPS.indexOf(choice.ask.group) + 1 : 0}${choice.by ? choice.by[0] : '-'}${hex(last.distanceMetres)}.${last.id}` : null,
        city: this.name,
        scope: choice.ask.city ? 'CITY' : this.name !== null ? 'NEAREST_NO_SALON_IN_CITY' : 'NEAREST_CITY_UNKNOWN',
        cityTotal: cursor || this.name === null || total >= TABS_FROM ? null : total,
        tabs: cursor ? null : total >= TABS_FROM && groups.length >= 2 ? groups : [],
        shownGroup: choice.ask.group,
        foundIn: choice.foundIn,
        matchedBy: by,
        filtersIgnored: wasFiltered && !isFiltered,
        allCount,
      },
    }
  }
}

/** ListedSalon.of: the card, field by field; the service searched for first among its two prices. */
export function listed(s: Row, q: string, matches: (s: Row, q: string) => boolean) {
  const all: Row[] = s.prices ?? s.topServices ?? []
  const first = q ? all.find((x) => matches({ name: '', topServices: [x], searchServices: undefined }, q)) : undefined
  return {
    id: s.id,
    name: s.name,
    addressLine: s.addressLine ?? '',
    area: s.area,
    city: s.city ?? 'Hyderabad',
    distanceKm: s.distanceKm,
    distanceMetres: s.distanceMetres,
    photoUrl: s.photoUrl ?? null,
    photoSmallUrl: s.photoSmallUrl ?? null,
    rating: s.rating ?? { count: 0, average: null, tags: [] },
    prices: (first ? [first, ...all.filter((x) => x !== first)] : all).slice(0, 2),
    serviceCount: s.serviceCount ?? all.length,
    today: s.today ?? null,
    openNow: s.openNow ?? null,
    closedToday: s.closedToday ?? false,
    offer: s.offer ?? null,
    offerFreeToday: s.offerFreeToday ?? null,
    load: s.load ?? null,
    category: s.category ?? null,
    priceGroup: s.priceGroup ?? null,
    brand: s.brand ?? null,
    knownFor: s.knownFor ?? [],
  }
}
