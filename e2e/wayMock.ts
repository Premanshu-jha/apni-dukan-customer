import './clock'   // the fixed clock first, before anything here reads the time
import { encodeLine } from './fakeMap'

/**
 * Directions and "I can't find the salon" of the fake backend, as the backend's Directions and CantFind answer (API sections "Directions"
 * and "I can't find the salon", customer side).
 */
type B = Record<string, any>
type Answer = { status: number; json?: unknown; headers?: Record<string, string> }
const fail = (status: number, code: string, message: string, details: B = {}, headers?: Record<string, string>): Answer => ({ status, json: { code, message, details }, headers })
const MIN = 60_000
/** CantFind: from this long before the start; no answer after this long. */
const FROM_MIN = 30
const NO_ANSWER_MIN = 3
/** Directions.WALK_UNDER_METRES and FURTHEST_METRES */
const WALK_UNDER = 1000
const FURTHEST = 100_000

const metres = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = Math.PI / 180
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)))
}

interface Sent {
  startsAt: string
  /** The first sending: from it the salon has had its 3 minutes */
  firstAt: string
  sentAt: string
  times: number
  seenAt: string | null
  answer: 'COMING_OUT' | 'WILL_CALL' | null
  answeredAt: string | null
}

export class WayMock {
  /** What the customer is told of it, in the Messages list */
  tell: (type: 'CANT_FIND_ANSWERED', b: B, answer: 'COMING_OUT' | 'WILL_CALL') => void = () => {}
  /** When this person said yes to Google; null: never, or taken back */
  yes: string | null = null
  /** What the next questions for a way answer instead: the backend's codes */
  refuse: 'DIRECTIONS_OFF' | 'DIRECTIONS_LIMIT' | 'NO_ROUTE' | 'DIRECTIONS_UNAVAILABLE' | null = null
  warnings: string[] = ['Google: this way may miss some roads.']
  /** Points between the two ends */
  via: { lat: number; lng: number }[] | null = null

  private sent = new Map<string, Sent>()
  /** CantFindMessage.notCounted: the ones that were let off */
  private notCounted = new Set<string>()
  /** Moved although it was too late for that: when, and whether nobody had answered then (CantFindMessage.movedAt) */
  private movedLater = new Map<string, { at: string; unanswered: boolean }>()
  /** The one visit in 90 days that doesn't count was used before */
  protectionUsed = false

  /** The rest of the way, or null when it isn't a call of these. */
  directions(method: string, p: string, body: any, salonAt: (id: string) => { lat: number; lng: number } | null): Answer | null {
    if (p === '/me/directions') {
      if (method === 'PUT') {
        const unknown = Object.keys(body ?? {}).find((k) => k !== 'allowed')
        if (unknown) return fail(400, 'UNKNOWN_FIELD', `'${unknown}' is not a field of this request`, { field: unknown })
        if (typeof body?.allowed !== 'boolean') return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { allowed: 'must not be null' })
        this.yes = body.allowed ? new Date().toISOString() : null
      }
      return { status: 200, json: { allowed: this.yes !== null, since: this.yes } }
    }
    if (p !== '/directions' || method !== 'POST') return null
    const unknown = Object.keys(body ?? {}).find((k) => !['fromLat', 'fromLng', 'salonId'].includes(k))
    if (unknown) return fail(400, 'UNKNOWN_FIELD', `'${unknown}' is not a field of this request`, { field: unknown })
    if (!(body?.fromLat >= 6 && body.fromLat <= 38 && body.fromLng >= 68 && body.fromLng <= 98)) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { fromLat: 'must be in India' })
    if (this.refuse === 'DIRECTIONS_OFF') return fail(503, 'DIRECTIONS_OFF', "The way isn't shown now. Use the address.")
    if (!this.yes) return fail(409, 'DIRECTIONS_YES_NEEDED', "To show the way, your location and the salon's go to Google. Say yes first.")
    const to = salonAt(body.salonId)
    if (!to) return fail(404, 'SALON_NOT_FOUND', 'No such salon.')
    const from = { lat: body.fromLat, lng: body.fromLng }
    const straight = Math.round(metres(from, to))
    if (this.refuse === 'NO_ROUTE' || straight > FURTHEST) return fail(409, 'NO_ROUTE', 'No way was found. Use the address.')
    if (this.refuse === 'DIRECTIONS_LIMIT') return fail(429, 'DIRECTIONS_LIMIT', "The way can't be shown again now. Use the address.", {}, { 'Retry-After': '1800' })
    if (this.refuse === 'DIRECTIONS_UNAVAILABLE') return fail(503, 'DIRECTIONS_UNAVAILABLE', "The way can't be shown right now. Use the address, or try again.")
    const walk = straight < WALK_UNDER
    const long = Math.round(straight * 1.25)
    const points = [from, ...(this.via ?? [{ lat: from.lat + (to.lat - from.lat) * 0.4, lng: from.lng }, { lat: from.lat + (to.lat - from.lat) * 0.4, lng: to.lng }]), to]
    const r = Math.PI / 180
    const dLng = (to.lng - from.lng) * r
    const turn = Math.atan2(Math.sin(dLng) * Math.cos(to.lat * r), Math.cos(from.lat * r) * Math.sin(to.lat * r) - Math.sin(from.lat * r) * Math.cos(to.lat * r) * Math.cos(dLng)) / r
    return {
      status: 200,
      json: {
        mode: walk ? 'WALK' : 'TWO_WHEELER', metres: long, seconds: Math.round(long / (walk ? 1.3 : 4)), line: encodeLine(points), warnings: this.warnings,
        straightMetres: straight, bearing: (Math.round(turn) + 360) % 360,
      },
    }
  }

  private of(b: B): Sent | undefined {
    const s = this.sent.get(b.id)
    return s?.startsAt === b.startsAt ? s : undefined
  }

  /** BookingView.cantFind; null only for a walk-in visit. */
  view(b: B): B | null {
    if (b.bookingNo === null) return null
    const now = Date.now()
    const from = Date.parse(b.startsAt) - FROM_MIN * MIN
    const until = Date.parse(b.heldUntil)
    const s = this.of(b)
    const noAnswerAt = s ? Date.parse(s.sentAt) + NO_ANSWER_MIN * MIN : null
    const ended = b.status !== 'CONFIRMED' || now >= until
    const nobody = s !== undefined && s.answer === null && now >= noAnswerAt!
    // CantFindMessage.waitedInVain: from the first sending, so also while a second is on its way
    const inVain = this.inVain(s)
    const state = !s ? 'NONE' : ended ? 'ENDED' : s.answer ?? (nobody ? 'NO_ANSWER' : s.seenAt ? 'SEEN' : 'SENT')
    return {
      state,
      canSend: !s && !ended && now >= from,
      sendFrom: new Date(from).toISOString(), sendUntil: b.heldUntil,
      sentAt: s?.sentAt ?? null, seenAt: s?.seenAt ?? null, answeredAt: s?.answeredAt ?? null,
      noAnswerAt: noAnswerAt === null ? null : new Date(noAnswerAt).toISOString(),
      canSendAgain: state === 'NO_ANSWER' && s!.times === 1,
      // Told from the sending on; it says nothing about an answer that may still come
      // Also with nothing sent, while the salon says that they agreed to somebody else, or has a new person on that profile
      wontCount: b.salonSaysYes === true || (b.barberChanged === true && b.barber?.id === b.requestedBarber?.id) || (s !== undefined && this.notCounted.has(b.id)) || s !== undefined && s.answer === null && !this.protectionUsed && Date.parse(s.firstAt) + NO_ANSWER_MIN * MIN <= until,
      canMoveLater: !ended && inVain && !this.movedLater.has(b.id),
    }
  }

  private inVain(s: Sent | undefined): boolean {
    return s !== undefined && s.answer === null && Date.now() >= Date.parse(s.firstAt) + NO_ANSWER_MIN * MIN
  }

  /** An answer that is a booking, holds one or lists them: each with its cantFind, and free to cancel until the start while nobody answered. */
  into(json: any): any {
    if (Array.isArray(json)) return json.map((x) => this.into(x))
    if (json === null || typeof json !== 'object') return json
    if ('bookingNo' in json && 'heldUntil' in json) {
      return { ...json, cantFind: this.view(json), lateCancelFrom: this.lateCancelFrom(json) }
    }
    return 'booking' in json && 'countedAsLate' in json ? { ...json, booking: this.into(json.booking) } : json
  }

  /**
   * BookingService.lateCancelFrom. Let off because nobody answered (once in 90 days), or given to somebody else: the start. Moved late:
   * from the move on. Sent: the free minutes after booking are over. Told of a booking that is still to come, or was near its start.
   */
  private lateCancelFrom(b: B): string {
    if (b.status !== 'CONFIRMED' && Date.now() < Date.parse(b.startsAt) - FROM_MIN * MIN) return b.lateCancelFrom
    const s = this.of(b)
    const moved = this.movedLater.get(b.id)
    if (this.letOff(b) || b.barberChanged) return b.startsAt
    if (moved) return moved.at
    return s ? new Date(Date.parse(b.startsAt) - 60 * MIN).toISOString() : b.lateCancelFrom
  }
  private letOff(b: B): boolean {
    if (this.protectionUsed) return false
    return (this.inVain(this.of(b)) && Date.parse(this.of(b)!.firstAt) + NO_ANSWER_MIN * MIN <= Date.parse(b.heldUntil)) || this.movedLater.get(b.id)?.unanswered === true
  }
  /** BookingService.cancel: whether it counts as late; one let off is the customer's one in 90 days. */
  cancelled(b: B): boolean {
    const late = Date.now() > Date.parse(this.lateCancelFrom(b))
    if (!late && !b.barberChanged && this.letOff(b)) {
      this.protectionUsed = true
      this.notCounted.add(b.id)
    }
    return late
  }

  /** POST /bookings/{id}/cant-find */
  send(b: B): Answer {
    const v = this.view(b)
    if (!v) return fail(404, 'NOT_FOUND', 'No such booking.')
    const no = (reason: string, details: B = {}) => fail(409, 'WRONG_STATUS', "This can't be sent now.", { reason, ...details })
    if (b.status !== 'CONFIRMED') return no('CHANGED')
    if (Date.now() < Date.parse(v.sendFrom)) return no('TOO_EARLY', { sendFrom: v.sendFrom })
    if (Date.now() >= Date.parse(v.sendUntil)) return no('HELD_OVER', { heldUntil: b.heldUntil })
    const s = this.of(b)
    if (!s) this.sent.set(b.id, { startsAt: b.startsAt, firstAt: new Date().toISOString(), sentAt: new Date().toISOString(), times: 1, seenAt: null, answer: null, answeredAt: null })
    else if (v.canSendAgain) Object.assign(s, { sentAt: new Date().toISOString(), times: 2, seenAt: null })
    return { status: 200, json: b }
  }

  /** The salon opened it, or answered; `ago`: that many minutes back. */
  seen(b: B) {
    this.of(b)!.seenAt = new Date().toISOString()
  }
  answer(b: B, answer: 'COMING_OUT' | 'WILL_CALL', ago = 0) {
    Object.assign(this.of(b)!, { answer, answeredAt: new Date(Date.now() - ago * MIN).toISOString() })
    this.tell('CANT_FIND_ANSWERED', b, answer)
  }
  /** As if it had been sent that many minutes ago. */
  sentAgo(b: B, minutes: number, times = 1) {
    const at = new Date(Date.now() - minutes * MIN).toISOString()
    this.sent.set(b.id, { startsAt: b.startsAt, firstAt: at, sentAt: at, times, seenAt: null, answer: null, answeredAt: null })
  }
  canMoveLater(b: B): boolean {
    return this.view(b)?.canMoveLater === true
  }
  moved(b: B) {
    this.movedLater.set(b.id, { at: new Date().toISOString(), unanswered: this.sent.get(b.id)?.answer === null })
  }
}
