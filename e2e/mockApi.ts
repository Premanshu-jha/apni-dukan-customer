import './clock'   // the fixed clock first, before anything here reads the time
import { ChatMock, type ChatReply } from './chatMock'
import { CityListMock } from './cityListMock'
import { CardsMock } from './cardsMock'
import { FakeMap } from './fakeMap'
import { SavedMock } from './savedMock'
import { TicketFilesMock, type ShownFile } from './ticketFiles'
import { WayMock } from './wayMock'
import { createHash } from 'node:crypto'
import type { BrowserContext, Route } from '@playwright/test'

/**
 * A time as the backend writes it (Instant.toString: 0, 3, 6 or 9 digits after the second) made the same length, so
 * comparing the text keeps time order, as Postgres orders timestamptz ("…00.120Z" is earlier than "…00.120456Z").
 */
function timeKey(iso: string): string {
  const m = /^(.*T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?Z$/.exec(iso)
  return m ? `${m[1]}.${(m[2] ?? '').padEnd(9, '0')}Z` : iso
}
/** Two times in time order (for sort), as the backend orders them. */
function compareTimes(a: string, b: string): number {
  const x = timeKey(a)
  const y = timeKey(b)
  return x < y ? -1 : x > y ? 1 : 0
}
/** Ids as Postgres orders them: character by character, not by locale. */
const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/**
 * A fake backend for the end-to-end tests. Shapes follow the backend's records (AuthResponses, BookingResponses,
 * InboxPage); errors follow ErrorResponse {code, message, details}. State lives per test.
 */
export const API = 'http://api.test'

/** An ETag as Spring's ShallowEtagHeaderFilter makes it: "0" and the MD5 of the body, in quotes. */
export function etagOf(body: string): string {
  return `"0${createHash('md5').update(body).digest('hex')}"`
}

/** If-None-Match holds this ETag (a list, weak or strong, or *), as the filter compares them. */
function matches(ifNoneMatch: string | undefined, etag: string): boolean {
  if (!ifNoneMatch) return false
  return ifNoneMatch.split(',').some((t) => t.trim() === '*' || t.trim().replace(/^W\//, '') === etag)
}
const IST = 5.5 * 3600_000

/** AuthService refresh grace (app.auth.refresh-grace-seconds, 30), and its retry time (RETRY_GRACE, 60 s). */
const REFRESH_GRACE_MS = 30_000
const RETRY_GRACE_MS = 60_000
/** Past bookings per page (BookingService.PAST_PAGE); messages per page (InboxService). */
const PAST_PAGE = 30
const INBOX_PAGE = 30

/**
 * An instant's microseconds since 1970, from the backend's text ("…T04:30:00.123456Z"): the backend orders and
 * pages by the microsecond, so the fake does too (a JavaScript Date keeps only milliseconds).
 */
export function micros(instant: string): number {
  const fraction = (instant.match(/\.(\d+)Z$/)?.[1] ?? '').padEnd(6, '0').slice(0, 6)
  return Math.floor(Date.parse(instant) / 1000) * 1_000_000 + Number(fraction)
}

/** What Spring can read as an Instant query value (ISO-8601, in UTC). */
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?Z$/
/** This fake's booking ids stand in for the backend's UUIDs: anything else is unreadable. */
const BOOKING_ID = /^b\d+$/

export interface MockUser {
  id: string
  phone: string
  name: string | null
  email: string | null
  emailVerified: boolean
  admin: boolean
  /** users.language (V83): the language the account reads; null until chosen */
  language?: string | null
}

/** The customer privacy policy in force (backend: app.policy.customer-version; the app's BUSINESS.policiesUpdated). */
export const POLICY_VERSION = '2026-12-27'

/** The six languages the backend takes (users.language CHECK). */
const LANGUAGE_CODES = ['en', 'hi', 'te', 'mr', 'ta', 'kn']

export interface Call {
  method: string
  path: string
  body: unknown
  auth: string | null
  idempotencyKey: string | null
  /** When it arrived (ms), to check the waits between retries. */
  at: number
}

/** "2026-11-05" + "15:45" India time → ISO instant. */
/** SalonOffer.priceOf: to the rupee, rounded down, never below ₹1. */
function offerPriceOf(paise: number, pct: number): number {
  if (paise <= 0) return paise
  return Math.max(1, Math.floor((paise * (100 - pct)) / 10000)) * 100
}

type MockOffer = { id: string; percentOff: number; allServices: boolean; serviceIds: string[]; startsOn: string; endsOn: string; from: string | null; until: string | null }

/** Part A's OfferPrice: the offer price beside the service's lowest of the 30 days before (null: no earlier price). */
function offerPriceRow(s: { id: string; name: string; pricePaise: number; priceIsFrom: boolean }, o: MockOffer, lowest: { paise: number | null; period?: 'BEFORE_OFFER' }) {
  const offerPricePaise = offerPriceOf(s.pricePaise, o.percentOff)
  return {
    serviceId: s.id,
    name: s.name,
    offerId: o.id,
    offerPricePaise,
    priceIsFrom: s.priceIsFrom,
    lowestPricePaise: lowest.paise,
    lowestPriceIsFrom: s.priceIsFrom,
    lowestPeriod: lowest.paise === null ? null : (lowest.period ?? ('LAST_30_DAYS' as const)),
    lower: lowest.paise !== null && offerPricePaise < lowest.paise,
  }
}
type MockOfferPrice = ReturnType<typeof offerPriceRow>

/** Loyalty.rewardPrice: the reward's percent off the list price as SalonOffer.priceOf, except 100% = ₹0 (₹0 stays ₹0). */
function rewardPriceOf(listPaise: number, pct: number): number {
  if (listPaise <= 0) return listPaise
  return pct >= 100 ? 0 : offerPriceOf(listPaise, pct)
}

type PricedLine = {
  serviceId: string
  name: string
  durationMinutes: number
  pricePaise: number
  priceIsFrom: boolean
  listPricePaise: number | null
  pricedAs: 'OFFER' | 'LOYALTY' | 'LIST'
  loyaltyPercent: number | null
  offerPrice: MockOfferPrice | null
}

/**
 * Loyalty.better: each offer-priced line takes the reward's price when that is lower (equal: the offer); the reward is
 * used when it lowers at least one line, else kept (the lines as they were).
 */
/** The reward a booking holds: the percent on its LOYALTY lines (Loyalty.hold), null when it used none. */
function heldReward(b: Record<string, unknown>): number | null {
  const line = (b.services as PricedLine[]).find((l) => l.pricedAs === 'LOYALTY')
  return line ? line.loyaltyPercent : null
}

function withRewardLines(lines: PricedLine[], pct: number): { lines: PricedLine[]; kept: boolean } {
  let used = false
  const out = lines.map((l) => {
    const list = l.listPricePaise ?? l.pricePaise
    const r = rewardPriceOf(list, pct)
    if (r < l.pricePaise) {
      used = true
      return { ...l, pricePaise: r, listPricePaise: list, pricedAs: 'LOYALTY' as const, loyaltyPercent: pct, offerPrice: null }
    }
    return l
  })
  return used ? { lines: out, kept: false } : { lines, kept: true }
}

export function istInstant(date: string, hhmm: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const [h, min] = hhmm.split(':').map(Number)
  return new Date(Date.UTC(y, m - 1, d, h, min) - IST).toISOString()
}

export function todayIst(): string {
  return new Date(Date.now() + IST).toISOString().slice(0, 10)
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

export const SALON = {
  id: 's1',
  name: 'Shine Unisex Salon',
  addressLine: 'Shop 12, Kondapur Main Road',
  area: 'Kondapur',
  city: 'Hyderabad',
  pincode: '500084',
  latitude: 28.62,
  longitude: 77.36,
  mapLink: 'https://www.google.com/maps/dir/?api=1&destination=28.62,77.36',
  hours: [1, 2, 3, 4, 5, 6].map((w) => ({ weekday: w, open: '10:00', close: '20:00' })),
  pausedUntil: null as string | null,
  photoUrl: null,
  maxDaysAhead: 7,
  closedDates: [] as string[],
  // Round 2026-12: kind and level of every salon, the brand (null: none) and the photos of the inside
  category: 'UNISEX_SALON' as string,
  level: 'NEIGHBOURHOOD' as string,
  brand: null as null | { name: string; branchName: string | null; branches: number },
  insidePhotoUrls: [] as string[],
  rating: { count: 12, average: 4.6, tags: [{ tag: 'CLEAN', label: 'Clean', count: 9 }, { tag: 'ON_TIME', label: 'On time', count: 4 }] },
}

/** BookingResponses.SalonSummary: what a card shows (s1 open now, s2 new and closed today). */
/** AuthService.maskDots: "r…@example.com" */
const dots = (email: string) => email.replace(/^(.)[^@]*/, '$1…')

function card(over: Record<string, unknown>) {
  return {
    addressLine: 'Shop 12, Kondapur Main Road',
    rating: { count: 0, average: null, tags: [] },
    topServices: [],
    serviceCount: 0,
    today: null,
    openNow: null,
    closedToday: false,
    registered: false,   // always false now: no Licensed badge
    category: 'UNISEX_SALON',
    level: 'NEIGHBOURHOOD',
    brandName: null,
    farInCity: null,
    // SalonLoads: null for a salon with no barber doing a service (a test sets a label with load: {...})
    load: null,
    ...over,
  }
}

/**
 * The backend's salon search (q of GET /salons/list, SalonSearch and ShopDirectoryService), for the fake list: q trimmed
 * with runs of spaces made one, 2 to 60 characters (else 400 VALIDATION_FAILED on q), blank for all. A salon
 * matches when its name, or one of its services a working barber does (`searchServices`; else the card's
 * topServices), contains the text in any case, or shows a picture the text starts a word of, or (the text letters and
 * spaces only, from 4 letters) every word of the text matches on its own: the name contains it, or from 4 letters it is
 * a slip of one of the name's words (split at spaces and punctuation): about as long (1 letter more or fewer, 2 from 7)
 * and pg_trgm similarity from 0.35, as ShopDirectory.Search.textMatches. % _ and \ are just characters.
 */
export const SEARCH_ICON_WORDS: Record<string, string[]> = {
  HAIRCUT: ['haircut', 'hair cut', 'cutting'], TRIM: ['trim'], BEARD: ['beard'], MOUSTACHE: ['moustache', 'mustache', 'mooch', 'mooche'],
  SHAVE: ['shave', 'shaving'], HAIR_WASH: ['hair wash'], HAIR_SPA: ['hair spa'], HEAD_MASSAGE: ['head massage', 'champi', 'maalish', 'malish', 'oil massage'],
  HAIR_COLOUR: ['hair colour', 'hair color', 'color', 'dye', 'henna'], STYLING: ['styling'], STRAIGHTENING: ['straightening'], CURLS: ['curls'],
  BRAIDS: ['braids'], FACIAL: ['facial', 'face', 'clean up', 'cleanup', 'clean-up'], THREADING: ['threading', 'eyebrow'], WAXING: ['waxing', 'wax'],
  EYELASH: ['eyelash'], MAKEUP: ['makeup', 'make up', 'make-up'], BRIDAL: ['bridal', 'bride', 'dulhan', 'wedding'],
  MEHENDI: ['mehendi', 'mehndi', 'mehandi', 'henna'], MANICURE: ['manicure', 'nail'], PEDICURE: ['pedicure', 'feet', 'foot'], MASSAGE: ['massage'],
  BODY_SPA: ['body spa'], PIERCING: ['piercing'], KIDS: ['kids', 'kid', 'child', 'children', 'baby'], PACKAGE: ['package'],
}

/** pg_trgm's trigrams of each word ("  f", " fa", "fac", …, "al "), in order. */
function trigrams(text: string): string[] {
  const out: string[] = []
  for (const word of text.toLowerCase().split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean)) {
    const padded = [...`  ${word} `]
    for (let i = 0; i + 3 <= padded.length; i++) out.push(padded.slice(i, i + 3).join(''))
  }
  return out
}

/** pg_trgm's similarity(a, b): the trigrams the two share, of all of theirs. */
export function similarity(a: string, b: string): number {
  const x = new Set(trigrams(a))
  const y = new Set(trigrams(b))
  const all = new Set([...x, ...y]).size
  return all === 0 ? 0 : [...x].filter((g) => y.has(g)).length / all
}

/** SalonSearch.icons: the pictures these words name. */
export function searchIcons(q: string): string[] {
  const text = q.toLowerCase()
  return Object.entries(SEARCH_ICON_WORDS)
    .filter(([, words]) => words.some((w) => w.startsWith(text) || w.includes(` ${text}`) || w.includes(`-${text}`)))
    .map(([icon]) => icon)
}

/** Whether a salon card matches q as the backend reads it (q already checked: 2 to 60 characters, tidied). */
export function salonMatches(salon: Record<string, any>, q: string): boolean {
  const text = q.toLowerCase()
  const typos = [...q].length >= 4 && /^[\p{L}\p{M} ]+$/u.test(q)
  const icons = searchIcons(q)
  const like = (name: string) => name.toLowerCase().includes(text)
  // Word by word (one common word shared is never enough: "haircut" doesn't find "Raju Hair Salon")
  const near = (name: string) => {
    if (!typos) return false
    const lower = name.toLowerCase()
    const nameWords = lower.split(/[\s\p{P}\p{S}]+/u).filter(Boolean)
    return text.split(' ').every((w) => {
      const n = [...w].length
      return lower.includes(w) || (n >= 4 && nameWords.some((nw) =>
        Math.abs([...nw].length - n) <= (n >= 7 ? 2 : 1) && similarity(w, nw) >= 0.35))
    })
  }
  const services: Array<{ name: string; icon?: string | null }> = salon.searchServices ?? salon.topServices ?? []
  return like(salon.name) || near(salon.name)
    || services.some((v) => like(v.name) || near(v.name) || (v.icon != null && icons.includes(v.icon)))
}

export const SERVICES = [
  { id: 'v1', name: 'Haircut', durationMinutes: 30, pricePaise: 20000, priceIsFrom: false, icon: 'HAIRCUT' },
  { id: 'v2', name: 'Beard trim', durationMinutes: 15, pricePaise: 10000, priceIsFrom: false },
  { id: 'v3', name: 'Hair colour', durationMinutes: 60, pricePaise: 80000, priceIsFrom: true, icon: 'HAIR_COLOUR' },
]

/** A barber of the fake salon (SalonSetups.Barber): working, what he does, what he is best at, and his busy starts. */
export interface MockBarber {
  id: string
  name: string
  photoUrl: string | null
  /** The services he does (default: all) */
  does?: string[]
  /** "Best at", service ids (at most 3) */
  bestAt?: string[]
  /** The owner told us she is a woman, with her yes */
  woman?: boolean
  /** Which person this profile is; from 1, up when the salon says it is somebody else (newPerson) */
  person?: number
  /** Switched off, or he left: never offered */
  off?: boolean
  /** India dates he has no free time on at all */
  fullOn?: string[]
  /** "HH:mm" starts he isn't free at, on any day */
  busyAt?: string[]
}

export const TIMES = ['10:00', '11:30', '13:00', '15:45', '17:15', '18:30']
/** BookingService: a cancel less than this before the start is late, except within FREE_CANCEL_MINUTES of booking. */
const LATE_CANCEL_MS = 3600_000
const FREE_CANCEL_MINUTES = 10

/** PhoneNumbers.normalize: "+91 98480 12345" → "9848012345", or null. */
function normalize(input: unknown): string | null {
  let d = String(input ?? '').replace(/\D/g, '')
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2)
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1)
  return /^[6-9]\d{9}$/.test(d) ? d : null
}

/** @Size and @NotBlank of a place's address fields (PlaceRequests): each field's own key, as bean validation gives. */
function sizeErrors(b: Record<string, any>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [field, min, max] of [['addressLine', 2, 200], ['area', 2, 100], ['city', 2, 60]] as const) {
    const v = b?.[field]
    if (typeof v !== 'string' || !v.trim()) out[field] = 'must not be blank'
    else if (v.length < min || v.length > max) out[field] = `size must be between ${min} and ${max}`
  }
  if (!/^[1-9][0-9]{5}$/.test(b?.pincode ?? '')) out.pincode = 'must be a 6-digit pincode'
  return out
}

export interface MockTicket {
  id: string
  number: string
  owner: string
  app: string
  subject: string | null
  message: string
  status: 'OPEN' | 'WAITING' | 'RESOLVED'
  createdAt: string
  lastMessageAt: string
  /** When support last wrote on it (null: not yet), as TicketService.MyTicket's lastReplyAt. */
  lastReplyAt: string | null
  /** When it was resolved (tickets.resolved_at); null while open. */
  resolvedAt?: string | null
  /** When it was last opened again after a resolve (tickets.reopened_at): its dueBy counts from here. */
  reopenedAt?: string | null
  /** Every time the app opened it again (ticket_events REOPENED): 3 in a day, then 429 TOO_MANY_REOPENS. */
  reopens?: string[]
  messages: Array<{ seq: number; fromSupport: boolean; supportName: string | null; body: string; attachments: number; at: string; files?: ShownFile[]; about?: string | null }>
}

/** MessageText.subjectFrom: the message's first words, at most `max` characters (cut at a space, with "…"). */
function subjectFrom(message: string, max = 100): string {
  const first = message.replace(/\s+/g, ' ').trim()
  if (first.length <= max) return first
  const cut = first.lastIndexOf(' ', max - 1)
  return `${first.slice(0, cut > max / 2 ? cut : max - 1)}…`
}

/** TicketService.MyTicket (source and dueBy since V114; the app is the ticket's source) */
function myTicket(t: MockTicket) {
  return {
    id: t.id, number: t.number, subject: t.subject, status: t.status, createdAt: t.createdAt, lastMessageAt: t.lastMessageAt, lastReplyAt: t.lastReplyAt,
    source: t.app,
    dueBy: t.status === 'RESOLVED' ? null : new Date(new Date(t.reopenedAt ?? t.createdAt).getTime() + 15 * 86_400_000).toISOString(),
    // Since V115: when it was resolved, and whether writing on it is taken (open, or resolved within 7 days)
    resolvedAt: t.status === 'RESOLVED' ? (t.resolvedAt ?? null) : null,
    canAdd: t.status !== 'RESOLVED' || (t.resolvedAt != null && Date.now() - Date.parse(t.resolvedAt) <= 7 * 86_400_000),
  }
}

/** TicketService.about: a screen key ("bookings/:id"), or 400 VALIDATION_FAILED. */
const ABOUT = /^[a-z0-9][a-z0-9/:_.-]{0,59}$/
const badAbout = (v: unknown) => v !== undefined && v !== null && String(v).trim() !== '' && !ABOUT.test(String(v).trim())

export class MockApi {
  user: MockUser = { id: 'u1', phone: '9848012345', name: null, email: null, emailVerified: false, admin: false, language: null }
  /**
   * The policy version this account agreed to (policy_consents). undefined: an account from a saved session, set up by
   * the test (agreed already); at the code sign-in an account without a name is a new one: it has agreed to nothing.
   * null: nothing agreed (consentNeeded true).
   */
  agreedVersion: string | null | undefined = undefined
  /** The policy in force; a test changes it to change the policy while someone is agreeing (409 POLICY_CHANGED). */
  policyVersion = POLICY_VERSION
  /** "Need help" tickets sent, in order. */
  tickets: MockTicket[] = []
  /** Support files (TicketFileService): photos and PDFs, videos to the fake R2. */
  ticketFiles = new TicketFilesMock(API, API)
  /** The support chat (SupportChat: one conversation per person); a test seeds it and plays support with it. */
  chat = new ChatMock(
    () => this.user.id,
    (id) => {
      // Their own booking, or a walk-in visit this account was asked to rate (never another number's: 404 for both)
      const b = (this.bookings.find((x) => x.id === id) ?? this.walkInVisits.find((x) => x.id === id && !this.walkInsOfOthers.has(id))) as Record<string, unknown> | undefined
      if (!b) return null
      const barber = b.barber as { name: string } | null
      return {
        bookingId: String(b.id), bookingNo: b.bookingNo == null ? null : String(b.bookingNo), salonId: String(b.salonId), salonName: String(b.salonName), startsAt: String(b.startsAt),
        status: String(b.status), barberName: barber?.name ?? null, bookedAt: String(b.createdAt), startedAt: null,
        finishedAt: b.status === 'COMPLETED' ? String(b.endsAt) : null,
      }
    },
  )
  /** Messages of theirs in the last hour, new questions included (TicketService: 429 TOO_MANY_MESSAGES past 20). */
  addedThisHour = 0
  /** The next N reads of My requests (GET /helpdesk/tickets) answer 503 SERVICE_BUSY, as the edge does when busy. */
  failMyRequests = 0
  /** Write to us's open list (GET /helpdesk/tickets?open=true) answers only after this long (a slow network). */
  openDelayMs = 0
  /** The next add to a request is saved, then its answer is lost on the way (the connection drops). */
  loseNextAddAnswer = false
  /** One request's read (GET /helpdesk/tickets/{id}) answers only after this long (a re-read that hangs). */
  oneDelayMs = 0
  /** Messages support moved from a request to another (TicketService.movedOut), by the request's id. */
  movedTo: Record<string, Array<{ ticketId: string; number: string; at: string }>> = {}
  /** A support reply on a ticket, as the admin website would add it (it then waits on the customer). */
  supportReplies(ticket: MockTicket, body: string, name = 'Neha', status: 'WAITING' | 'RESOLVED' = 'WAITING') {
    const at = new Date().toISOString()
    ticket.messages.push({ seq: ticket.messages.length + 1, fromSupport: true, supportName: name, body, attachments: 0, at })
    ticket.status = status
    ticket.resolvedAt = status === 'RESOLVED' ? at : null
    ticket.lastMessageAt = at
    ticket.lastReplyAt = at
    // TicketService.notifyReplied: "Support replied" in this app's list (never the reply's words)
    this.inbox.unshift({ id: `n${this.inbox.length + 1}`, type: 'CUSTOMERHELP_REPLIED', title: `Support replied on ${ticket.number}`, body: 'We replied to your question. Tap to read it.', url: `/help/requests/${ticket.id}`, sentAt: new Date().toISOString(), read: false })
  }
  /** Support replies and resolves it in one go (the admin website's "Reply and resolve"): RESOLVED, lastReplyAt set. */
  supportRepliesAndResolves(ticket: MockTicket, body: string, name = 'Neha') {
    this.supportReplies(ticket, body, name, 'RESOLVED')
  }
  /** Someone else's ticket (to check it is never shown). */
  addOthersTicket(): MockTicket {
    const t = this.newTicket('CUSTOMER', 'Not mine', 'Another account asked this.', 'someone-else')
    return t
  }
  newTicket(app: string, subject: string | null, message: string, owner = this.user.id): MockTicket {
    const n = 1001 + this.tickets.length
    const at = new Date().toISOString()
    const t: MockTicket = {
      id: `t${n}`, number: `CLZ-${n}`, owner, app, subject, message, status: 'OPEN', createdAt: at, lastMessageAt: at, lastReplyAt: null,
      messages: [{ seq: 1, fromSupport: false, supportName: null, body: message, attachments: 0, at }],
    }
    this.tickets.push(t)
    if (owner === this.user.id) this.addedThisHour++   // TicketService counts every message of theirs in the hour
    return t
  }
  /** Paths (with the query) answered 304 Not Modified, in order. */
  notModified: string[] = []
  /**
   * The bell's and the inbox first page's own ETag, as NotificationsController sends it ("n1-…": the person's inbox
   * version and the app): it moves whenever their list changes.
   */
  inboxTag(what: string): string {
    return `"n1-${etagOf(JSON.stringify(this.inbox) + what).replace(/"/g, '')}"`
  }

  /** The salon's booking window (its owner's setting, 1–30; GET /salons/{id} `maxDaysAhead`); undefined: not sent. */
  maxDaysAhead: number | undefined = 7
  /** GET /salons/{id} `licensedUntil`: its trade licence passed and is valid today (null: no badge). */
  licensedUntil: string | null = null
  calls: Call[] = []
  /** Saved places (PlacesController), as the backend keeps them: Home, Work, then others as saved. */
  places: Array<Record<string, any>> = []
  /** "Find on map": the answer for any address, or an error code to answer with. */
  geocodeAnswer: { latitude: number; longitude: number; precision: 'EXACT' | 'STREET' | 'AREA'; formattedAddress: string } = {
    latitude: 17.4651, longitude: 78.3644, precision: 'STREET', formattedAddress: 'Lake View Apartments, Kondapur, Hyderabad 500084',
  }
  geocodeError: { status: number; code: string; retryAfter?: number } | null = null
  /** The next new place is saved but its answer is lost on the way back. */
  loseNextAdd = false
  /** "Use current location": the address at any GPS point. */
  reverseAnswer = { addressLine: 'Lake View Apartments', area: 'Kondapur', city: 'Hyderabad', pincode: '500084', formattedAddress: 'Lake View Apartments, Kondapur, Hyderabad 500084' }
  bookings: Record<string, unknown>[] = []
  inbox: { id: string; type: string; title: string; body: string; url: string | null; sentAt: string; read: boolean; card?: unknown }[] = []
  /** Start times (ISO) that answer 409 SLOT_TAKEN once. */
  takenOnce = new Set<string>()
  /** The phone has no internet (context.setOffline). */
  private offline = false
  /** Changes whose answer is lost on the way back: done here, never heard of there ("POST /api/v1/bookings"). */
  loseAnswers: RegExp | null = null
  private losesAnswer(route: Route): Route {
    const asked = `${route.request().method()} ${new URL(route.request().url()).pathname}`
    if (!this.loseAnswers?.test(asked)) return route
    return new Proxy(route, { get: (r, k) => (k === 'fulfill' ? () => r.abort('connectionreset') : typeof r[k as keyof Route] === 'function' ? (r[k as keyof Route] as () => unknown).bind(r) : r[k as keyof Route]) })
  }
  /** Which booking each Idempotency-Key made. */
  private bookedWith = new Map<string, { id: string; same: string }>()
  /** More free times ("HH:mm" on an India date), e.g. one starting within the hour. */
  extraTimes: { date: string; time: string }[] = []
  /** Start times (ISO) no longer offered. */
  gone = new Set<string>()
  /** Every live salon, for the city's list (cityListMock.ts) and the saved ones: what a test's own list leaves out is empty. */
  salons: Array<Record<string, any>> = [
    card({
      id: 's1', name: SALON.name, area: SALON.area, city: SALON.city, distanceKm: 0.8, photoUrl: null, distanceMetres: 812.4,
      rating: { count: 12, average: 4.6, tags: [] },
      topServices: [{ name: 'Haircut', pricePaise: 20000, priceIsFrom: false }, { name: 'Beard trim', pricePaise: 10000, priceIsFrom: false }, { name: 'Hair colour', pricePaise: 80000, priceIsFrom: true }],
      serviceCount: 5,
      today: { weekday: 2, open: '00:00', close: '24:00' },
      openNow: true,
    }),
    card({ id: 's2', name: 'Royal Cuts', addressLine: 'Plot 4, Madhapur Road', area: 'Madhapur', city: 'Hyderabad', distanceKm: 1.9, photoUrl: null, distanceMetres: 1934.7, rating: { count: 2, average: null, tags: [] }, topServices: [{ name: 'Haircut', pricePaise: 15000, priceIsFrom: false }], serviceCount: 1, openNow: false, closedToday: true, registered: false }),
  ]
  /** GET /salons/list and its count: the city, the limits, what fails */
  city = new CityListMock(() => this.salons.map((s) => (s.id === 's1' ? { ...s, pausedUntil: this.salonPausedUntil, notTakingBookings: this.notTakingBookings } : s)), salonMatches, (q) => searchIcons(q).length > 0)
  /** Continue with Google: on (else 503 GOOGLE_SIGN_IN_OFF), the one-time number kept for the person, tries in the hour */
  googleOn = true
  googleNonce: string | null = null
  googleStarts = 0
  googleTries = 0
  googleVerifies: Array<Record<string, unknown>> = []
  changeEmailPhoneCodes = 0
  /** The server says the phone's code is missing even though one was sent (the person's email was checked meanwhile) */
  googlePhoneCodeRequired = false
  googleTaken: string[] = []
  googleClientId = 'e2e-client.apps.googleusercontent.com'
  /** s1's closed days (holidays) in its booking window, yyyy-MM-dd */
  closedDates: string[] = []
  /** BookingService.salon: its subscription lapsed (no new online bookings; POST /bookings answers SALON_NOT_BOOKABLE). */
  notTakingBookings = false
  /** The salon this customer works in (owner, helper or barber), if any: its visits can't be rated (OWN_SALON). */
  worksAt: string | null = null
  /** Salons this account rated (another visit) in the last 30 days: a walk-in visit there answers 409 RATED_RECENTLY. */
  ratedSalonsRecently = new Set<string>()
  /** GET /me/salon-preferences */
  comeBackReminders = true
  salonOffers = true
  /** s1's offers running or to come (SalonOfferResponses.OfferView), soonest first */
  /**
   * The signed-in customer's earned Pro loyalty reward at s1 (Loyalty.rewardToShow: on Pro or within the 30 days
   * after), its percent; null when none. A new booking it lowers holds it (gone from here); a cancel gives it back.
   */
  loyaltyReward: number | null = null
  /** The salon's running loyalty on GET availability (Arjun's H2 (a), decided): null while it isn't running */
  loyaltyRule: { every: number; percent: number; count: number; countedSince?: string | null } | null = null
  /** Loyalty has ended at s1: the earned reward's last India day (`lastDay`, left out while there is none) */
  loyaltyLastDay: string | null = null
  /** What this customer lost when loyalty ended (`loyaltyEnded`): never while they have a reward, or for a booking being moved */
  loyaltyEnded: { rewardPercent: number | null; rewardLastDay: string | null } | null = null
  /** The backend before feat/loyalty-switch-2026-12 (live on 27 Dec): no lastDay, loyaltyEnded or rewardLastDay */
  beforeLoyaltySwitch = false
  /** The new server leaves the whole reward out where it can't be used (paused past its last day, no bookings taken); here it comes all
   *  the same, so that the app's own check is tested too */
  private rewardShown(percent: number | null) {
    return percent === null ? null : { percent, ...(this.loyaltyLastDay && !this.beforeLoyaltySwitch ? { lastDay: this.loyaltyLastDay } : {}) }
  }
  /** An older backend: GET availability without the loyalty field at all */
  loyaltyFieldMissing = false
  /** The customer's own birthday (GET/PUT/DELETE /me/birthday), null when none. */
  birthday: { month: number; day: number } | null = null
  /** How many times POST /bookings answered 409 PRICE_CHANGED. */
  priceChangedAnswers = 0
  offers: MockOffer[] = []
  /** The salon page's answer leaves the offers out, while its services still carry their offer price. */
  offersLeftOffPage = false
  /** A service's lowest price of the 30 days before the offers (by id); left out: its price now. */
  lowest: Record<string, { paise: number | null; period?: 'BEFORE_OFFER' }> = {}
  /** Answer like a backend from before part A: none of its new fields. */
  beforePartA = false
  /** The customer completed a visit at s1 (then its page has the offer-messages switch), and stopped them or not */
  /** Part B: saved salons and stopped messages (savedMock.ts) */
  saving = Object.assign(new SavedMock(), {
    cardOf: (id: string) => {
      const name = id === 's1' ? this.salonName : id === 's2' ? 'Royal Cuts' : `Salon ${id}`
      return {
        name,
        salon: card({
          id, name, area: SALON.area, city: SALON.city, distanceKm: 0, photoUrl: null, distanceMetres: 0,
          rating: SALON.rating, category: SALON.category, level: SALON.level, openNow: true, closedToday: false, registered: false,
          load: { date: new Date(Date.now() + IST).toISOString().slice(0, 10), level: 'MANY', nextFree: new Date(Date.now() + 3600_000).toISOString() },
        }),
      }
    },
  })
  visitedS1 = false
  /** Salon cards sent to this customer (cardsMock.ts) */
  cards = new CardsMock()
  mutedS1 = false
  /** A visit to s1 the salon typed in as a walk-in, never booked in the app (so no offer switch). */
  walkInS1 = false
  private refreshCount = 0
  private accessValid = new Set<string>()
  refreshTokens = new Map<string, 'live' | 'rotated' | 'revoked'>()
  /** Each swapped refresh token: when, and the one it was swapped for (for the refresh grace). */
  swaps = new Map<string, { at: number; successor: string }>()

  /** Refresh tokens the grace replaced (never reached their app), with when they were revoked. */
  graceReplaced = new Map<string, number>()
  /** How many refreshes the grace answered (a tab reloaded, or its answer lost, while its refresh was on the way). */
  graceUsed = 0

  /**
   * A new pair for a refresh token being swapped, remembering what it was swapped for. A grace swap keeps the first
   * swap's time: the grace counts from it (AuthService), it doesn't start again.
   */
  private rotate(old: string, at: number = Date.now()) {
    const pair = this.tokens()
    this.swaps.set(old, { at, successor: pair.refreshToken as string })
    return pair
  }
  /** Numbers with an account of their own (PHONE_IN_USE). */
  takenPhones = new Set<string>()
  /** Phone-change codes sent: new number → where the second went, wrong tries. Codes: 123456 (new number), 654321 (email), 111222 (current number). */
  phoneChangeCodes = new Map<string, { second: 'EMAIL' | 'PHONE'; phoneTries: number; secondTries: number }>()
  /** Phone-change sends today (5 at most, taken numbers included). */
  phoneChangeTries = 0
  /** Set: the account isn't settled until then (a sign-in or an email verified under 24 hours ago): PHONE_CHANGE_TOO_SOON */
  phoneChangeTooSoonUntil: string | null = null
  /** This person owns a salon whose page shows customers the number he signs in with (backend 6f2e24eb, PublicNumberRule.isSignInNumber). */
  customersSeePhone = false
  /** 409 PHONE_CHANGE_TOO_SOON as AuthService.requireSettled answers it: retryAt, Retry-After, and the India-time words */
  private tooSoon(ok: (status: number, json?: unknown, headers?: Record<string, string>) => Promise<void>) {
    const at = this.phoneChangeTooSoonUntil!
    const words = new Date(Date.parse(at) + 5.5 * 3_600_000).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'UTC' }).replace(' am', ' AM').replace(' pm', ' PM')
    return ok(409, { code: 'PHONE_CHANGE_TOO_SOON', message: `For your safety, you can change your number after ${words}.`, details: { retryAt: at } }, { 'Retry-After': String(Math.max(1, Math.round((Date.parse(at) - Date.now()) / 1000))) })
  }
  /** The next phone change goes through but its answer is lost on the way back. */
  loseNextPhoneChange = false
  /** How many refreshes sent a token that had already been swapped (the backend would sign out everywhere). */
  reused = 0
  /** Online booking paused for strikes until this instant (POST /bookings: 403 BOOKING_BLOCKED with details.until). */
  blockedUntil: string | null = null
  /** The account was deleted */
  deleted = false
  /** The next booking is refused with PROFILE_INCOMPLETE (the saved profile in the app was out of date). */
  profileIncompleteOnce = false
  /** Move targets (ISO) that answer SLOT_TAKEN once. */
  moveTakenOnce = new Set<string>()
  /** The salon's name on its page (a long one, to check the title bar on a small phone). */
  salonName = SALON.name
  /** The salon's photo link (none by default: the scissors placeholder) */
  salonPhoto: string | null = null
  /** The number its owner chose for customers (PublicNumberRule), 10 digits or 11 with a 0; null: none */
  salonPhone: string | null = null
  /** "Your salon's page" of s1, as customers get it: empty, as for every salon whose owner told nothing */
  says: { readyLine: string | null; ownWords: string | null } | null = null
  /** Service ids, in the owner's order; those that can't be booked are left out */
  knownFor: string[] = []
  /** The ticks, without WOMEN_STAFF (that comes from the barbers' `woman`) */
  goodToKnow: string[] = []
  landmark: string | null = null
  workPhotos: Array<{ id: string; url: string; smallUrl: string | null; serviceName: string | null }> = []
  /** BookingService.facesLeft: false past 200 salons a day: nobody's name and face */
  facesLeft = true
  /** WorkPhotoReports: what this person said of which photo, how many reports a day, and whether our team looks before hiding for them */
  photoReports = new Map<string, string>()
  photoReportsLeft = 10
  falseReportBefore = false
  /** What they answered to "Did you pay more?" (price_answers), by booking */
  priceAnswers = new Map<string, string>()
  /** BookingResponses.BarberCard: somebody of the staff as customers see them. `date`: also whether they are free that day */
  private person(b: MockBarber, date: string | null) {
    return {
      id: b.id, name: b.name, photoUrl: b.photoUrl,
      bestAt: SERVICES.filter((s) => b.bestAt?.includes(s.id)).map((s) => ({ serviceId: s.id, name: s.name })),
      freeThatDay: date === null ? null : !this.noTimesOn.has(date) && TIMES.some((t) => this.barberFree(b, date, t, istInstant(date, t))),
      woman: b.woman === true,
      ...(this.personKnown ? { person: b.person ?? 1 } : {}),
    }
  }
  /** SalonDetails' part of the salon's own page, field by field */
  private profile() {
    const staff = this.barbers.filter((b) => !b.off)
    const order = ['WOMEN_STAFF', 'WOMEN_ONLY', 'WOMEN_ROOM', 'AC', 'PARKING', 'CHILDREN', 'NO_STEPS']
    return {
      phone: this.salonPhone, publicPhone: this.salonPhone, says: this.says,
      knownFor: this.knownFor.flatMap((id) => SERVICES.filter((s) => s.id === id)).map((s) => ({ serviceId: s.id, name: s.name, icon: s.icon ?? null })),
      goodToKnow: order.filter((g) => (g === 'WOMEN_STAFF' ? staff.some((b) => b.woman) : this.goodToKnow.includes(g))),
      landmark: this.landmark,
      people: this.facesLeft ? staff.map((b) => this.person(b, null)) : [],
      workPhotos: this.workPhotos,
      photoSmallUrl: this.salonPhotoSmall, insidePhotoSmallUrls: this.insidePhotos.map((_, i) => this.insidePhotosSmall[i] ?? null),
      // As on its card in the list; null while it takes no online bookings
      load: this.notTakingBookings || this.salonPausedUntil ? null : ((this.salons.find((x) => x.id === 's1')?.load as object | undefined) ?? null),
    }
  }
  /** BookingService.asked: a booking of theirs, completed, still open for a rating, at one price; else null */
  private priceQuestion(b: Record<string, unknown>) {
    const asks = b.bookingNo !== null && b.status === 'COMPLETED' && b.rateUntil !== null && !b.priceIsFrom && (b.totalPricePaise as number) > 0
    return asks ? { pricePaise: b.totalPricePaise as number, answer: this.priceAnswers.get(b.id as string) ?? null } : null
  }
  /** The small copies (640 px wide) of the front photo and of the inside ones; none: null in the answer */
  salonPhotoSmall: string | null = null
  insidePhotosSmall: (string | null)[] = []
  /** GET /salons/{id}: the inside photos (approved ones only, in the owner's order, the first 3), kind, level and brand of s1 */
  insidePhotos: string[] = []
  salonCategory: string | null = 'UNISEX_SALON'
  salonLevel: string | null = 'NEIGHBOURHOOD'
  salonBrand: { name: string; branchName: string | null; branches: number } | null = null
  /** Royal Cuts (s2) left the app: its page answers 404. */
  s2Gone = false
  /** The salon was suspended: its pages answer 404 SALON_NOT_FOUND. */
  salonGone = false
  /** Paths (by suffix) answered 503 SERVICE_BUSY with Retry-After this many times. */
  busy = new Map<string, { times: number; retryAfter: number }>()
  /** How many next-page requests of the past bookings fail with 500 (the pages shown must stay). */
  failPastPages = 0
  /**
   * Salon pages, service lists and free-time checks one person may ask in a minute (app.salon.reads-per-minute);
   * past it, 429 TOO_MANY_REQUESTS with Retry-After until the minute is over.
   */
  readsPerMinute = 60
  /** Different salons whose page one person may open in a day (app.salon.pages-per-day); past it 429. */
  salonsPerDay = 200
  salonsOpened = new Set<string>()
  /** The salon reads counted in the current minute, and when that minute started. */
  salonReads: number[] = []
  /** Makes "sign out everywhere" fail on the backend. */
  failLogoutAll = false
  /** The next Book now answers this (an error with no step of its own on screen). */
  bookError: { status: number; code: string; message: string } | null = null
  /** Days with no free times at all (every start taken). */
  noTimesOn = new Set<string>()
  /** The salon paused its online bookings until this instant (GET /salons/s1 pausedUntil). */
  salonPausedUntil: string | null = null
  /** GET /salons/s1 registration; null: an older backend without the field. */
  registration: { paper: string; number?: string } | null = { paper: 'NOT_TOLD' }
  /**
   * BookingResponses.Slots.days (SalonLoads.days): each day's level for the day buttons, by date. A day not listed is
   * FULL when it has no times (noTimesOn) and MANY otherwise; null: can't be booked that day.
   */
  dayLevels: Record<string, 'MANY' | 'FILLING' | 'FULL' | null> = {}
  /** The next free-times read answers 429 (a refresh that fails: the 60-a-minute limit). */
  failSlotsOnce = false
  /** Shop codes (shops.shop_code) of the fake's salons, for GET /salons/by-code/{code}. */
  shopCodes: Record<string, string> = { '1042': 's1', '1187': 's2', '87v5vig': 's1' }
  /** The codes looked up, in order. */
  byCodeAsked: string[] = []
  /** GET services answers an empty list (the salon has no services yet). */
  noServices = false
  /** GET availability answers 409 NO_BARBER_FOR_SERVICES (no single barber does the chosen services together). */
  noBarberForAll = false
  /** The salon's barbers. One working barber: GET /barbers answers choose: false, and the app shows no choice. */
  barbers: MockBarber[] = [{ id: 'r1', name: 'Suresh', photoUrl: null }]
  /** Lists of barbers one person may ask in a day (BookingService.BARBER_LISTS_PER_DAY, 200); past it 429. */
  barberListsLeft = 200
  /** Whom the salon ever gave a booking to (AppointmentStore.givenTo): "booking person". */
  private given = new Set<string>()
  /** The salon gives a booking to another barber (SalonDayService.reassign), as the owner would: the customer is told. */
  reassign(id: string, barberId: string) {
    const b = this.booking(id)!
    const to = this.barbers.find((x) => x.id === barberId)!
    this.given.add(`${id} ${barberId}`)
    const asked = b.requestedBarber as { id: string; name: string; person?: number } | null
    const changed = asked !== null && !this.isAsked(b, to)
    Object.assign(b, {
      barber: this.shown(to),
      barberChanged: changed,
      lateCancelFrom: changed ? b.startsAt : b.lateCancelFrom,
    })
    // She chose a woman and it goes to somebody else: only with the salon's word that she agreed (piece 3b)
    const onSalonsWord = this.womenKnown && changed && b.choseWoman === true && to.woman !== true
    if (this.womenKnown) b.salonSaysYes = onSalonsWord
    if (onSalonsWord) {
      this.inbox.unshift({ id: `n${this.inbox.length + 1}`, type: 'BOOKING_YOUR_BARBER_CHANGED', title: 'Someone else will serve you', body: `${SALON.name} says you agreed that ${to.name} will serve you. Not right? Cancel free, or tell us in a chat.`, url: `/bookings/${id}`, sentAt: new Date().toISOString(), read: false })
      return
    }
    this.inbox.unshift({ id: `n${this.inbox.length + 1}`, type: changed ? 'BOOKING_YOUR_BARBER_CHANGED' : 'BOOKING_BARBER_CHANGED', title: 'Your barber changed', body: changed ? `You asked for ${asked.name} at ${SALON.name}. Your booking is now with ${to.name}. You can keep it, move it or cancel it.` : `Now with ${to.name}.`, url: `/bookings/${id}`, sentAt: new Date().toISOString(), read: false })
  }
  /** A backend that numbers who a profile is (`person`, 409 PERSON_CHANGED); false: the one before it. */
  personKnown = true
  /**
   * Somebody else on the same profile (PATCH /salon/staff/{id} with another name; `samePerson: false`, or left out by an older partner app
   * for a profile chosen as a woman): its number goes up and "Woman" ends. Everybody who asked for the one before and has a booking there
   * is told. What they chose keeps the name and the number they chose. One id, two names.
   */
  newPerson(barberId: string, name: string, samePerson?: false) {
    const him = this.barbers.find((x) => x.id === barberId)!
    const before = { ...him }
    // The old face and "Best at" go only when it was really said to be somebody else (left out, as older apps do: they stay)
    Object.assign(him, { name, woman: false, person: (him.person ?? 1) + 1, ...(samePerson === false ? { photoUrl: null, bestAt: [] } : {}) })
    for (const b of this.bookings) {
      if (b.status !== 'CONFIRMED' || (b.barber as { id: string } | null)?.id !== barberId) continue
      b.barber = this.shown(him)
      if (!b.requestedBarber || (b.requestedBarber as { id: string }).id !== before.id) continue
      Object.assign(b, { barberChanged: true, salonSaysYes: false, lateCancelFrom: b.startsAt })
      this.inbox.unshift({ id: `n${this.inbox.length + 1}`, type: 'BOOKING_YOUR_BARBER_CHANGED', title: 'Your barber changed', body: `You asked for ${(b.requestedBarber as { name: string }).name} at ${SALON.name}. Your booking is now with ${name}. You can keep it, move it or cancel it.`, url: `/bookings/${b.id as string}`, sentAt: new Date().toISOString(), read: false })
    }
  }
  /** Whether this is the very person asked for: the profile and its number. */
  private isAsked(b: Record<string, unknown>, x: MockBarber): boolean {
    const asked = b.requestedBarber as { id: string; person?: number } | null
    return asked !== null && asked.id === x.id && (asked.person ?? 1) === (x.person ?? 1)
  }
  /** Appointment.askedForIsGone: the profile they asked for is another person's now, whoever the booking is with. */
  private askedForIsGone(b: Record<string, unknown>): boolean {
    const asked = b.requestedBarber as { id: string } | null
    const now = this.barbers.find((x) => x.id === asked?.id)
    return now !== undefined && !this.isAsked(b, now)
  }
  /** 409 PERSON_CHANGED: the number sent isn't who is there now. */
  private otherPerson(id: unknown, person: unknown) {
    const x = this.barbers.find((y) => y.id === id)
    return this.personKnown && person !== undefined && x && person !== (x.person ?? 1)
      ? { staffId: x.id, person: x.person ?? 1, name: x.name } : null
  }
  /** `womanNotTold` on every booking of an answer, worked out at each reading (missing from the backend before piece 3b). */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private notTold(json: any): any {
    if (Array.isArray(json)) return json.map((x) => this.notTold(x))
    if (json === null || typeof json !== 'object') return json
    if ('bookingNo' in json && 'heldUntil' in json) return { ...(this.personKnown ? { unchanged: false } : {}), ...json, ...this.numbered(json), ...(this.womenKnown ? { womanNotTold: json.choseWoman === true && json.barberChanged === true && !this.barbers.some((x) => x.id === json.barber?.id && x.woman) } : {}) }
    return 'booking' in json && 'countedAsLate' in json ? { ...json, booking: this.notTold(json.booking) } : json
  }
  /** `barber.person` and `requestedBarber.person` on every booking of an answer; a test's own booking without a number is the first person. */
  private numbered(json: Record<string, unknown>) {
    if (!this.personKnown) return {}
    const one = (x: unknown) => (x ? { person: 1, ...(x as object) } : x)
    return { barber: one(json.barber), requestedBarber: one(json.requestedBarber) }
  }
  /** A new person on the profile of the one she chose, and not kept. */
  private newOnHers = (b: Record<string, unknown>) =>
    b.barberChanged === true && b.requestedBarber !== null && (b.barber as { id: string } | null)?.id === (b.requestedBarber as { id: string }).id
  /** A backend with `choseWoman`, `salonSaysYes` and `anyone` (piece 3b); false: the one before it. */
  womenKnown = true
  private shown = (b: MockBarber) => ({ id: b.id, name: b.name, photoUrl: b.photoUrl, ...(this.personKnown ? { person: b.person ?? 1 } : {}) })
  /** Who a booking for which she chose a woman may be moved to when nobody is named; null: anybody. */
  private forHer(b: Record<string, unknown>, anyone: boolean, ids: string[]): MockBarber[] | null {
    if (!b.choseWoman || anyone) return null
    const withNow = this.newOnHers(b) ? undefined : (b.barber as { id: string } | null)?.id
    return this.able(ids).filter((x) => x.woman || x.id === withNow || this.isAsked(b, x))
  }
  /** The working barbers who do all of these services. */
  private able(ids: string[]): MockBarber[] {
    return this.barbers.filter((b) => !b.off && ids.every((s) => !b.does || b.does.includes(s)))
  }
  /** Whether this barber is free at this start (the booking being moved counts as free). */
  private barberFree(b: MockBarber, date: string, time: string, startAt: string, except?: string): boolean {
    return !b.fullOn?.includes(date) && !b.busyAt?.includes(time)
      && !this.bookings.some((x) => x.id !== except && x.status === 'CONFIRMED' && x.requestedBarber && (x.barber as { id: string } | null)?.id === b.id && x.startsAt === startAt)
  }
  /** BookingService.hisSlotTaken: his own nearest free starts that day, and whether another barber is free then. */
  private hisSlotTaken(him: MockBarber, ids: string[], startAt: string, except?: string) {
    const ist = new Date(Date.parse(startAt) + IST).toISOString()
    const date = ist.slice(0, 10)
    const free = (b: MockBarber) => TIMES.map((t) => ({ t, at: istInstant(date, t) })).filter((x) => x.at !== startAt && !this.gone.has(x.at) && this.barberFree(b, date, x.t, x.at, except)).map((x) => x.at)
    const nearest = free(him).sort((x, y) => Math.abs(Date.parse(x) - Date.parse(startAt)) - Math.abs(Date.parse(y) - Date.parse(startAt))).slice(0, 3).sort()
    const anyBarberFree = this.able(ids).some((b) => b.id !== him.id && this.barberFree(b, date, ist.slice(11, 16), startAt, except))
    return { nearest, anyBarberFree }
  }
  /** GETs that answer 503 (a weak signal), by path and query: `times` more times, or -1 for as long as listed. */
  failReads: { path: RegExp; times: number }[] = []

  /** The user as AuthResponses.UserResponse answers it: with consentNeeded and policyVersion (X-Clozest-Client: customer). */
  me(): MockUser & { consentNeeded: boolean; policyVersion: string } {
    return { ...this.user, consentNeeded: this.agreedVersion !== undefined && this.agreedVersion !== this.policyVersion, policyVersion: this.policyVersion }
  }

  /** A signed-in, complete user, saved as the app saves it. */
  static completeUser(): MockUser {
    return { id: 'u1', phone: '9848012345', name: 'Riya Sharma', email: 'riya@example.com', emailVerified: true, admin: false }
  }

  /**
   * AuthController: GET and PATCH /auth/me, consent, the email steps, the new number and "lost phone" look it up; a sign-in and a refresh
   * answer null.
   */
  private looked() {
    return { ...this.me(), customersSeePhone: this.customersSeePhone }
  }

  /** The phone's clock is this many ms ahead of the server's (behind: negative). A test moves the page's clock by the same (phoneClock). */
  phoneAheadBy = 0
  private tokenAt = 0

  private tokens() {
    this.refreshCount++
    // JwtService: a JWT with the second it was made (`iat`), by which the app knows the server's time
    const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
    const iat = Math.floor(this.tokenAt / 1000)
    const access = `${part({ alg: 'HS256' })}.${part({ sub: this.user.id, iat, exp: iat + 900, adm: false, gen: 0, n: this.refreshCount })}.not-signed`
    const refresh = `refresh-${this.refreshCount}`
    this.accessValid.add(access)
    this.refreshTokens.set(refresh, 'live')
    return {
      accessToken: access,
      accessExpiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
      refreshToken: refresh,
      refreshExpiresAt: new Date(Date.now() + 30 * 86400_000).toISOString(),
      user: { ...this.me(), customersSeePhone: null as boolean | null },
      newUser: this.user.name === null,
    }
  }

  /** After "Change number" and "lost phone"; the number it had already: nothing changed, nothing to say (false). */
  private moved(changed: boolean) {
    const tokens = this.tokens()
    return { ...tokens, user: { ...tokens.user, customersSeePhone: changed && this.customersSeePhone } }
  }

  /** Prepares a saved session for the app to pick up (as if the person signed in earlier). */
  savedSession(): string {
    const refresh = `refresh-saved-${++this.refreshCount}`
    this.refreshTokens.set(refresh, 'live')
    return JSON.stringify({ refreshToken: refresh, user: this.user })
  }

  /** A visit that ended an hour ago, still to be rated (for 14 days after it ended). */
  completedVisit(id = 'b9') {
    const start = Date.now() - 2 * 3600_000
    const b = { ...this.makeBooking(id, ['v1'], new Date(start).toISOString()), status: 'COMPLETED', startCode: null, canChange: false, canMove: false }
    b.rateUntil = new Date(start + 30 * 60_000 + 14 * 86400_000).toISOString()
    this.bookings.push(b)
    return b
  }

  booking(id: string) {
    return this.bookings.find((b) => b.id === id)
  }

  /**
   * A walk-in visit the salon added for this phone number, which the backend asked this account to rate ("How was your
   * visit?", BOOKING_RATE_VISIT, link /bookings/{id}?rate=1; api.md "How was your visit? at once", BookingService.mineOrAsked).
   * Answered as BookingView does for it: `bookingNo` null (a walk-in has none), no start code, nothing to change or move,
   * rateable for 14 days after it ended. Only that account may read and rate it; every other call on it (cancel, move,
   * keep barber, earlier alert) and any other account's read is 404 NOT_FOUND "No such booking." It is in the past list only
   * (/me/bookings?when=past lists it, read-only). `mine: false` is somebody else's walk-in (another number).
   */
  walkInVisit(id = 'w1', { mine = true, endedMinutesAgo = 20 }: { mine?: boolean; endedMinutesAgo?: number } = {}) {
    const end = Date.now() - endedMinutesAgo * 60_000
    const start = end - 30 * 60_000
    const base = this.makeBooking(id, ['v1'], new Date(start).toISOString())
    const b = {
      ...base,
      bookingNo: null as string | null,
      endsAt: new Date(end).toISOString(),
      status: 'COMPLETED',
      startCode: null,
      canChange: false,
      canMove: false,
      // BookingService.views: the barber the salon put on the walk-in (name, no photo once it is over); none was asked for
      barber: { id: this.barbers[0].id, name: this.barbers[0].name, photoUrl: null },
      requestedBarber: null,
      rateUntil: new Date(end + 14 * 86400_000).toISOString(),
    }
    this.walkInVisits.push(b)
    if (!mine) this.walkInsOfOthers.add(id)
    // VisitFollowUpJob.prompts: "How was your visit?" to the account, with the link /bookings/{id}?rate=1 (only to the
    // account it is asked of)
    if (mine) {
      this.inbox.unshift({ id: `n${this.inbox.length + 1}`, type: 'BOOKING_RATE_VISIT', title: 'How was your visit?', body: `Rate your Haircut at ${SALON.name}. It helps others choose, and tells the salon what went well.`, url: `/bookings/${id}?rate=1`, sentAt: new Date().toISOString(), read: false })
    }
    return b
  }

  /** Walk-in visits this account was asked to rate (or, with `mine: false`, somebody else's): in no list. */
  walkInVisits: Array<Record<string, any>> = []
  walkInsOfOthers = new Set<string>()

  /** Directions and "I can't find the salon" */
  way = new WayMock()
  /** Google's map, never the real one */
  map = new FakeMap()

  /**
   * A message in the list, in the server's words (notices/en.properties at e703b395, SalonNotices, AccountMovedNotices). The booking's open
   * the booking; the account's have no page (`url` null). "I can't find the salon" answered, a new number and an email added come by
   * themselves; the server's jobs and our team (no answer, not counted, a strike removed) are played by a test.
   */
  tell(type: 'CANT_FIND_NO_ANSWER' | 'CANT_FIND_ANSWERED' | 'CANT_FIND_NOT_COUNTED' | 'STRIKE_REMOVED' | 'ACCOUNT_MOVED' | 'EMAIL_ADDED', about: Record<string, any> | string, answer?: 'COMING_OUT' | 'WILL_CALL') {
    const b = typeof about === 'string' ? null : about
    const ist = b ? new Date(b.startsAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).toUpperCase() : ''
    const [title, body] = {
      CANT_FIND_NO_ANSWER: ["The salon hasn't answered yet", `Open your booking at ${b?.salonName} to see what you can do.`],
      CANT_FIND_ANSWERED: answer === 'WILL_CALL' ? ['The salon will call you', `${b?.salonName}: keep your phone near.`] : ['The salon is coming out', `${b?.salonName}: stay where you are.`],
      CANT_FIND_NOT_COUNTED: ["This doesn't count as missed", `Nobody at ${b?.salonName} answered your message, so your booking at ${ist} doesn't count as missed.`],
      STRIKE_REMOVED: ["It doesn't count any more", `We looked at your booking at ${b?.salonName} on ${b ? new Date(b.startsAt).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }).replace(',', '') : ''}, ${ist}. It doesn't count as missed or cancelled late.`],
      ACCOUNT_MOVED: ['Your account moved to a new number', `Your Clozest account was moved to a new phone number ending ${about}. If this wasn't you, contact us at once: +91 63016 47629.`],
      EMAIL_ADDED: ['Email added to your account', `${about} was added to your Clozest account. If this wasn't you, contact us at once: +91 63016 47629.`],
    }[type]
    this.inbox.unshift({ id: `n-${type}-${this.inbox.length + 1}`, type, title, body, url: b ? `/bookings/${b.id}` : null, sentAt: new Date().toISOString(), read: false })
  }

  async attach(context: BrowserContext) {
    this.way.tell = (type, b, answer) => this.tell(type, b, answer)
    await this.map.attach(context)
    // Google's sign-in script is never reached from a test: without a stub (e2e/google.spec.ts adds one) it fails to load,
    // which the email step takes as "Google can't answer here" and shows no button
    await context.route('https://accounts.google.com/**', (route) => route.abort())
    const setOffline = context.setOffline.bind(context)
    context.setOffline = async (offline) => {
      this.offline = offline
      await setOffline(offline)
    }
    await context.route(`${API}/**`, async (route) => {
      // Playwright answers a routed request also while the browser is offline: here nothing leaves the phone then, as in life
      if (this.offline) return route.abort('internetdisconnected')
      try {
        await this.handle(this.losesAnswer(route))
      } catch (e) {
        console.error('mock api failed on', route.request().method(), route.request().url(), e)
        await route.fulfill({ status: 500, body: JSON.stringify({ code: 'MOCK_FAILED', message: String(e) }) })
      }
    })
  }

  private async handle(route: Route) {
    const req = route.request()
    const url = new URL(req.url())
    const method = req.method()
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: this.cors() })
    // Support files (photos and PDFs here, a video to the fake R2): before the body is read as JSON
    if (await this.ticketFiles.handle(route, url, method, this.user.id, this.cors())) return
    const body = req.postData() ? JSON.parse(req.postData()!) : undefined
    const auth = req.headers()['authorization'] ?? null
    this.calls.push({ method, path: url.pathname + url.search, body, auth, idempotencyKey: req.headers()['idempotency-key'] ?? null, at: Date.now() })
    // The server's time is the page's: a test that sets the page to the evening means the evening, not a phone with a wrong clock
    if (method === 'POST' && url.pathname.startsWith('/api/v1/auth/')) {
      const page = await Promise.resolve().then(() => req.frame().evaluate(() => Date.now())).catch(() => Date.now())
      this.tokenAt = page - this.phoneAheadBy
    }
    // A test's failing reads (a weak signal): GET answers 503 SERVICE_BUSY while the path matches, `times` times (-1: until
    // removed)
    const failing = method === 'GET' ? this.failReads.find((f) => f.path.test(url.pathname + url.search) && f.times !== 0) : undefined
    if (failing) {
      if (failing.times > 0) failing.times -= 1
      // As GlobalExceptionHandler.handleUnavailable: 503 SERVICE_BUSY with Retry-After 5 (the client waits and tries once more)
      return route.fulfill({ status: 503, headers: { ...this.cors(), 'content-type': 'application/json', 'Retry-After': '5' }, body: JSON.stringify({ code: 'SERVICE_BUSY', message: "We're having a short problem. Try again in a few seconds.", details: {} }) })
    }
    const p = url.pathname.replace('/api/v1', '')
    const ok = (status: number, json?: unknown, extra: Record<string, string> = {}, ownTag?: string) => {
      const text = json === undefined ? '' : JSON.stringify(this.notTold(this.way.into(json)))
      // Every successful GET carries an ETag (the bell's and the inbox's first page the backend's own "n1-…"); sent
      // back unchanged as If-None-Match, the answer is 304 with no body
      const etag = method === 'GET' && status >= 200 && status < 300 ? (ownTag ?? etagOf(text)) : null
      if (etag && matches(req.headers()['if-none-match'], etag)) {
        this.notModified.push(url.pathname + url.search)
        return route.fulfill({ status: 304, headers: { ...this.cors(), ETag: etag }, body: '' })
      }
      return route.fulfill({
        status,
        headers: { ...this.cors(), 'Content-Type': 'application/json', ...(etag ? { ETag: etag } : {}), ...extra },
        body: text,
      })
    }
    const fail = (status: number, code: string, message: string, details: Record<string, unknown> = {}) =>
      ok(status, { code, message, details })

    // ---------- sign-in (public) ----------
    // AuthRequests.SendOtp (backend 3861623): phone, captchaToken and the optional app ("CUSTOMER" or "PARTNER": the
    // SMS then carries that app's hash; missing or unknown: the plain SMS)
    if (p === '/auth/otp/send') {
      const unknown = Object.keys((body as Record<string, unknown> | undefined) ?? {}).find((k) => !['phone', 'captchaToken', 'app'].includes(k))
      if (unknown) return fail(400, 'UNKNOWN_FIELD', `'${unknown}' is not a field of this request`, { field: unknown })
      return ok(202)
    }
    if (p === '/auth/otp/verify') {
      if (body.code === '999999') return fail(400, 'CODE_EXPIRED', 'This code has expired. Ask for a new one.')
      if (body.code === '555555') return fail(429, 'TOO_MANY_ATTEMPTS', 'Too many wrong tries. Ask for a new code.')
      if (body.code !== '123456') return fail(400, 'WRONG_CODE', 'That code is not right. 4 tries left.')
      // A new account (no name yet) has agreed to nothing; one set up by the test before has
      if (this.agreedVersion === undefined) this.agreedVersion = this.user.name === null ? null : this.policyVersion
      return ok(200, this.tokens())
    }
    if (p === '/auth/refresh') {
      const state = this.refreshTokens.get(body.refreshToken)
      if (state === 'rotated') {
        // AuthService.refresh's grace: swapped under 30 s ago and the token it was swapped for never used, it is the
        // app that reloaded (or lost the answer) while its refresh was on the way: a new pair, the unused one ends
        const swap = this.swaps.get(body.refreshToken)
        const since = swap ? Date.now() - swap.at : Infinity
        if (swap && since <= REFRESH_GRACE_MS && this.refreshTokens.get(swap.successor) === 'live') {
          this.graceUsed++
          this.refreshTokens.set(swap.successor, 'revoked')
          this.graceReplaced.set(swap.successor, Date.now())   // revoked now: its own grace counts from here
          return ok(200, this.rotate(body.refreshToken, swap.at))
        }
        // Within the retry time (60 s) it is the app retrying: "sign in again" on that device; later, a copy
        if (since <= RETRY_GRACE_MS) return fail(401, 'INVALID_REFRESH_TOKEN', 'Sign in again.')
        this.reused++
        return fail(401, 'REFRESH_TOKEN_REUSED', 'For your safety you were signed out everywhere. Sign in again.')
      }
      // GRACE_REPLACED: the pair the grace replaced, back after the grace: someone else had the token
      const replacedAt = this.graceReplaced.get(body.refreshToken)
      if (state === 'revoked' && replacedAt !== undefined && Date.now() - replacedAt > REFRESH_GRACE_MS) {
        this.reused++
        return fail(401, 'REFRESH_TOKEN_REUSED', 'For your safety you were signed out everywhere. Sign in again.')
      }
      if (state !== 'live') return fail(401, 'INVALID_REFRESH_TOKEN', 'Sign in again.')
      this.refreshTokens.set(body.refreshToken, 'rotated')
      return ok(200, this.rotate(body.refreshToken))
    }
    if (p === '/auth/logout') {
      // Signed out: the token ends ("sign in again" if it comes back), not a swap
      this.refreshTokens.set(body.refreshToken, 'revoked')
      return ok(204)
    }

    // "Lost phone" (AuthService.startRecovery, completeRecovery): 202 whether the email is known or not; every earlier token ends
    if (p === '/auth/recover/start') return normalize(body.newPhone) ? ok(202) : fail(400, 'INVALID_PHONE', 'Enter a 10-digit Indian mobile number')
    if (p === '/auth/recover/complete') {
      if (body.emailCode !== '654321' || body.phoneCode !== '123456') return fail(400, 'WRONG_CODE', 'That code is not correct', { attemptsLeft: 4 })
      if (!this.user.emailVerified || String(body.email).trim().toLowerCase() !== this.user.email) return fail(400, 'RECOVERY_FAILED', "These details don't match an account")
      const phone = normalize(body.newPhone)!
      if (this.takenPhones.has(phone)) return fail(409, 'PHONE_IN_USE', 'This phone number already has its own account')
      const changed = phone !== this.user.phone
      for (const t of this.refreshTokens.keys()) this.refreshTokens.set(t, 'revoked')
      this.accessValid.clear()
      this.user = { ...this.user, phone }
      if (changed) this.tell('ACCOUNT_MOVED', phone.slice(-4))
      return ok(200, this.moved(changed))
    }

    // ---------- everything else needs a valid access token ----------
    const token = auth?.replace('Bearer ', '') ?? ''
    if (!this.accessValid.has(token)) return fail(401, 'TOKEN_EXPIRED', 'Your session has expired. Refresh it.')
    // ConsentRequiredFilter: until the person agrees to the policy in force, only /auth and turning notifications off
    if (!p.startsWith('/auth/') && !p.startsWith('/me/push-') && this.me().consentNeeded) {
      return fail(403, 'CONSENT_NEEDED', 'Agree to the privacy policy first.')
    }

    // 503 SERVICE_BUSY with Retry-After, as GlobalExceptionHandler answers a statement past its time limit
    for (const [suffix, b] of this.busy) {
      if (p.endsWith(suffix) && b.times > 0) {
        b.times -= 1
        return ok(503, { code: 'SERVICE_BUSY', message: "We're having a short problem. Try again in a few seconds.", details: {} }, { 'Retry-After': String(b.retryAfter) })
      }
    }

    // ---------- changing the phone number (AuthService.sendPhoneChangeCode, changePhone), in its order ----------
    if (p === '/auth/me/phone/send-code') {
      const phone = normalize(body.newPhone)
      if (!phone) return fail(400, 'INVALID_PHONE', 'Enter a 10-digit Indian mobile number')
      if (phone === this.user.phone) return fail(400, 'SAME_PHONE', 'This is already your number.')
      if (this.takenPhones.has(phone)) return fail(409, 'PHONE_IN_USE', 'This phone number already has its own account')
      // AuthService.requireSettled (backend 795da3f, Nikhil's follow-up): a sign-in, or an email verified, under 24 hours
      // ago: not settled yet
      if (this.phoneChangeTooSoonUntil) return this.tooSoon(ok)
      if (++this.phoneChangeTries > 5) return fail(429, 'TOO_MANY_CODES', "You've asked for codes to change your number 5 times today. Try again tomorrow.")
      // The second code: to the verified email, else to the number the account has now
      const toEmail = this.user.emailVerified
      this.phoneChangeCodes.set(phone, { second: toEmail ? 'EMAIL' : 'PHONE', phoneTries: 0, secondTries: 0 })
      return ok(200, toEmail
        ? { secondCodeTo: 'EMAIL', sentTo: `${this.user.email!.charAt(0)}***${this.user.email!.slice(this.user.email!.indexOf('@'))}` }
        : { secondCodeTo: 'PHONE', sentTo: `ending ${this.user.phone.slice(6)}` })
    }
    if (p === '/auth/me/phone') {
      // Checked again at step 2 (the codes may have been asked for before)
      if (this.phoneChangeTooSoonUntil) return this.tooSoon(ok)
      if (!body.phoneCode || !body.secondCode) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { secondCode: 'must not be blank' })
      const phone = normalize(body.newPhone)
      if (!phone) return fail(400, 'INVALID_PHONE', 'Enter a 10-digit Indian mobile number')
      const sent = this.phoneChangeCodes.get(phone)
      if (!sent) return fail(400, 'CODE_EXPIRED', 'This code has expired. Ask for a new one.')
      // Checked one after the other, each with its own tries: the new number's code, then the second code (looked for
      // where the account's second code goes now: none there if the email changed since the codes were sent)
      const check = (which: 'phoneTries' | 'secondTries', right: boolean) => {
        if (right) return null
        sent[which]++
        if (sent[which] >= 5) {
          this.phoneChangeCodes.delete(phone)
          return fail(429, 'TOO_MANY_ATTEMPTS', 'Too many wrong codes. Ask for a new one.')
        }
        return fail(400, 'WRONG_CODE', 'That code is not correct', { attemptsLeft: 5 - sent[which] })
      }
      const first = check('phoneTries', body.phoneCode === '123456')
      if (first) return first
      if ((sent.second === 'EMAIL') !== this.user.emailVerified) return fail(400, 'CODE_EXPIRED', 'This code has expired. Ask for a new one.')
      const second = check('secondTries', body.secondCode === (sent.second === 'EMAIL' ? '654321' : '111222'))
      if (second) return second
      // Refused under the lock: the codes stay for another try
      if (this.takenPhones.has(phone)) return fail(409, 'PHONE_IN_USE', 'This phone number already has its own account')
      this.phoneChangeCodes.delete(phone)
      // Every earlier token ends (revoked: a refresh with one is refused, not reuse); this device gets a new pair
      for (const t of this.refreshTokens.keys()) this.refreshTokens.set(t, 'revoked')
      this.accessValid.clear()
      this.user = { ...this.user, phone }
      this.tell('ACCOUNT_MOVED', phone.slice(-4))
      const tokens = this.moved(true)
      if (this.loseNextPhoneChange) {
        this.loseNextPhoneChange = false
        return route.abort('connectionreset')
      }
      return ok(200, tokens)
    }
    // PolicyConsents.accept: 400 VALIDATION_FAILED (details.adult) without the 18+ confirmation, 409 POLICY_CHANGED
    // (details.version: the one in force) for another version; agreeing again changes nothing
    if (p === '/auth/me/consent' && method === 'POST') {
      if (body?.adult !== true) {
        return fail(400, 'VALIDATION_FAILED', 'Clozest is for people aged 18 or over.', { adult: 'Confirm you are 18 or older' })
      }
      if (typeof body.version !== 'string' || body.version.trim() !== this.policyVersion) {
        return fail(409, 'POLICY_CHANGED', 'Our privacy policy has changed. Read the new one, then agree.', { version: this.policyVersion })
      }
      this.agreedVersion = this.policyVersion
      return ok(200, this.looked())
    }
    // Deleting the account (AuthController): what to know before, the code, the end. A pause for missed bookings stays on the number
    // (`blockedUntil`, also for the next account with it): it no longer stops the deletion
    if (p === '/auth/me/delete' && method === 'GET') {
      const until = this.blockedUntil && Date.parse(this.blockedUntil) > Date.now() ? this.blockedUntil : null
      return ok(200, { bookingPausedUntil: until, bookingPausedUntilDay: until ? new Date(Date.parse(until) - 1 + 5.5 * 3_600_000).toISOString().slice(0, 10) : null })
    }
    if (p === '/auth/me/delete-code' && method === 'POST') return ok(202)
    if (p === '/auth/me/delete' && method === 'POST') {
      if (body?.code !== '123456') return fail(400, 'WRONG_CODE', 'That code is not right. 4 tries left.')
      this.accessValid.clear()
      this.refreshTokens.clear()
      this.deleted = true
      return ok(204)
    }
    if (p === '/auth/me' && method === 'GET') return ok(200, this.looked())
    // AuthController.updateMe: name and language both optional, at least one sent ({} → 400 on `name`). The name's
    // size is checked first (@Valid: a bad name and a bad language report only the name); then a language outside the
    // six is VALIDATION_FAILED on `language`; "language": null clears it. All or nothing: nothing saved on a 400.
    if (p === '/auth/me' && method === 'PATCH') {
      const nameSent = body?.name !== undefined && body?.name !== null
      const languageSent = body != null && typeof body === 'object' && 'language' in body
      if (nameSent && (typeof body.name !== 'string' || body.name.trim().length < 2 || body.name.length > 60)) {
        return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { name: 'size must be between 2 and 60' })
      }
      if (!nameSent && !languageSent) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { name: 'send a name or a language' })
      if (languageSent && body.language !== null && !LANGUAGE_CODES.includes(body.language)) {
        return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { language: 'must be one of en, hi, te, mr, ta, kn' })
      }
      this.user = {
        ...this.user,
        ...(nameSent ? { name: String(body.name).trim() } : {}),
        ...(languageSent ? { language: body.language ?? null } : {}),
      }
      return ok(200, this.looked())
    }
    // Continue with Google (GoogleEmail.java; api.md section 6): a one-time nonce for this person, then Google's token for it
    if (p === '/auth/email/google/start' && method === 'POST') {
      if (!this.googleOn) return fail(503, 'GOOGLE_SIGN_IN_OFF', "Continue with Google isn't available. Type your email instead.")
      if (++this.googleTries > 20) return ok(429, { code: 'TOO_MANY_REQUESTS', message: 'Too many tries. Try again later.', details: {} }, { 'Retry-After': '600' })
      this.googleStarts++
      this.googleNonce = `nonce-${this.googleStarts}`
      return ok(200, { nonce: this.googleNonce, expiresAt: new Date(Date.now() + 600_000).toISOString() })
    }
    if (p === '/auth/email/google' && method === 'POST') {
      if (!this.googleOn) return fail(503, 'GOOGLE_SIGN_IN_OFF', "Continue with Google isn't available. Type your email instead.")
      if (++this.googleTries > 20) return ok(429, { code: 'TOO_MANY_REQUESTS', message: 'Too many tries. Try again later.', details: {} }, { 'Retry-After': '600' })
      this.googleVerifies.push(body ?? {})
      const invalid = () => fail(400, 'GOOGLE_TOKEN_INVALID', "That didn't work. Tap Continue with Google again, or type your email.")
      let claims: { nonce?: string; email?: string; email_verified?: boolean; hd?: string; aud?: string } | null = null
      try {
        claims = JSON.parse(Buffer.from(String(body?.idToken).split('.')[1], 'base64url').toString('utf8'))
      } catch {
        return invalid()
      }
      if (!claims || claims.aud !== this.googleClientId || claims.email_verified !== true || !claims.email || !this.googleNonce || claims.nonce !== this.googleNonce) return invalid()
      if (!(claims.email.endsWith('@gmail.com') || claims.hd)) return fail(400, 'GOOGLE_EMAIL_NOT_PROVEN', "Google can't vouch for this email. Type it in, and we'll send it a code.")
      if (this.googlePhoneCodeRequired || (this.user.emailVerified && !body?.phoneCode)) return fail(403, 'PHONE_CODE_REQUIRED', 'Enter the code sent to your phone.')
      if (this.user.emailVerified && body.phoneCode !== '123456') return fail(400, 'WRONG_CODE', 'That code is not right.')
      if (this.googleTaken.includes(claims.email)) return fail(409, 'EMAIL_IN_USE', 'This email is already used by another account.')
      this.googleNonce = null   // used up
      this.tell('EMAIL_ADDED', dots(claims.email))
      this.user = { ...this.user, email: claims.email, emailVerified: true }
      return ok(200, this.looked())
    }
    // Change email: the SMS code to the phone, before a checked email is replaced (typed or with Google)
    if (p === '/auth/email/change-phone-code') {
      this.changeEmailPhoneCodes++
      return ok(202)
    }
    if (p === '/auth/email/send-code') return ok(202)
    if (p === '/auth/email/verify') {
      if (body.code !== '654321') return fail(400, 'WRONG_CODE', 'That code is not right.')
      if (!this.user.emailVerified || this.user.email !== body.email) this.tell('EMAIL_ADDED', dots(String(body.email)))
      this.user = { ...this.user, email: body.email, emailVerified: true }
      return ok(200, this.looked())
    }
    // The support chat (api.md section 1)
    if (p.startsWith('/helpdesk/chat')) {
      const answer = async (r: ChatReply) => {
        if (r.status === -1) return route.abort('connectionreset')
        return method === 'GET'
          ? ok(r.status, r.json, r.headers)
          : route.fulfill({ status: r.status, headers: { ...this.cors(), 'Content-Type': 'application/json', ...(r.headers ?? {}) }, body: JSON.stringify(r.json) })
      }
      if (p === '/helpdesk/chat' && method === 'GET') {
        if (this.chat.readDelayMs) await new Promise((r) => setTimeout(r, this.chat.readDelayMs))
        return answer(this.chat.read(url))
      }
      if (p === '/helpdesk/chat/state' && method === 'GET') {
        this.chat.reads.state++
        return ok(200, this.chat.state())
      }
      if (p === '/helpdesk/chat/read' && method === 'PUT') return answer(this.chat.mark(body ?? {}))
      if (p === '/helpdesk/chat/messages' && method === 'POST') return answer(this.chat.send(body ?? {}, (ids, owner) => this.ticketFiles.take(ids, owner)))
    }
    // "Need help" (TicketService.ask), in its order: the files and words (400), the screen key (400), a verified email
    // and a name (403), the same question with its files again (kept once), then 5 new ones an hour (429)
    if (p === '/helpdesk/tickets' && method === 'POST') {
      const text = String(body.message ?? '').trim()
      if (text.length < 10 || text.length > 5000) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { message: 'write 10 to 5000 characters' })
      if (badAbout(body.about)) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { about: 'a screen key: lowercase letters, digits and / : _ . - (at most 60)' })
      if (!this.user.emailVerified || !this.user.name) {
        return fail(403, 'PROFILE_INCOMPLETE', 'Verify your email and tell us your name first.', {
          missing: [...(this.user.emailVerified ? [] : ['email']), ...(this.user.name ? [] : ['name'])],
        })
      }
      // TicketService.sameQuestion: the answer was lost and they sent it again with the same words and files (files
      // go with one message each, so a second send can only be the same one): the same ticket, kept once
      const fileIds = Array.isArray(body.fileIds) ? (body.fileIds as string[]) : []
      if (fileIds.length > 0) {
        const same = this.tickets.find((t) => t.owner === this.user.id && t.messages[0]?.body === text
          && Date.now() - Date.parse(t.messages[0].at) < 2 * 60_000
          && (t.messages[0].files ?? []).map((f) => f.id).sort().join() === [...fileIds].sort().join())
        if (same) return ok(201, { id: same.id, number: same.number, sentTo: this.user.email })
      }
      const hourAgo = new Date(Date.now() - 3600_000).toISOString()
      if (this.tickets.filter((t) => t.owner === this.user.id && t.createdAt >= hourAgo).length >= 5) {
        return fail(429, 'TOO_MANY_TICKETS', "You've sent several requests in the last hour. We'll answer those first; add anything more by replying to our email.")
      }
      const taken = this.ticketFiles.take(body.fileIds, this.user.id)
      if (!Array.isArray(taken)) return fail(taken.status, taken.code, taken.message)
      // TicketService.ask: the subject typed (2 letters or more), else the message's first words (at most 100)
      const typed = String(body.subject ?? '').trim().replace(/\s+/g, ' ')
      const t = this.newTicket(body.app, typed.length >= 2 ? typed : subjectFrom(text), text)
      t.messages[0].files = taken
      t.messages[0].about = body.about ? String(body.about).trim() : null
      return ok(201, { id: t.id, number: t.number, sentTo: this.user.email })
    }
    // "My requests" (TicketService.mine / myTicket / addToMine): only this person's, newest activity first. With
    // open=true (TicketService.mineOpen): every one not resolved, newest sent first, at most 100
    if (p === '/helpdesk/tickets' && method === 'GET') {
      if (url.searchParams.get('open') === 'true' && this.openDelayMs) await new Promise((r) => setTimeout(r, this.openDelayMs))
      if (this.failMyRequests > 0) {
        this.failMyRequests -= 1
        return fail(503, 'SERVICE_BUSY', "We're having a short problem. Try again in a few seconds.")
      }
      if (url.searchParams.get('open') === 'true') {
        const open = this.tickets.filter((t) => t.owner === this.user.id && t.status !== 'RESOLVED')
          // TicketStore.openOfRequester: ORDER BY created_at DESC, id (the same moment: the lower id first, compared as
          // Postgres does, character by character, not by locale)
          .sort((a, b) => compareTimes(b.createdAt, a.createdAt) || byId(a.id, b.id)).slice(0, 100)
        return ok(200, open.map(myTicket))
      }
      const mine = this.tickets.filter((t) => t.owner === this.user.id)
        // TicketStore.ofRequester: ORDER BY last_message_at DESC, id
        .sort((a, b) => compareTimes(b.lastMessageAt, a.lastMessageAt) || byId(a.id, b.id)).slice(0, 30)
      return ok(200, mine.map(myTicket))
    }
    const help = p.match(/^\/helpdesk\/tickets\/([^/]+)(\/messages)?$/)
    if (help && help[2] && method === 'POST') {
      // TicketService.addToMine, in its order: the words and files (400), the screen key (400), whose it is (404),
      // resolved over 7 days ago (409 TICKET_CLOSED), the same send again (kept once: same words and files, the
      // newest and theirs, within 2 minutes, not resolved), 20 an hour (429), 3 reopens a day (429), then the files
      const text = String(body.message ?? '').trim()
      const ids = Array.isArray(body.fileIds) ? (body.fileIds as string[]) : []
      if ((ids.length === 0 && text.length < 2) || text.length > 5000) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { message: 'write 2 to 5000 characters' })
      if (ids.length > 5 || new Set(ids).size !== ids.length) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { fileIds: 'at most 5 files, each once' })
      if (badAbout(body.about)) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { about: 'a screen key: lowercase letters, digits and / : _ . - (at most 60)' })
      const t = this.tickets.find((x) => x.id === help[1] && x.owner === this.user.id)
      if (!t) return fail(404, 'NOT_FOUND', 'Ticket not found')
      const now = Date.now()
      if (t.status === 'RESOLVED' && t.resolvedAt && now - Date.parse(t.resolvedAt) > 7 * 86_400_000) {
        return fail(409, 'TICKET_CLOSED', 'This request was closed a while ago. Send it as a new request.')
      }
      const last = t.messages[t.messages.length - 1]
      const sameFiles = (f: ShownFile[] | undefined) => {
        const had = new Set((f ?? []).map((x) => x.id))
        return had.size === ids.length && ids.every((id) => had.has(id))
      }
      if (t.status !== 'RESOLVED' && last && !last.fromSupport && last.body === text && now - Date.parse(last.at) < 2 * 60_000 && sameFiles(last.files)) {
        return ok(200, { ticket: myTicket(t), messages: t.messages, movedTo: this.movedTo[t.id] ?? [] })
      }
      if (this.addedThisHour >= 20) return fail(429, 'TOO_MANY_MESSAGES', "You've written a lot in the last hour. We'll read those first.")
      const dayAgo = now - 86_400_000
      if (t.status === 'RESOLVED' && (t.reopens ?? []).filter((at) => Date.parse(at) >= dayAgo).length >= 3) {
        return fail(429, 'TOO_MANY_REOPENS', 'This request was opened again several times today. Send it as a new request.')
      }
      const taken = this.ticketFiles.take(body.fileIds, this.user.id)
      if (!Array.isArray(taken)) return fail(taken.status, taken.code, taken.message)
      this.addedThisHour++
      const at = new Date().toISOString()
      t.messages.push({ seq: t.messages.length + 1, fromSupport: false, supportName: null, body: text, attachments: 0, at, files: taken, about: body.about ? String(body.about).trim() : null })
      if (t.status === 'RESOLVED') {
        t.reopenedAt = at
        t.reopens = [...(t.reopens ?? []), at]
        t.resolvedAt = null
      }
      t.status = 'OPEN'
      t.lastMessageAt = at
      if (this.loseNextAddAnswer) {
        this.loseNextAddAnswer = false
        return route.abort('connectionreset')
      }
      return ok(200, { ticket: myTicket(t), messages: t.messages, movedTo: this.movedTo[t.id] ?? [] })
    }
    if (help) {
      if (this.oneDelayMs) await new Promise((r) => setTimeout(r, this.oneDelayMs))
      const t = this.tickets.find((x) => x.id === help[1] && x.owner === this.user.id)
      if (!t) return fail(404, 'NOT_FOUND', 'Ticket not found')
      return ok(200, { ticket: myTicket(t), messages: t.messages, movedTo: this.movedTo[t.id] ?? [] })
    }
    if (p === '/auth/logout-all') return this.failLogoutAll ? fail(503, 'SERVICE_BUSY', "We're having a short problem. Try again in a few seconds.") : ok(204)
    if (p === '/push/public-key') return ok(200, { publicKey: null })

    const city = this.city.handle(method, p, url)
    if (city) return ok(city.status, city.json, city.headers)
    // GET /salons/by-code/{code} (api.md §9): 1 to 12 digits and at least 1001, else 400 VALIDATION_FAILED, refused
    // before it counts as a salon read
    const byCode = method === 'GET' ? p.match(/^\/salons\/by-code\/([^/]*)$/) : null
    if (byCode) {
      this.byCodeAsked.push(byCode[1])
      const linkCode = /^(?=.*[a-z])[2-9a-km-np-z]{7}$/.test(byCode[1])   // LinkCode
      if (!linkCode && !/^[0-9]{1,12}$/.test(byCode[1])) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { code: 'digits only, at most 12' })
      if (!linkCode && Number(byCode[1]) < 1001) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { code: 'at least 1001' })
    }
    // BookingService.requireReadsLeft: a salon page, its services and its free times (and a salon by its number) count
    // together, per person
    if (byCode || /^\/salons\/[^/]+(\/services|\/availability|\/barbers)?$/.test(p)) {
      const now = Date.now()
      this.salonReads = this.salonReads.filter((t) => now - t < 60_000)
      if (this.salonReads.length >= this.readsPerMinute) {
        const wait = Math.max(1, Math.ceil((this.salonReads[0] + 60_000 - now) / 1000))
        return ok(
          429,
          { code: 'TOO_MANY_REQUESTS', message: 'Too many salon pages at once. Wait a few seconds and try again.', details: {} },
          { 'Retry-After': String(wait) },
        )
      }
      this.salonReads.push(now)
    }
    // BookingService.salonIdByCode, after requireReadsLeft above: the salon's id, or 404 SALON_NOT_FOUND. Shine (s1)
    // has code 1042 here, Royal Cuts (s2) 1187
    if (byCode) {
      const id = this.shopCodes[byCode[1]]
      return id ? ok(200, { id }) : fail(404, 'SALON_NOT_FOUND', 'No such salon.')
    }
    // OwnerNumbers.requirePageLeft: so many different salons a day; the same one again is free
    const opened = method === 'GET' && /^\/salons\/([^/]+)$/.exec(p)?.[1]
    if (opened && !this.salonsOpened.has(opened)) {
      if (this.salonsOpened.size >= this.salonsPerDay) return ok(429, { code: 'TOO_MANY_REQUESTS', message: "You've looked at a lot of salons today. Try again tomorrow.", details: {} }, { 'Retry-After': '3600' })
      this.salonsOpened.add(opened)
    }
    // Royal Cuts (s2), the second salon a customer may have been to: its page, unless it left the app (as BookingService)
    if (p === '/salons/s2' && method === 'GET') {
      if (this.s2Gone) return fail(404, 'SALON_NOT_FOUND', 'No such salon.')
      return ok(200, { ...SALON, phone: null, publicPhone: null, priceGroup: null, says: null, knownFor: [], goodToKnow: [], landmark: null, people: [], workPhotos: [], photoSmallUrl: null, insidePhotoSmallUrls: [], load: null, id: 's2', name: 'Royal Cuts', offers: [], offerMessages: null, maxDaysAhead: 7, closedDates: [], licensedUntil: null, notTakingBookings: false })
    }
    const part = this.saving.handle(method, url, body, (id) => (id === 's1' && this.visitedS1 ? !this.mutedS1 && !this.saving.isStopped(id) : null))
    if (part) return ok(part.status, part.json)
    if (p.startsWith('/salons/s1') && this.salonGone) return fail(404, 'SALON_NOT_FOUND', 'This salon is not on Apni Dukan right now.')
    if (p === '/salons/s1/offer-messages' && method === 'PUT') {
      this.mutedS1 = !body.on
      return ok(200, { on: body.on })
    }
    if (p === '/salons/s1') {
      // SalonDetails.myReward (backend 97b396d): the signed-in customer's earned reward here, this page only
      return ok(200, { ...SALON, ...this.profile(), photoUrl: this.salonPhoto ?? SALON.photoUrl, name: this.salonName, priceGroup: (this.salons.find((x) => x.id === 's1') as { priceGroup?: string | null } | undefined)?.priceGroup ?? null, maxDaysAhead: this.maxDaysAhead, pausedUntil: this.salonPausedUntil, ...(this.registration ? { registration: this.registration } : {}), closedDates: this.closedDates, offers: this.offersLeftOffPage ? [] : this.offers.map((o) => this.offerView(o)), offerMessages: this.visitedS1 ? !this.mutedS1 : null, licensedUntil: this.licensedUntil, category: this.salonCategory, level: this.salonLevel, brand: this.salonBrand, insidePhotoUrls: this.insidePhotos, notTakingBookings: this.notTakingBookings, myReward: auth ? this.rewardShown(this.loyaltyReward) : null, ...this.saving.flags('s1', this.visitedS1 || this.walkInS1) })
    }
    if (p === '/salons/s1/services') {
      // BookingService.salonServices: each service's price in its best offer (running or to come)
      return ok(200, (this.noServices ? [] : SERVICES).map((s) => {
        const best = this.offers.filter((o) => o.allServices || o.serviceIds.includes(s.id)).sort((a, b) => b.percentOff - a.percentOff)[0]
        const offerPricePaise = best ? offerPriceOf(s.pricePaise, best.percentOff) : null
        return this.beforePartA ? { ...s, offerPricePaise } : { ...s, offerPricePaise, offerPrice: best ? this.rowFor(s, best) : null }
      }))
    }
    // WorkPhotoController: "Something wrong with this photo" (WorkPhotoReports.report, in its order)
    const report = p.match(/^\/salons\/s1\/work-photos\/([^/]+)\/reports$/)
    if (report && method === 'POST') {
      const unknown = Object.keys(body ?? {}).find((k) => k !== 'reason')
      if (unknown) return fail(400, 'UNKNOWN_FIELD', `'${unknown}' is not a field of this request`, { field: unknown })
      // PhotoReport's order: the most urgent first
      const reasons = ['NUDITY_OR_FAKE', 'UNDER_18', 'ME', 'NOT_THEIRS', 'OTHER']
      if (!reasons.includes(body?.reason)) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { reason: 'must not be null' })
      if (this.photoReportsLeft <= 0) return ok(429, { code: 'TOO_MANY_REQUESTS', message: 'You told us about many photos today. Tell us more in a chat.', details: {} }, { 'Retry-After': '3600' })
      this.photoReportsLeft -= 1
      const id = report[1]
      const on = this.workPhotos.some((x) => x.id === id)
      const before = this.photoReports.get(id)
      if (before && reasons.indexOf(before) <= reasons.indexOf(body.reason)) return ok(200, { hidden: !on, already: true })
      if (!on) return fail(404, 'PHOTO_NOT_FOUND', "This photo isn't there any more.")
      const hides = body.reason === 'NUDITY_OR_FAKE' || (['UNDER_18', 'ME'].includes(body.reason) && !this.falseReportBefore)
      this.photoReports.set(id, body.reason)
      if (hides) this.workPhotos = this.workPhotos.filter((x) => x.id !== id)
      return ok(200, { hidden: hides, already: before !== undefined })
    }
    // BookingService.barbers: the working ones who do all the chosen services; choose: at least two work here, or one who does them
    // is a woman. With `date`: who is free that day
    if (p === '/salons/s1/barbers') {
      if (this.barberListsLeft <= 0) return ok(429, { code: 'TOO_MANY_REQUESTS', message: "You've looked at a lot of salons today. Book with 'Anyone', or try again tomorrow.", details: {} }, { 'Retry-After': '3600' })
      this.barberListsLeft -= 1
      const ids = url.searchParams.getAll('services').flatMap((s) => s.split(','))
      if (ids.length === 0 || ids.some((s) => !SERVICES.some((x) => x.id === s))) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { services: 'choose 1 to 10 services' })
      const able = this.able(ids)
      if (this.noBarberForAll || able.length === 0) return fail(409, 'NO_BARBER_FOR_SERVICES', 'No barber here does all of these services together. Try booking them separately.')
      return ok(200, {
        choose: this.barbers.filter((b) => !b.off).length > 1 || able.some((b) => b.woman),
        barbers: able.map((b) => this.person(b, url.searchParams.get('date'))),
      })
    }
    if (p === '/salons/s1/availability') {
      if (this.noBarberForAll) return fail(409, 'NO_BARBER_FOR_SERVICES', 'No barber here does all of these services together. Try booking them separately.')
      if (this.failSlotsOnce) {
        this.failSlotsOnce = false
        return fail(429, 'TOO_MANY_REQUESTS', 'Too many salon pages at once. Wait a few seconds and try again.')
      }
      const date = url.searchParams.get('date')!
      const ids = url.searchParams.getAll('services')
      // BookingService.availability with moving: the customer's own booking at this salon (else 404), still able to
      // move (else 409 WRONG_STATUS), and the times are for its own booked length
      const movingId = url.searchParams.get('moving')
      const moving = movingId === null ? null : this.booking(movingId)
      if (movingId !== null && !moving) return fail(404, 'NOT_FOUND', 'No such booking.')
      // Nobody answered "I can't find the salon": once, until the kept time ends, and only to a later time
      const onlyLater = moving && this.way.canMoveLater(moving) && Date.parse(moving.startsAt as string) - Date.now() < LATE_CANCEL_MS ? (moving.startsAt as string) : null
      if (moving && !onlyLater && (moving.status !== 'CONFIRMED' || Date.parse(moving.startsAt as string) <= Date.now())) {
        return fail(409, 'WRONG_STATUS', "This booking can't be changed any more.")
      }
      // With staffId: only his free times, and the days coloured for him
      const staffId = url.searchParams.get('staffId')
      // BookingService.availability: nothing to offer while it takes no new bookings (a move may)
      if (this.notTakingBookings && !moving) return fail(409, 'SALON_NOT_BOOKABLE', "This salon isn't taking online bookings right now. Try again later.")
      if (this.able(ids).length === 0) return fail(409, 'NO_BARBER_FOR_SERVICES', 'No one person here does all of these services together. Try booking them separately.')
      const him = staffId === null ? null : this.able(ids).find((b) => b.id === staffId)
      if (staffId !== null && !him) return fail(409, 'BARBER_NOT_AVAILABLE', "This barber can't be booked for these services now. Choose another barber, or any barber.")
      const hers = moving && staffId === null ? this.forHer(moving, url.searchParams.get('anyone') === 'true', ids) : null
      // BookingService.mayServe: nobody of those who may serve her does these services
      if (hers?.length === 0) return fail(409, 'BARBER_NOT_AVAILABLE', "This barber can't be booked for these services now. Choose another barber, or any barber.")
      const minutes = moving
        ? Math.round((Date.parse(moving.endsAt as string) - Date.parse(moving.startsAt as string)) / 60_000)
        : SERVICES.filter((s) => ids.includes(s.id)).reduce((t, s) => t + s.durationMinutes, 0)
      // BookingResponses.Slots: freeCancelMinutes (10) and each start's lateCancelFrom (1 hour before it)
      // Each start once, as the backend lists them (an extra time may also be a usual one, depending on the time of day)
      // BookingService.availability: the reward shown only for a new booking (a booking being moved keeps its own),
      // and only when there are times
      // BookingService.availability (backend 823f1d6, Sneha M5): a booking being moved shows the reward it holds
      // (Loyalty.heldToShow: its loyalty-priced lines' percent), and no rule (loyalty null); a new booking, the earned one
      const held = moving ? ((moving.services as Array<{ pricedAs?: string; loyaltyPercent?: number | null }>).find((l) => l.pricedAs === 'LOYALTY')?.loyaltyPercent ?? null) : null
      const reward = moving ? held : this.loyaltyReward
      const times = this.noTimesOn.has(date) ? [] : [...new Set([...TIMES, ...this.extraTimes.filter((x) => x.date === date).map((x) => x.time)])].sort()
      const rewardPrices = new Map<string, object>()
      const starts = times
        .map((t) => ({ startAt: istInstant(date, t), time: t }))
        .filter((s) => (!onlyLater || Date.parse(s.startAt) > Date.parse(onlyLater)) && !this.gone.has(s.startAt) && (!him || this.barberFree(him, date, s.time, s.startAt, movingId ?? undefined)) && (him || !hers || hers.some((x) => this.barberFree(x, date, s.time, s.startAt, movingId ?? undefined))))
        .map((s) => {
          // Slot.of: what the chosen services cost at this start, and without the offer when one applies
          const lines = this.priced(ids, date, s.time)
          const offer = lines.some((l) => l.listPricePaise !== null)
          // Loyalty.totalWith: the booking's total here with the reward, null when it lowers nothing (or none)
          const rewarded = reward === null ? null : withRewardLines(lines, reward)
          // The lines as they are paid: the reward's where it beats the offer
          const paid = rewarded && !rewarded.kept ? rewarded.lines : lines
          const rewardServiceIds = paid.filter((l) => l.pricedAs === 'LOYALTY').map((l) => l.serviceId)
          for (const l of paid) if (l.pricedAs === 'LOYALTY') rewardPrices.set(l.serviceId, { serviceId: l.serviceId, name: l.name, pricePaise: l.pricePaise, listPricePaise: l.listPricePaise! })
          const offerIds = [...new Set(paid.flatMap((l) => (l.offerPrice ? [l.offerPrice.offerId] : [])))]
          return {
            ...s,
            ...(this.beforePartA ? {} : { offerIds, rewardServiceIds, lowestTotalPaise: this.lowestTotal(paid) }),
            lateCancelFrom: new Date(Date.parse(s.startAt) - LATE_CANCEL_MS).toISOString(),
            pricePaise: lines.reduce((t, l) => t + l.pricePaise, 0),
            listPricePaise: offer ? lines.reduce((t, l) => t + (l.listPricePaise ?? l.pricePaise), 0) : null,
            rewardTotalPaise: rewarded && !rewarded.kept ? rewarded.lines.reduce((t, l) => t + l.pricePaise, 0) : null,
          }
        })
      // Every day from today to the end of the booking window (today plus maxDaysAhead), at most 14 days ahead
      // (SalonLoads.DAYS_COLOURED), as the backend sends them
      const today = todayIst()
      const days = Array.from({ length: Math.min(this.maxDaysAhead ?? 7, 14) + 1 }, (_, i) => {
        const d = addDays(today, i)
        // SalonLoads.days: a closed day has no bookable time (null); a day without times is full
        const level = d in this.dayLevels ? this.dayLevels[d] : this.closedDates.includes(d) ? null : this.noTimesOn.has(d) || him?.fullOn?.includes(d) ? 'FULL' : 'MANY'
        return { date: d, level }
      })
      return ok(200, {
        ...(this.beforePartA ? {} : { offerPrices: this.offerRows(ids, date), rewardPrices: [...rewardPrices.values()] }), date, durationMinutes: minutes, freeCancelMinutes: FREE_CANCEL_MINUTES, starts, days, reward: starts.length > 0 ? this.rewardShown(reward) : null, ...(this.loyaltyFieldMissing ? {} : { loyalty: moving ? null : this.loyaltyRule }),
        ...(this.beforeLoyaltySwitch ? {} : { loyaltyEnded: moving || reward !== null || this.loyaltyRule ? null : this.loyaltyEnded }) })
    }

    if (p === '/bookings' && method === 'POST') {
      // BookingRequests.Book; the backend refuses any other field
      const unknown = Object.keys(body ?? {}).find((k) => !['salonId', 'serviceIds', 'startAt', 'earlierAlert', 'expectedPricePaise', 'expectedPriceIsFrom', 'staffId', ...(this.personKnown ? ['person'] : [])].includes(k))
      if (unknown) return fail(400, 'UNKNOWN_FIELD', `'${unknown}' is not a field of this request`, { field: unknown })
      // BookingService.book: the same key again is the same booking (200, nothing made); for another salon, services, time or barber, 409
      const key = req.headers()['idempotency-key'] ?? null
      const same = JSON.stringify([body.salonId, [...body.serviceIds].sort(), body.startAt, body.staffId ?? null])
      const before = key ? this.bookedWith.get(key) : undefined
      if (before) {
        if (before.same !== same) return fail(409, 'IDEMPOTENCY_KEY_REUSED', 'This booking attempt was already used for something else. Start again.')
        return ok(200, this.booking(before.id))
      }
      if (this.bookError) {
        const e = this.bookError
        this.bookError = null
        return fail(e.status, e.code, e.message)
      }
      if (this.profileIncompleteOnce) {
        this.profileIncompleteOnce = false
        this.user = { ...this.user, name: null }
        return fail(403, 'PROFILE_INCOMPLETE', 'Add your name first.', { missing: ['name'] })
      }
      // BookingService.requireNotBlocked: 3 missed or late-cancelled within 60 days pause online booking for 30 days
      if (this.blockedUntil) {
        return fail(403, 'BOOKING_BLOCKED', 'Online booking is paused for you after 3 missed or late-cancelled bookings. You can still walk in.', { until: this.blockedUntil })
      }
      // BookingService.book: a salon whose subscription lapsed takes no new bookings (moves stay allowed)
      if (this.notTakingBookings) return fail(409, 'SALON_NOT_BOOKABLE', "This salon isn't taking online bookings right now. Try again later.")
      // BookingService.book: at most 2 bookings not started yet (CONFIRMED and not over; one in the chair doesn't count)
      const active = this.bookings.filter((b) => b.status === 'CONFIRMED' && Date.parse(b.endsAt as string) > Date.now()).length
      if (active >= 2) return fail(409, 'TOO_MANY_BOOKINGS', 'You already have 2 upcoming bookings. Cancel one to book another.')
      // BookingService.book (N3): the total the app showed, and whether it showed it as "from", checked against the price now
      // (offers and the reward as they stand), before a barber is taken; nothing booked when either differs. Left out:
      // booked at the price now
      const amount = body.expectedPricePaise ?? null
      const shownFrom = body.expectedPriceIsFrom ?? null
      if (amount !== null && (!Number.isInteger(amount) || amount < 0)) {
        return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { expectedPricePaise: 'must be greater than or equal to 0' })
      }
      if (amount !== null || shownFrom !== null) {
        const now = this.makeBooking('price', body.serviceIds, body.startAt, undefined, this.loyaltyReward)
        if ((amount !== null && amount !== now.totalPricePaise) || (shownFrom !== null && shownFrom !== now.priceIsFrom)) {
          this.priceChangedAnswers++
          return fail(409, 'PRICE_CHANGED', 'The price changed just now. Check the new price, then book again.', { pricePaise: now.totalPricePaise, priceIsFrom: now.priceIsFrom })
        }
      }
      if (this.takenOnce.has(body.startAt)) {
        this.takenOnce.delete(body.startAt)
        // With a barber only his time went; anyone's: nobody is free then
        const him = this.barbers.find((b) => b.id === body.staffId)
        if (him) him.busyAt = [...(him.busyAt ?? []), new Date(Date.parse(body.startAt) + IST).toISOString().slice(11, 16)]
        else this.gone.add(body.startAt)
        if (!him) return fail(409, 'SLOT_TAKEN', "That time isn't free any more. Pick one of the nearest free times.", { nearest: [] })
      }
      // BookingService.book with staffId: only he is tried, never silently another
      const other = this.otherPerson(body.staffId, body.person)
      if (other) return fail(409, 'PERSON_CHANGED', 'Somebody else has this place now. Choose again.', other)
      const asked = body.staffId == null ? null : this.able(body.serviceIds).find((b) => b.id === body.staffId)
      if (body.staffId != null && !asked) return fail(409, 'BARBER_NOT_AVAILABLE', "This barber can't be booked for these services now. Choose another barber, or any barber.")
      if (asked) {
        const ist = new Date(Date.parse(body.startAt) + IST).toISOString()
        if (!this.barberFree(asked, ist.slice(0, 10), ist.slice(11, 16), body.startAt)) {
          return fail(409, 'SLOT_TAKEN', "This barber isn't free at that time any more. Pick one of his nearest free times, or any barber.", this.hisSlotTaken(asked, body.serviceIds, body.startAt))
        }
      }
      // Loyalty.price: the earned reward priced in where it lowers a line (then held by this booking), else kept
      const booking = this.makeBooking(`b${this.bookings.length + 1}`, body.serviceIds, body.startAt, undefined, this.loyaltyReward)
      const held = heldReward(booking)
      booking.loyaltyKept = this.loyaltyReward !== null && held === null
      if (held !== null) this.loyaltyReward = null
      booking.earlierAlert = body.earlierAlert === true
      if (asked) {
        booking.barber = this.shown(asked)
        booking.requestedBarber = { ...this.shown(asked), photoUrl: null }
        if (this.womenKnown) booking.choseWoman = asked.woman === true
      }
      this.bookings.push(booking)
      if (key) this.bookedWith.set(key, { id: booking.id, same })
      this.inbox.unshift({ id: `n${this.inbox.length + 1}`, type: 'BOOKING_CONFIRMED', title: 'Booking confirmed', body: `${SALON.name}, booked.`, url: `/bookings/${booking.id}`, sentAt: new Date().toISOString(), read: false })
      return ok(201, booking)
    }
    // SalonWhatsAppController /me/birthday (api.md §1.7): GET the birthday or an empty 200; PUT {month, day} → the same
    // (SalonDayService.birthday: both or neither, a day the month has, 29 Feb allowed; neither: 400 on month); DELETE 204
    if (p === '/me/birthday') {
      // None: an empty 200, as Spring answers a controller's null (no body at all)
      if (method === 'GET') return this.birthday ? ok(200, this.birthday) : ok(200)
      if (method === 'DELETE') {
        this.birthday = null
        return ok(204)
      }
      if (method === 'PUT') {
        const month = body.month ?? null
        const day = body.day ?? null
        if (month === null && day === null) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { month: 'is needed, with day' })
        if (month === null || day === null) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { birthdayMonth: 'and birthdayDay go together (both or neither)' })
        const days = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
        if (!Number.isInteger(month) || !Number.isInteger(day) || month < 1 || month > 12 || day < 1 || day > days[month - 1]) {
          return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { birthdayDay: 'is not a day of that month' })
        }
        this.birthday = { month, day }
        return ok(200, this.birthday)
      }
    }
    if (p === '/me/salon-preferences') {
      // Either or both; neither: 400 (BookingService.setPreferences)
      if (method === 'PUT') {
        if (body.comeBackReminders == null && body.salonOffers == null) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { comeBackReminders: 'send comeBackReminders, salonOffers or both' })
        if (body.comeBackReminders != null) this.comeBackReminders = body.comeBackReminders
        if (body.salonOffers != null) this.salonOffers = body.salonOffers
      }
      return ok(200, { comeBackReminders: this.comeBackReminders, salonOffers: this.salonOffers })
    }
    if (p === '/me/bookings') {
      // Spring reads the cursor first (one it can't read is 400 BAD_REQUEST, as handleTypeMismatch; an empty one
      // counts as not sent), then half of one is VALIDATION_FAILED naming afterId, then a cursor with when=upcoming
      // is VALIDATION_FAILED naming afterStart
      const upcoming = (url.searchParams.get('when') ?? 'upcoming').toLowerCase() !== 'past'
      const afterStart = url.searchParams.get('afterStart') || null
      const afterId = url.searchParams.get('afterId') || null
      const unreadable = (value: string, name: string) => fail(400, 'BAD_REQUEST', `'${value}' is not a valid value for '${name}'`)
      if (afterStart !== null && (!INSTANT.test(afterStart) || Number.isNaN(Date.parse(afterStart)))) return unreadable(afterStart, 'afterStart')
      if (afterId !== null && !BOOKING_ID.test(afterId)) return unreadable(afterId, 'afterId')
      const invalid = (details: Record<string, unknown>) => fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', details)
      if ((afterStart === null) !== (afterId === null)) return invalid({ afterId: 'send afterStart and afterId together' })
      if (upcoming && afterId !== null) return invalid({ afterStart: 'pages are only for when=past' })
      if (afterId !== null && this.failPastPages > 0) {
        this.failPastPages -= 1
        return fail(500, 'INTERNAL_ERROR', 'Something went wrong on our side.')
      }
      const at = (b: Record<string, unknown>) => micros(b.startsAt as string)
      const byId = (x: Record<string, unknown>, y: Record<string, unknown>) => ((x.id as string) < (y.id as string) ? -1 : (x.id as string) > (y.id as string) ? 1 : 0)
      // Upcoming: CONFIRMED or IN_SERVICE and not over yet, soonest first, all of them (at most 50)
      const waiting = (b: Record<string, unknown>) =>
        ['CONFIRMED', 'IN_SERVICE'].includes(b.status as string) && Date.parse(b.endsAt as string) > Date.now()
      if (upcoming) return ok(200, this.bookings.filter(waiting).sort((x, y) => at(x) - at(y) || byId(x, y)).slice(0, 50))
      // Past: everything else, startsAt descending then id ascending, 30 a page after the cursor
      const after = afterStart === null ? null : micros(afterStart)
      return ok(
        200,
        // The walk-in visits this account was asked to rate are among its past ones (api.md, "In that account's own past
        // list"); never another number's
        [...this.bookings, ...this.walkInVisits.filter((w) => !this.walkInsOfOthers.has(w.id as string))]
          .filter((b) => !waiting(b))
          .sort((x, y) => at(y) - at(x) || byId(x, y))
          .filter((b) => after === null || at(b) < after || (at(b) === after && (b.id as string) > afterId!))
          .slice(0, PAST_PAGE),
      )
    }
    const one = p.match(/^\/bookings\/([^/]+)(\/cancel|\/reschedule|\/earlier-alert|\/rating|\/keep-barber|\/cant-find)?$/)
    if (one) {
      const walkIn = this.walkInVisits.find((w) => w.id === one[1])
      // A walk-in visit: only the account it was asked of may read and rate it; never cancel, move or keep a barber on it.
      // The same 404 as a booking that isn't there or isn't theirs (BookingService.mine)
      if (walkIn && (this.walkInsOfOthers.has(walkIn.id) || (one[2] && one[2] !== '/rating'))) return fail(404, 'NOT_FOUND', 'No such booking.')
      const b = walkIn ?? this.booking(one[1])
      if (!b) return fail(404, 'NOT_FOUND', 'No such booking.')
      if (one[2] === '/cant-find') {
        const sent = this.way.send(b)
        return ok(sent.status, sent.status === 200 ? { ...b, publicPhone: this.salonPhone, landmark: this.landmark } : sent.json)
      }
      if (one[2] === '/cancel') {
        // BookingService.cancel: late after lateCancelFrom (at it, not)
        const late = this.way.cancelled(b)
        // The reward this booking held is given back
        const held = heldReward(b)
        if (held !== null) this.loyaltyReward = held
        if (b.salonSaysYes) b.salonSaysYes = false
        Object.assign(b, { status: 'CANCELLED_BY_CUSTOMER', startCode: null, canChange: false, canMove: false, cancelReason: 'Cancelled by you' })
        return ok(200, { booking: b, countedAsLate: late })
      }
      if (one[2] === '/keep-barber') {
        // BookingService.keepBarber: 409 BARBER_CHANGED when it is with yet another one; nothing to keep: the same
        if (typeof body?.barberId !== 'string') return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { barberId: 'must not be null' })
        if (b.status !== 'CONFIRMED' || Date.parse(b.startsAt as string) <= Date.now()) return fail(409, 'WRONG_STATUS', "This booking can't be changed any more.")
        const other = this.otherPerson(body.barberId, body.person)
        if (other) return fail(409, 'PERSON_CHANGED', 'Somebody else has this place now. Choose again.', other)
        if ((b.barber as { id: string } | null)?.id !== body.barberId) return fail(409, 'BARBER_CHANGED', 'The salon changed the barber again. See who it is now.')
        if (b.barberChanged) {
          b.barberChanged = false
          if (this.womenKnown) b.salonSaysYes = false
          b.lateCancelFrom = new Date(Math.max(Date.parse(b.startsAt as string) - LATE_CANCEL_MS, Date.parse(b.createdAt as string) + FREE_CANCEL_MINUTES * 60_000)).toISOString()
        }
        return ok(200, b)
      }
      if (one[2] === '/earlier-alert' && method === 'PUT') {
        // BookingService.earlierAlert: on only while it can still be moved; off any time
        if (typeof body?.on !== 'boolean') return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { on: 'must not be null' })
        if (body.on && (b.status !== 'CONFIRMED' || new Date(b.startsAt as string).getTime() <= Date.now())) {
          return fail(409, 'WRONG_STATUS', "This booking can't be changed any more.")
        }
        if (body.on && new Date(b.startsAt as string).getTime() - Date.now() < 3600_000) {
          return fail(409, 'TOO_LATE_TO_MOVE', "Less than 1 hour to go: this booking can't be moved any more, so no earlier time can be offered.")
        }
        b.earlierAlert = body.on
        return ok(200, b)
      }
      if (one[2] === '/rating') {
        // BookingRequests.RateVisit (@Valid, checked first), then BookingService.rate in its order
        const unknown = Object.keys(body ?? {}).find((k) => !['stars', 'tags', 'comment', 'paidMore'].includes(k))
        if (unknown) return fail(400, 'UNKNOWN_FIELD', `'${unknown}' is not a field of this request`, { field: unknown })
        const invalid: Record<string, string> = {}
        if (!(body.stars >= 1 && body.stars <= 5)) invalid.stars = 'must be between 1 and 5'
        if ((body.tags ?? []).length > 5) invalid.tags = 'size must be between 0 and 5'
        if ((body.comment ?? '').length > 300) invalid.comment = 'size must be between 0 and 300'
        if (Object.keys(invalid).length) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', invalid)
        if (b.status !== 'COMPLETED') return fail(409, 'NOT_RATEABLE', "You can rate a visit once it's done.")
        if (!b.rateUntil || Date.parse(b.rateUntil as string) <= Date.now()) {
          return fail(409, 'RATING_CLOSED', "Visits can be rated for 14 days. This one can't be rated any more.")
        }
        if (this.worksAt === b.salonId) return fail(409, 'OWN_SALON', "You can't rate the salon you work in.")
        // A walk-in visit: 409 RATED_RECENTLY when this account rated another visit of the salon in the last 30 days (changing
        // the same rating is fine)
        if (walkIn && !b.rating && this.ratedSalonsRecently.has(b.salonId as string)) return fail(409, 'RATED_RECENTLY', 'You rated this salon in the last 30 days. You can rate it again later.')
        // TextCleaner: a comment needs at least 2 letters or digits
        if (body.comment && (body.comment.match(/[\p{L}\p{N}]/gu) ?? []).length < 2) {
          return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { comment: 'must have at least 2 letters or digits' })
        }
        const now = new Date().toISOString()
        const order = ['ON_TIME', 'CLEAN', 'FRIENDLY', 'SKILLED', 'GOOD_VALUE']
        const before = b.rating as { ratedAt: string } | null
        b.rating = {
          stars: body.stars,
          tags: order.filter((t) => (body.tags ?? []).includes(t)),
          comment: body.comment?.trim() ? body.comment.trim() : null,
          ratedAt: before?.ratedAt ?? now,
          updatedAt: now,
        }
        // PriceAnswerStore.save: only where it is asked; left out, an earlier answer goes
        if (this.priceQuestion(b)) {
          if (body.paidMore) this.priceAnswers.set(b.id as string, body.paidMore)
          else this.priceAnswers.delete(b.id as string)
        }
        return ok(200, { ...b, priceQuestion: this.priceQuestion(b) })
      }
      if (one[2] === '/reschedule') {
        // BookingRequests.Reschedule; the backend refuses any other field
        const unknown = Object.keys(body ?? {}).find((k) => !['startAt', 'staffId', 'expectedPricePaise', ...(this.womenKnown ? ['anyone', 'byName'] : []), ...(this.personKnown ? ['person'] : [])].includes(k))
        if (unknown) return fail(400, 'UNKNOWN_FIELD', `'${unknown}' is not a field of this request`, { field: unknown })
        const onlyLater = this.way.canMoveLater(b) && Date.parse(b.startsAt as string) - Date.now() < LATE_CANCEL_MS
        if (onlyLater && Date.parse(body.startAt) <= Date.parse(b.startsAt as string)) return fail(400, 'OUTSIDE_WINDOW', "Choose a later time than your booking's.")
        if (!onlyLater && Date.parse(b.startsAt as string) - Date.now() < LATE_CANCEL_MS) return fail(409, 'TOO_LATE_TO_MOVE', "Less than 1 hour to go: this booking can't be moved any more. You can still cancel it.")
        const bookedIds = (b.services as { serviceId: string }[]).map((s) => s.serviceId)
        const other = this.otherPerson(body.staffId, body.person)
        if (other) return fail(409, 'PERSON_CHANGED', 'Somebody else has this place now. Choose again.', other)
        // BookingService.reschedule at the booking's own time: "Keep it", "Anyone", or nothing changes (`unchanged`). A person sent without
        // `byName` whom the salon once gave it to is an old request sent again (appsOwn)
        const withId = (b.barber as { id: string } | null)?.id
        const wasGiven = body.staffId != null && this.given.has(`${b.id as string} ${body.staffId}`)
        if (this.personKnown && Date.parse(body.startAt) === Date.parse(b.startsAt as string)) {
          const open = b.barberChanged === true
          const asksFor = b.requestedBarber as { id: string } | null
          const sent = this.barbers.find((x) => x.id === body.staffId)
          const gone = this.askedForIsGone(b)
          const appsOwn = body.staffId != null && !(sent && this.isAsked(b, sent))
            && ((open && gone && (body.person === undefined || (body.byName !== true && body.staffId === asksFor?.id)))
              || (body.byName !== true && ((open && body.staffId === withId) || wasGiven)))
          if (body.staffId == null || body.staffId === withId || (appsOwn && !open)) {
            if (open && body.byName === true && body.staffId != null && !appsOwn) {
              Object.assign(b, { barberChanged: false, salonSaysYes: false })
              return ok(200, b)
            }
            if (open && body.anyone === true && body.staffId == null) {
              Object.assign(b, { barberChanged: false, salonSaysYes: false, requestedBarber: null, choseWoman: false })
              return ok(200, b)
            }
            return ok(200, { ...b, unchanged: true })
          }
        }
        // SalonCalendar.barbersFor, before anybody is looked for
        if (this.able(bookedIds).length === 0) return fail(409, 'NO_BARBER_FOR_SERVICES', 'No one person here does all of these services together. Try booking them separately.')
        const him = body.staffId == null ? null : this.able(bookedIds).find((x) => x.id === body.staffId)
        if (body.staffId != null && !him) return fail(409, 'BARBER_NOT_AVAILABLE', "This barber can't be booked for these services now. Choose another barber, or any barber.")
        const at = new Date(Date.parse(body.startAt) + IST).toISOString()
        if (him && !this.barberFree(him, at.slice(0, 10), at.slice(11, 16), body.startAt, b.id as string)) {
          return fail(409, 'SLOT_TAKEN', "This barber isn't free at that time any more. Pick one of his nearest free times, or any barber.", this.hisSlotTaken(him, bookedIds, body.startAt, b.id as string))
        }
        // BookingService.requireInWindow: the salon's notice (30 minutes here)
        if (new Date(body.startAt).getTime() < Date.now() + 30 * 60_000) {
          return fail(400, 'OUTSIDE_WINDOW', 'That time is too soon or too far ahead for this salon.')
        }
        if (this.moveTakenOnce.has(body.startAt)) {
          this.moveTakenOnce.delete(body.startAt)
          this.gone.add(body.startAt)
          return fail(409, 'SLOT_TAKEN', "That time isn't free any more. Pick one of the nearest free times.", { nearest: [] })
        }
        // Moving keeps the row (its createdAt and its earlier-slot switch), so lateCancelFrom is worked out from the
        // original booking time
        // Priced again at the new time: its own reward stays where it still lowers a line, else it is given back
        const held = heldReward(b)
        // The total shown for the new time, checked before anything moves
        const price = this.makeBooking('price', bookedIds, body.startAt, undefined, held).totalPricePaise
        if (body.expectedPricePaise !== undefined && body.expectedPricePaise !== price) {
          this.priceChangedAnswers++
          return fail(409, 'PRICE_CHANGED', 'The price changed just now. Check the new price, then move again.', { pricePaise: price })
        }
        const withNow = this.barbers.find((x) => x.id === (b.barber as { id: string } | null)?.id)
        // She chose a woman: without `anyone` only the one it is with, the one asked for, and women (piece 3b)
        const others = this.forHer(b, body.anyone === true, bookedIds)
        const free = (x: MockBarber) => this.barberFree(x, at.slice(0, 10), at.slice(11, 16), body.startAt, b.id as string)
        if (!him && others?.length === 0) return fail(409, 'BARBER_NOT_AVAILABLE', "This barber can't be booked for these services now. Choose another barber, or any barber.")
        if (!him && others && !others.some(free)) return fail(409, 'SLOT_TAKEN', "That time isn't free any more. Pick one of the nearest free times.", { nearest: [], anyBarberFree: this.able(bookedIds).some(free) })
        // The salon changed the person and she hasn't answered: a new time is no yes to the new one, unless she tapped that name herself
        const asked = b.requestedBarber as { id: string } | null
        const hers = b.barberChanged && asked ? this.able(bookedIds).find((x) => this.isAsked(b, x)) : undefined
        const unanswered = this.womenKnown && b.barberChanged === true && asked !== null && body.anyone !== true && (!him
          // The profile of the one asked for, somebody else's now: a choice of hers only with the number and `byName`
          || (this.personKnown && this.askedForIsGone(b) && (body.person === undefined || (body.byName !== true && asked.id === him.id)))
          || (body.byName !== true && him !== hers && (him === withNow || wasGiven)))
        if (unanswered) {
          const women = b.choseWoman ? this.able(bookedIds).filter((x) => x.woman) : []
          const got = [hers, ...women, him, ...(b.choseWoman ? [] : [withNow, ...this.able(bookedIds)])].find((x) => x && free(x))
          if (!got) return fail(409, 'SLOT_TAKEN', "That time isn't free any more. Pick one of the nearest free times.", { nearest: [] })
          const said = { choseWoman: b.choseWoman, salonSaysYes: b.salonSaysYes === true && got === withNow, requestedBarber: b.requestedBarber }
          Object.assign(b, { ...this.makeBooking(b.id as string, bookedIds, body.startAt, b.createdAt as string, held), earlierAlert: b.earlierAlert, barber: this.shown(got), ...said, barberChanged: got !== hers })
          if (onlyLater) this.way.moved(b)
          return ok(200, b)
        }
        const stays = withNow !== undefined && !(others && this.newOnHers(b)) && this.barberFree(withNow, at.slice(0, 10), at.slice(11, 16), body.startAt, b.id as string)
        Object.assign(b, { ...this.makeBooking(b.id as string, (b.services as { serviceId: string }[]).map((s) => s.serviceId), body.startAt, b.createdAt as string, held), earlierAlert: b.earlierAlert,
          // Asked for someone now: he is the one asked for. Left out: the one it is with when free (the request stays),
          // else another (the request is dropped: they chose the time over him)
          ...(him
            ? { barber: this.shown(him), requestedBarber: { ...this.shown(him), photoUrl: null } }
            : !stays && others ? { barber: this.shown(others.find(free)!), requestedBarber: null, choseWoman: b.choseWoman && others.find(free)!.woman === true }
            : stays ? { barber: b.barber, requestedBarber: b.requestedBarber, barberChanged: b.barberChanged } : {}) })
        if (held !== null && heldReward(b) === null) this.loyaltyReward = held
        // Somebody named, or "Anyone": what she chose is that now; and the salon's word about the one before is over
        if (him && this.womenKnown) Object.assign(b, { choseWoman: him.woman === true, salonSaysYes: false, barberChanged: false })
        else if (body.anyone === true) Object.assign(b, { choseWoman: false, salonSaysYes: false, ...(b.barberChanged ? { barberChanged: false, requestedBarber: null } : {}) })
        else if (!stays && others) b.salonSaysYes = false
        if (onlyLater) this.way.moved(b)
        return ok(200, b)
      }
      // A walk-in visit read by an account that works in that salon: `rateUntil` null, exactly when rating answers 409
      // OWN_SALON (api.md, "The walk-in visit as that account sees it")
      // The same when this account rated that salon (another visit) in the last 30 days and not this visit (BookingService.views)
      if (walkIn && (this.worksAt === walkIn.salonId || (!walkIn.rating && this.ratedSalonsRecently.has(walkIn.salonId as string)))) return ok(200, { ...b, rateUntil: null, publicPhone: this.salonPhone, landmark: this.landmark })
      // The one booking read on its own: with how to find and call the salon, and the price question (null in lists and changes)
      return ok(200, { ...b, publicPhone: this.salonPhone, landmark: this.landmark, priceQuestion: this.priceQuestion(b) })
    }

    const way = this.way.directions(method, p, body, (id) => (id === 's1' || id === 's2' ? { lat: SALON.latitude, lng: SALON.longitude } : null))
    if (way) return ok(way.status, way.json, way.headers)

    const card = this.cards.handle(method, p, body)
    if (card) return ok(card.status, card.json)

    if (p === '/me/notifications') {
      // Newest first, 30 a page; `next` is an opaque cursor (here "c" and the index), anything else 400 BAD_CURSOR
      const cursor = url.searchParams.get('cursor')
      if (cursor !== null && !/^c\d+$/.test(cursor)) return fail(400, 'BAD_CURSOR', 'This list has changed. Open it again.')
      const from = cursor === null ? 0 : Number(cursor.slice(1))
      const next = from + INBOX_PAGE < this.inbox.length ? `c${from + INBOX_PAGE}` : null
      return ok(200, { items: this.inbox.slice(from, from + INBOX_PAGE), unread: Math.min(100, this.inbox.filter((i) => !i.read).length), next }, {}, cursor === null ? this.inboxTag('list') : undefined)
    }
    if (p === '/me/notifications/unread-count') return ok(200, { unread: Math.min(100, this.inbox.filter((i) => !i.read).length) }, {}, this.inboxTag('count'))
    // ---------- saved places (PlacesController, PlaceService), in the backend's order of checks ----------
    if (p === '/me/places/geocode' || p === '/me/places/reverse-geocode') {
      // @Valid first, then the search (GEOCODING_OFF and the limits)
      if (p === '/me/places/reverse-geocode') {
        if (!(body.latitude >= 6 && body.latitude <= 37.6)) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { latitude: 'must be less than or equal to 37.6' })
        if (!(body.longitude >= 68 && body.longitude <= 97.5)) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { longitude: 'must be less than or equal to 97.5' })
      } else {
        const bad = sizeErrors(body)
        if (Object.keys(bad).length) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', bad)
      }
      if (this.geocodeError) {
        const { status, code, retryAfter } = this.geocodeError
        return ok(status, { code, message: 'Address search failed', details: {} }, retryAfter ? { 'Retry-After': String(retryAfter) } : {})
      }
      return ok(200, p === '/me/places/geocode' ? this.geocodeAnswer : this.reverseAnswer)
    }
    const view = (x: Record<string, any>) => {
      const { createdAt: _created, ...rest } = x
      void _created
      return rest
    }
    if (p === '/me/places' && method === 'GET') {
      const order = { HOME: 0, WORK: 1, OTHER: 2 } as Record<string, number>
      return ok(200, [...this.places].sort((a, b) => order[a.kind] - order[b.kind] || compareTimes(a.createdAt, b.createdAt) || byId(a.id, b.id)).map(view))
    }
    if ((p === '/me/places' && method === 'POST') || (/^\/me\/places\/[^/]+$/.test(p) && (method === 'PUT' || method === 'DELETE'))) {
      const id = p === '/me/places' ? null : decodeURIComponent(p.slice('/me/places/'.length))
      // A path id that isn't a UUID: the type-mismatch handler
      if (id !== null && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return fail(400, 'BAD_REQUEST', 'The request is not valid')
      if (method === 'DELETE') {
        this.places = this.places.filter((x) => x.id !== id)
        return ok(204)
      }
      // 1. @Valid (each field's own key); 2. an Other's name; 3. TextCleaner; then 404, the limit, Home/Work
      const bad = sizeErrors(body)
      if (!['HOME', 'WORK', 'OTHER'].includes(body.kind)) bad.kind = 'must not be null'
      if (!/^[1-9][0-9]{5}$/.test(body.pincode ?? '')) bad.pincode = 'must be a 6-digit pincode'
      if (!(body.latitude >= 6 && body.latitude <= 37.6)) bad.latitude = 'must be less than or equal to 37.6'
      if (!(body.longitude >= 68 && body.longitude <= 97.5)) bad.longitude = 'must be less than or equal to 97.5'
      if (Object.keys(bad).length) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', bad)
      if (body.kind === 'OTHER' && !(body.name ?? '').trim()) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { name: 'give this place a name' })
      const cleaned: Record<string, string> = {}
      for (const [field, min, max] of [['name', 2, 30], ['addressLine', 2, 200], ['area', 2, 100], ['city', 2, 60]] as const) {
        if (field === 'name' && body.kind !== 'OTHER') continue
        const v = String(body[field]).normalize('NFKC').replace(/\s+/g, ' ').trim()
        if ((v.match(/[\p{L}\p{N}]/gu) ?? []).length < 2) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { [field]: 'must have at least 2 letters or digits' })
        if (v.length < min || v.length > max) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { [field]: `must be ${min} to ${max} characters` })
        cleaned[field] = v
      }
      const old = id ? this.places.find((x) => x.id === id) : undefined
      if (id && !old) return fail(404, 'PLACE_NOT_FOUND', "That place isn't saved any more.")
      if (!id && this.places.length >= 10) return fail(409, 'TOO_MANY_PLACES', "You can save up to 10 places. Delete one you don't use, then add this one.", { max: 10 })
      const holder = body.kind !== 'OTHER' && this.places.find((x) => x.kind === body.kind && x.id !== id)
      if (holder) {
        const what = body.kind === 'HOME' ? 'Home' : 'Work'
        return fail(409, 'PLACE_KIND_TAKEN', `You already have a ${what} address. Change that one, or save this as another place.`, { placeId: holder.id })
      }
      const now = new Date().toISOString()
      const saved = {
        id: id ?? crypto.randomUUID(),
        kind: body.kind,
        name: body.kind === 'OTHER' ? cleaned.name : null,
        addressLine: cleaned.addressLine, area: cleaned.area, city: cleaned.city, pincode: body.pincode,
        latitude: Math.round(body.latitude * 1e6) / 1e6, longitude: Math.round(body.longitude * 1e6) / 1e6,
        updatedAt: now, createdAt: old?.createdAt ?? now,
      }
      if (old) Object.assign(old, saved)
      else this.places.push(saved)
      // Saved, but the answer never reaches the phone
      if (!id && this.loseNextAdd) {
        this.loseNextAdd = false
        return route.abort('connectionreset')
      }
      return ok(id ? 200 : 201, view(saved))
    }
    if (p === '/me/notifications/read') {
      // InboxService.markRead: these ids (at most 100); none: all, or (upTo) all sent up to then; both: 400
      const ids: string[] = body?.ids ?? []
      const upTo: string | undefined = body?.upTo
      if (ids.length && upTo) return fail(400, 'VALIDATION_FAILED', 'Send ids or upTo, not both')
      if (ids.length > 100) return fail(400, 'TOO_MANY', 'Mark at most 100 messages at once')
      this.inbox.forEach((i) => {
        if (ids.length ? ids.includes(i.id) : !upTo || Date.parse(i.sentAt) <= Date.parse(upTo)) i.read = true
      })
      return ok(204)
    }

    return fail(404, 'NOT_FOUND', `No mock for ${method} ${p}`)
  }

  private rowFor(s: (typeof SERVICES)[number], o: MockOffer) {
    return offerPriceRow(s, o, this.lowest[s.id] ?? { paise: s.pricePaise })
  }

  /** The offer lines behind a day's starts (every offer live on that date). */
  private offerRows(serviceIds: string[], date: string) {
    return this.offers
      .filter((o) => date >= o.startsOn && date <= o.endsOn)
      .flatMap((o) => SERVICES.filter((s) => serviceIds.includes(s.id) && (o.allServices || o.serviceIds.includes(s.id))).map((s) => this.rowFor(s, o)))
  }

  /** The 30-day lowest of each really cheaper line plus what is paid for the others; null when none is cheaper. */
  private lowestTotal(lines: PricedLine[]): number | null {
    if (!lines.some((l) => l.offerPrice?.lower)) return null
    return lines.reduce((t, l) => t + (l.offerPrice?.lower ? l.offerPrice.lowestPricePaise! : l.pricePaise), 0)
  }

  /** The salon page's offer: what may be said about it, and its services cheaper than today's price. */
  private offerView(o: MockOffer) {
    if (this.beforePartA) return o
    const rows = SERVICES.filter((s) => o.allServices || o.serviceIds.includes(s.id)).map((s) => ({ s, row: this.rowFor(s, o) }))
    const lower = rows.some(({ row }) => row.lower)
    const all = rows.every(({ row }) => row.lower && (row.lowestPricePaise! - row.offerPricePaise) * 100 >= o.percentOff * row.lowestPricePaise!)
    return { ...o, percentShown: lower && all ? o.percentOff : null, lower, prices: rows.filter(({ s, row }) => row.offerPricePaise < s.pricePaise).map(({ row }) => row) }
  }

  /** SalonOffer.price: the services at this India date and time, each covered one at its best offer's price. */
  priced(serviceIds: string[], date: string, time: string): PricedLine[] {
    const live = this.offers.filter((o) => date >= o.startsOn && date <= o.endsOn && (!o.from || (time >= o.from && time < o.until!)))
    return SERVICES.filter((s) => serviceIds.includes(s.id)).map((s) => {
      const best = live.filter((o) => o.allServices || o.serviceIds.includes(s.id)).sort((a, b) => b.percentOff - a.percentOff)[0]
      return { serviceId: s.id, name: s.name, durationMinutes: s.durationMinutes, pricePaise: best ? offerPriceOf(s.pricePaise, best.percentOff) : s.pricePaise, priceIsFrom: s.priceIsFrom, listPricePaise: best ? s.pricePaise : null, pricedAs: best ? 'OFFER' as const : 'LIST' as const, loyaltyPercent: null, offerPrice: best && !this.beforePartA ? this.rowFor(s, best) : null }
    })
  }

  /** @param reward a loyalty reward's percent to price in (Loyalty.price), when the customer has one for it */
  makeBooking(id: string, serviceIds: string[], startAt: string, createdAt: string = new Date().toISOString(), reward: number | null = null) {
    const ist = new Date(Date.parse(startAt) + IST).toISOString()
    const offerPriced = this.priced(serviceIds, ist.slice(0, 10), ist.slice(11, 16))
    const rewarded = reward === null ? null : withRewardLines(offerPriced, reward)
    const lines = rewarded ? rewarded.lines : offerPriced
    const heldBy = lines.some((l) => l.pricedAs === 'LOYALTY')
    const start = new Date(startAt).getTime()
    const minutes = lines.reduce((t, l) => t + l.durationMinutes, 0)
    const movable = start - Date.now() >= 3600_000
    return {
      id,
      bookingNo: 'K7M2QX',
      salonId: 's1',
      salonName: SALON.name,
      salonAddress: `${SALON.addressLine}, ${SALON.area}, ${SALON.city} ${SALON.pincode}`,
      mapLink: SALON.mapLink,
      services: lines,
      totalPricePaise: lines.reduce((t, l) => t + l.pricePaise, 0),
      totalListPricePaise: lines.some((l) => l.listPricePaise !== null) ? lines.reduce((t, l) => t + (l.listPricePaise ?? l.pricePaise), 0) : null,
      ...(this.beforePartA ? {} : { totalLowestPricePaise: this.lowestTotal(lines) }),
      priceIsFrom: lines.some((l) => l.priceIsFrom),
      startsAt: new Date(start).toISOString(),
      endsAt: new Date(start + minutes * 60_000).toISOString(),
      heldUntil: new Date(start + 10 * 60_000).toISOString(),
      // BookingView.rewardEnds (backend 97b396d): when the reward this booking holds stops being valid (tests set it)
      // Loyalty.heldEnds: with a last day, the India midnight after it, and that day beside it
      rewardEnds: (heldBy && this.loyaltyLastDay ? istInstant(addDays(this.loyaltyLastDay, 1), '00:00') : null) as string | null,
      ...((this.beforeLoyaltySwitch ? {} : { rewardLastDay: heldBy ? this.loyaltyLastDay : null }) as { rewardLastDay?: string | null }),
      status: 'CONFIRMED',
      startCode: '4821',
      cancelReason: null,
      cancelReasonCode: null,
      canChange: start > Date.now(),
      canMove: movable,
      createdAt,
      // BookingService.lateCancelFrom: the later of 1 hour before the start and 10 minutes after booking
      lateCancelFrom: new Date(Math.max(start - LATE_CANCEL_MS, Date.parse(createdAt) + FREE_CANCEL_MINUTES * 60_000)).toISOString(),
      earlierAlert: false as boolean,
      rating: null as Record<string, unknown> | null,
      rateUntil: null as string | null,
      /** The answer of a new booking only: an earned reward that lowered nothing stays for a later booking. */
      loyaltyKept: false,
      // BookingView's barber (round 2026-12): the one it is with (the backend picks the least busy), nobody asked for
      barber: (this.barbers[0] ? { id: this.barbers[0].id, name: this.barbers[0].name, photoUrl: this.barbers[0].photoUrl } : null) as { id: string; name: string; photoUrl: string | null } | null,
      requestedBarber: null as { id: string; name: string; photoUrl: string | null } | null,
      barberChanged: false,
      ...(this.womenKnown ? { choseWoman: false, salonSaysYes: false } : {}) as { choseWoman?: boolean; salonSaysYes?: boolean },
      salonPhotoUrl: this.salonPhoto,
      publicPhone: null as string | null,
      landmark: null as string | null,
      priceQuestion: null as { pricePaise: number; answer: string | null } | null,
    }
  }

  private cors() {
    return {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type, Idempotency-Key, If-None-Match, X-Clozest-Client',
      'Access-Control-Expose-Headers': 'Retry-After, ETag',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    }
  }
}
