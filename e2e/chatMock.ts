import type { ShownFile } from './ticketFiles'

/**
 * The support chat as the backend answers it (SupportChat, docs/round-2026-12/api.md section 1): one conversation per
 * person, a view over their requests. Pages of 30, `after` pages of at most 100 with a few already given coming again,
 * events (the lines between messages), the unread count to 100, the read mark that never moves back, and a message
 * sent with its clientMessageId (the same one again: 200 REPEATED). "Tell me when one opens" (about "salons/tell-me") is a request of
 * its own (feat/loyalty-switch-2026-12, c6f27188): never the one the next message goes to, so `request` is null for who only asked that.
 */
export interface ChatReply {
  status: number
  json?: unknown
  headers?: Record<string, string>
}

interface Visit {
  bookingId: string
  /** Null for a walk-in visit the account was asked to rate (api.md: such a visit has no number) */
  bookingNo: string | null
  salonId: string
  salonName: string
  startsAt: string
  status: string
  barberName: string | null
  bookedAt: string
  startedAt: string | null
  finishedAt: string | null
}

export interface ChatLine {
  seq: number
  fromSupport: boolean
  supportName: string | null
  body: string
  at: string
  files: ShownFile[]
  requestNumber: string
  topic: string | null
  visit: Visit | null
  seen: boolean
}

interface Req {
  id: string
  number: string
  status: 'OPEN' | 'WAITING' | 'RESOLVED'
  createdAt: string
  resolvedAt: string | null
  tellMe: boolean
}

interface Ev {
  id: number
  type: 'SOLVED' | 'REOPENED' | 'NEW_REQUEST'
  number: string
  at: string
  beforeSeq: number | null
}

const DAY = 86_400_000
const TELL_ME = 'salons/tell-me'
/** SupportChat.TELL_ME_OPEN: a fourth open one is added to her newest */
const TELL_ME_OPEN = 3
const PAGE = 30
const AFTER = 100
const ABOUT = /^[a-z0-9][a-z0-9/:_.-]{0,59}$/

export class ChatMock {
  lines: ChatLine[] = []
  private requests: Req[] = []
  private events: Ev[] = []
  readSeq = 0
  /** Messages the person sent in the last hour; past `perHour` the answer is 429 TOO_MANY_MESSAGES. */
  sentThisHour = 0
  perHour = 60
  /** The next send fails like this, once (a server problem, or the limit with its Retry-After). */
  failNext: { status: number; code: string; message: string; retryAfter?: number } | null = null
  /** The next send is saved, and then its answer is lost on the way. */
  loseNextAnswer = false
  /** Reads (GET /helpdesk/chat) wait this long before answering. */
  readDelayMs = 0
  /** The next N reads answer 503 SERVICE_BUSY. */
  failReads = 0
  /** How many times the chat was read, and the state, and read marks, for "no request storm" checks. */
  reads = { chat: 0, state: 0, mark: 0 }
  /** The sends the server got (clientMessageId, body), also those answered REPEATED. */
  received: Array<{ clientMessageId: string; message: string | null; fileIds: string[]; topic: string | null; bookingId: string | null; about: string | null; readyWords: boolean }> = []
  private sent = new Map<string, ChatLine>()
  private n = 0
  private ev = 0

  constructor(
    private readonly userId: () => string,
    private readonly visitOf: (bookingId: string) => Visit | null,
  ) {}

  private get request(): Req | null {
    return this.requests.filter((r) => !r.tellMe).at(-1) ?? null
  }

  private requestView(r = this.request) {
    if (!r) return null
    return {
      id: r.id,
      number: r.number,
      status: r.status,
      dueBy: r.status === 'RESOLVED' || (r.tellMe && r.status === 'WAITING') ? null : new Date(Date.parse(r.createdAt) + 15 * DAY).toISOString(),
      resolvedAt: r.status === 'RESOLVED' ? r.resolvedAt : null,
      writingReopens: r.status === 'RESOLVED' && r.resolvedAt !== null && Date.now() - Date.parse(r.resolvedAt) < 7 * DAY,
    }
  }

  private open(number?: string, tellMe = false): Req {
    const n = 1001 + this.requests.length
    const r: Req = { id: `r${n}`, number: number ?? `CLZ-${n}`, status: 'OPEN', createdAt: new Date().toISOString(), resolvedAt: null, tellMe }
    this.requests.push(r)
    return r
  }

  private push(line: Omit<ChatLine, 'seq' | 'seen' | 'at' | 'requestNumber'> & { at?: string }, req: Req): ChatLine {
    const l: ChatLine = { ...line, seq: ++this.n, at: line.at ?? new Date().toISOString(), seen: false, requestNumber: req.number }
    this.lines.push(l)
    return l
  }

  /** A message of theirs written earlier (a test fills a long conversation); a new request when none is open. */
  mine(body: string, opts: { at?: string; files?: ShownFile[]; topic?: string | null; visit?: Visit | null } = {}): ChatLine {
    const cur = this.request
    const req = cur && cur.status !== 'RESOLVED' ? cur : this.open()
    const l = this.push({ fromSupport: false, supportName: null, body, files: opts.files ?? [], topic: opts.topic ?? null, visit: opts.visit ?? null, at: opts.at }, req)
    if (cur && req !== cur) this.events.push({ id: ++this.ev, type: 'NEW_REQUEST', number: req.number, at: l.at, beforeSeq: l.seq })
    return l
  }

  /** The visit of one of their bookings, as the server shows it on a message. */
  visitFor(bookingId: string): Visit | null {
    return this.visitOf(bookingId)
  }

  /** Support writes (the admin website): the request waits on them. */
  supportWrites(body: string, opts: { name?: string; files?: ShownFile[]; at?: string; resolves?: boolean } = {}): ChatLine {
    const req = this.request ?? this.open()
    const l = this.push({ fromSupport: true, supportName: opts.name ?? 'Neha', body, files: opts.files ?? [], topic: null, visit: null, at: opts.at }, req)
    req.status = opts.resolves ? 'RESOLVED' : 'WAITING'
    if (opts.resolves) {
      req.resolvedAt = l.at
      this.events.push({ id: ++this.ev, type: 'SOLVED', number: req.number, at: l.at, beforeSeq: null })
    }
    return l
  }

  /** Support marks the request solved without a last word. */
  supportSolves(at = new Date().toISOString()) {
    const req = this.request
    if (!req) return
    req.status = 'RESOLVED'
    req.resolvedAt = at
    this.events.push({ id: ++this.ev, type: 'SOLVED', number: req.number, at, beforeSeq: null })
  }

  /** Her "Tell me when one opens" requests, as our team sees them. */
  tellMe(): Array<{ number: string; status: string }> {
    return this.requests.filter((r) => r.tellMe).map(({ number, status }) => ({ number, status }))
  }

  /** The first of them ends: we told her (`words`, "Send & resolve"), or it is 12 months old (no word). The place in it is erased. */
  endTellMe(words: string | null) {
    const req = this.requests.find((r) => r.tellMe && r.status !== 'RESOLVED')!
    const l = words ? this.push({ fromSupport: true, supportName: 'Neha', body: words, files: [], topic: null, visit: null }, req) : null
    req.status = 'RESOLVED'
    req.resolvedAt = l?.at ?? new Date().toISOString()
    for (const m of this.lines) if (m.requestNumber === req.number && !m.fromSupport) m.body = m.body.split('\n')[0]
    this.events.push({ id: ++this.ev, type: 'SOLVED', number: req.number, at: req.resolvedAt, beforeSeq: null })
  }

  /** Support opened the request: everything the person wrote so far is Seen. */
  supportOpens() {
    for (const l of this.lines) if (!l.fromSupport) l.seen = true
  }

  /** Their messages that are Seen. */
  seenSeqs(): number[] {
    return this.lines.filter((l) => !l.fromSupport && l.seen).map((l) => l.seq)
  }

  private unread(): number {
    return Math.min(100, this.lines.filter((l) => l.fromSupport && l.seq > this.readSeq).length)
  }

  state() {
    const last = [...this.lines].reverse().find((l) => l.fromSupport)
    return {
      unread: this.unread(),
      readSeq: this.readSeq,
      lastReply: last
        ? { seq: last.seq, supportName: last.supportName, preview: last.body.slice(0, 120), at: last.at, hasFiles: last.files.length > 0 }
        : null,
      request: this.requestView(),
    }
  }

  /** The lines that stand between messages, for the messages on a page (and below the newest one). */
  private eventsFor(seqs: number[], below: boolean): Ev[] {
    return this.events.filter((e) => (e.beforeSeq === null ? below : seqs.includes(e.beforeSeq)))
  }

  /** GET /helpdesk/chat */
  read(url: URL): ChatReply {
    const before = url.searchParams.get('before')
    const after = url.searchParams.get('after')
    if (before !== null && after !== null) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { before: 'not with after' })
    if ((before !== null && !/^\d+$/.test(before)) || (after !== null && !/^\d+$/.test(after))) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid')
    if (this.failReads > 0) {
      this.failReads -= 1
      return fail(503, 'SERVICE_BUSY', "We're having a short problem. Try again in a few seconds.", {}, { 'Retry-After': '5' })
    }
    this.reads.chat++
    let page: ChatLine[]
    let hasMore: boolean
    let below = true
    if (after !== null) {
      const a = Number(after)
      const newer = this.lines.filter((l) => l.seq > a)
      // A few already given come again (their Seen, their file links), so the app keeps each seq once
      const again = this.lines.filter((l) => l.seq <= a).slice(-2)
      page = [...again, ...newer.slice(0, AFTER)]
      hasMore = newer.length > AFTER
      below = !hasMore
    } else if (before !== null) {
      const older = this.lines.filter((l) => l.seq < Number(before))
      page = older.slice(-PAGE)
      hasMore = older.length > PAGE
      below = false
    } else {
      page = this.lines.slice(-PAGE)
      hasMore = this.lines.length > PAGE
    }
    const seqs = page.map((l) => l.seq)
    return { status: 200, json: { messages: page.map(shown), hasMore, request: this.requestView(), events: this.eventsFor(seqs, below) } }
  }

  /** PUT /helpdesk/chat/read: never back, never past their newest message. */
  mark(body: { seq?: unknown }): ChatReply {
    if (!Number.isInteger(body?.seq) || (body.seq as number) < 0) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid')
    this.reads.mark++
    this.readSeq = Math.max(this.readSeq, Math.min(body.seq as number, this.n))
    return { status: 200, json: this.state() }
  }

  /** POST /helpdesk/chat/messages, in the backend's order. */
  send(body: Record<string, unknown>, take: (ids: unknown, owner: string) => ShownFile[] | { status: number; code: string; message: string }): ChatReply {
    const id = typeof body.clientMessageId === 'string' ? body.clientMessageId : ''
    const fileIds = Array.isArray(body.fileIds) ? (body.fileIds as string[]) : []
    this.received.push({
      clientMessageId: id,
      message: typeof body.message === 'string' ? body.message : null,
      fileIds,
      topic: typeof body.topic === 'string' ? body.topic : null,
      bookingId: typeof body.bookingId === 'string' ? body.bookingId : null,
      about: typeof body.about === 'string' ? body.about : null,
      readyWords: body.readyWords === true,
    })
    if (this.failNext) {
      const f = this.failNext
      this.failNext = null
      return fail(f.status, f.code, f.message, {}, f.retryAfter ? { 'Retry-After': String(f.retryAfter) } : {})
    }
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', { clientMessageId: 'a UUID' })
    const again = this.sent.get(id)
    if (again) return { status: 200, json: { outcome: 'REPEATED', request: this.requestView(this.requests.find((r) => r.number === again.requestNumber)), message: shown(again) } }
    const text = typeof body.message === 'string' ? body.message.trim() : ''
    const invalid = (details: Record<string, string>) => fail(400, 'VALIDATION_FAILED', 'Some fields are not valid', details)
    if (body.app !== 'CUSTOMER' && body.app !== 'PARTNER') return invalid({ app: 'CUSTOMER or PARTNER' })
    if (text.length > 5000) return invalid({ message: 'at most 5000 characters' })
    if (text.length === 0 && fileIds.length === 0) return invalid({ message: 'write something or add a file' })
    if (fileIds.length > 5 || new Set(fileIds).size !== fileIds.length) return invalid({ fileIds: 'at most 5 files, each once' })
    const topics = body.app === 'CUSTOMER' ? ['BOOKING', 'SALON_PROBLEM', 'OTHER'] : ['BOOKING', 'MY_SALON', 'OTHER']
    if (body.topic != null && !topics.includes(String(body.topic))) return invalid({ topic: 'not a choice of this app' })
    if (body.bookingId != null && (body.app !== 'CUSTOMER' || (body.topic !== 'BOOKING' && body.topic !== 'SALON_PROBLEM'))) return invalid({ bookingId: 'only with My booking or Problem with a salon' })
    if (body.about != null && String(body.about).trim() !== '' && !ABOUT.test(String(body.about).trim())) return invalid({ about: 'a screen key' })
    if (body.readyWords != null && typeof body.readyWords !== 'boolean') return fail(400, 'MALFORMED_JSON', 'The request is not valid')
    let visit: Visit | null = null
    if (typeof body.bookingId === 'string') {
      visit = this.visitOf(body.bookingId)
      if (!visit) return fail(404, 'BOOKING_NOT_FOUND', 'No such booking.')
    }
    if (this.sentThisHour >= this.perHour) return fail(429, 'TOO_MANY_MESSAGES', "You've written a lot in the last hour. We'll read those first.", {}, { 'Retry-After': '600' })
    const taken = take(fileIds, this.userId())
    if (!Array.isArray(taken)) return fail(taken.status, taken.code, taken.message)
    const tellMe = body.app === 'CUSTOMER' && body.about === TELL_ME
    const asked = this.requests.filter((r) => r.tellMe && r.status !== 'RESOLVED')
    // Which request: "Tell me" has its own; else the newest open one; else the newest resolved within 7 days, opened again; else a new one
    const cur = tellMe ? (asked.length < TELL_ME_OPEN ? null : asked.at(-1)!) : this.request
    let outcome: 'STARTED' | 'ADDED' | 'REOPENED'
    let req: Req
    if (cur && cur.status !== 'RESOLVED') {
      outcome = 'ADDED'
      req = cur
    } else if (cur && cur.resolvedAt && Date.now() - Date.parse(cur.resolvedAt) < 7 * DAY) {
      outcome = 'REOPENED'
      req = cur
      cur.status = 'OPEN'
      cur.resolvedAt = null
    } else {
      outcome = 'STARTED'
      req = this.open(undefined, tellMe)
      // The app's own words, nothing added: nothing to answer
      if (tellMe && body.readyWords === true && taken.length === 0) req.status = 'WAITING'
    }
    this.sentThisHour++
    const l = this.push({ fromSupport: false, supportName: null, body: text, files: taken, topic: typeof body.topic === 'string' ? body.topic : null, visit }, req)
    if (outcome === 'REOPENED') this.events.push({ id: ++this.ev, type: 'REOPENED', number: req.number, at: l.at, beforeSeq: l.seq })
    else if (outcome === 'STARTED' && this.requests.length > 1) this.events.push({ id: ++this.ev, type: 'NEW_REQUEST', number: req.number, at: l.at, beforeSeq: l.seq })
    this.sent.set(id, l)
    this.readSeq = Math.max(this.readSeq, l.seq)   // writing counts as having read what came before it
    if (this.loseNextAnswer) {
      this.loseNextAnswer = false
      return { status: -1 }
    }
    return { status: 201, json: { outcome, request: this.requestView(req), message: shown(l) } }
  }
}

function shown(l: ChatLine) {
  return {
    seq: l.seq,
    fromSupport: l.fromSupport,
    supportName: l.supportName,
    body: l.body,
    at: l.at,
    files: l.files,
    requestNumber: l.requestNumber,
    topic: l.topic,
    visit: l.visit,
    seen: l.fromSupport ? false : l.seen,
  }
}

function fail(status: number, code: string, message: string, details: Record<string, unknown> = {}, headers: Record<string, string> = {}): ChatReply {
  return { status, json: { code, message, details }, headers }
}
