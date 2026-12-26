import { listed } from './cityListMock'

/**
 * The fake backend's part B calls (SavedSalonController): save a salon, stop one salon's messages, and both lists,
 * as the contract says. `old`: a backend from before them (no new fields, the calls not found).
 */
export interface SavedRow {
  id: string
  name: string
  savedAt: string
  state: 'BOOKABLE' | 'PAUSED' | 'NOT_TAKING_BOOKINGS' | 'NOT_ON_CLOZEST'
  pausedUntil: string | null
  salon: Record<string, unknown> | null
}

export interface StoppedRow {
  id: string
  name: string
  photoUrl: string | null
  stoppedAt: string
  live: boolean
}

type Answer = { status: number; json: unknown }

const PAGE = 30
const MAX_SAVED = 100
const notFound: Answer = { status: 404, json: { code: 'NOT_FOUND', message: 'Not found', details: {} } }

/** The last first, then by id, after the cursor: the backend's keyset pages. */
function page<T extends { id: string }>(rows: T[], at: (r: T) => string, url: URL): { total: number; more: boolean; salons: T[] } | Answer {
  const afterAt = url.searchParams.get('afterAt')
  const afterId = url.searchParams.get('afterId')
  if ((afterAt === null) !== (afterId === null)) return { status: 400, json: { code: 'VALIDATION_FAILED', message: 'Some fields are not valid', details: { afterId: 'send afterAt and afterId together' } } }
  const sorted = [...rows].sort((a, b) => Date.parse(at(b)) - Date.parse(at(a)) || (a.id < b.id ? 1 : -1))
  const rest = afterAt === null ? sorted : sorted.filter((r) => Date.parse(at(r)) < Date.parse(afterAt) || (at(r) === afterAt && r.id < afterId!))
  return { total: rows.length, more: rest.length > PAGE, salons: rest.slice(0, PAGE) }
}

export class SavedMock {
  old = false
  /** A backend with saving but without `salonMessages`. */
  noState = false
  /** `salonMessages` as the test wants it (else from the stop and the visit). */
  state: 'NONE' | 'ON' | 'STOPPED' | null = null
  saved: SavedRow[] = []
  stopped: StoppedRow[] = []
  /** The next PUT/DELETE answer this instead (and change nothing). */
  failNext: { status: number; code: string; details?: Record<string, unknown> } | null = null
  /** A salon as saved from its page or its card. */
  cardOf: (id: string) => { name: string; salon: Record<string, unknown> } = (id) => ({ name: id, salon: {} })

  /** GET /salons/{id}'s new fields. `came`: a visit there, booked in the app or walked in. */
  flags(id: string, came = false) {
    if (this.old) return {}
    const flags = { saved: this.saved.some((s) => s.id === id), messagesStopped: this.isStopped(id) }
    return this.noState ? flags : { ...flags, salonMessages: this.state ?? (this.isStopped(id) ? 'STOPPED' : came ? 'ON' : 'NONE') }
  }

  isStopped(id: string) {
    return this.stopped.some((s) => s.id === id)
  }

  add(id: string, over: Partial<SavedRow> = {}) {
    const { name, salon } = this.cardOf(id)
    this.saved.push({ id, name, savedAt: new Date().toISOString(), state: 'BOOKABLE', pausedUntil: null, salon, ...over })
  }

  stop(id: string, over: Partial<StoppedRow> = {}) {
    this.stopped.push({ id, name: this.cardOf(id).name, photoUrl: null, stoppedAt: new Date().toISOString(), live: true, ...over })
  }

  /** null: not one of these calls. `offerMessages`: the switch as it is after a change. */
  handle(method: string, url: URL, body: unknown, offerMessages: (id: string) => boolean | null): Answer | null {
    const p = url.pathname.replace('/api/v1', '')
    const save = p.match(/^\/me\/saved-salons\/([^/]+)$/)
    const messages = p.match(/^\/salons\/([^/]+)\/messages$/)
    const read = method === 'GET' && (p === '/me/saved-salons' || p === '/me/stopped-salons')
    if (!save && !messages && !read) return null
    if (this.old) return notFound
    if (!read && this.failNext) {
      const { status, code, details } = this.failNext
      this.failNext = null
      return { status, json: { code, message: 'Refused by the test.', details: details ?? {} } }
    }
    if (read) {
      if (p === '/me/stopped-salons') {
        const answer = page(this.stopped, (r) => r.stoppedAt, url)
        return 'status' in answer ? answer : { status: 200, json: answer }
      }
      const lat = url.searchParams.get('lat')
      if ((lat === null) !== (url.searchParams.get('lng') === null) || (lat !== null && (Number(lat) < 6 || Number(lat) > 37.6))) {
        return { status: 400, json: { code: 'VALIDATION_FAILED', message: 'Some fields are not valid', details: { lat: 'the point must be in India' } } }
      }
      const answer = page(this.saved, (r) => r.savedAt, url)
      if ('status' in answer) return answer
      // MySalons.saved: `card` is the very card of GET /salons/list (distance 0 without a point; no free times and no offer time
      // unless it can be booked now); `salon`, the old list's card, is still sent for installed apps
      const card = (s: SavedRow) => {
        if (!s.salon || s.state === 'NOT_ON_CLOZEST') return null
        const open = s.state === 'BOOKABLE'
        return { ...listed({ ...s.salon, distanceKm: lat !== null ? 3.2 : 0 }, '', () => false), ...(open ? {} : { load: null, offerFreeToday: null }) }
      }
      return { status: 200, json: { ...answer, salons: answer.salons.map((s) => ({ ...s, distanceKm: lat !== null && s.salon ? 3.2 : null, card: card(s) })) } }
    }
    if (save) {
      const id = save[1]
      if (method === 'DELETE') this.saved = this.saved.filter((s) => s.id !== id)
      else if (method === 'PUT' && !this.saved.some((s) => s.id === id)) {
        if (this.saved.length >= MAX_SAVED) return { status: 409, json: { code: 'TOO_MANY_SAVED', message: 'You can save up to 100 salons.', details: { max: MAX_SAVED } } }
        this.add(id)
      }
      return { status: 200, json: { saved: method === 'PUT', total: this.saved.length } }
    }
    const id = messages![1]
    const on = (body as { on?: unknown }).on === true
    if (on) this.stopped = this.stopped.filter((s) => s.id !== id)
    else if (!this.isStopped(id)) this.stop(id)
    return { status: 200, json: { on, offerMessages: offerMessages(id) } }
  }
}
