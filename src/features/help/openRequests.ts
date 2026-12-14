import type { MyRequest } from '../../api/types'

/**
 * "Write to us" while a request is still open: the message goes into it by default, so one problem stays one request.
 * Open means not RESOLVED (OPEN: with our team; WAITING: we replied and wait for them), as TicketStatus has it. The
 * list is GET /helpdesk/tickets?open=true: every open one of theirs (up to 100), from any app, WhatsApp, email or by
 * hand.
 */

/** Where the message goes: a request (its id, number and subject, kept so a closed one can still be named) or a new one. */
export type Target = { id: string; number: string; subject?: string | null } | 'new'

/** How many open requests show at first; the rest behind "Show N more". */
export const OPEN_SHOWN = 3

/** A request quiet for longer than this is not chosen for them (it may be about something else by now). */
export const QUIET_MS = 7 * 86_400_000

/** How long the form waits for the list before offering a new request (the picker still comes if the list does). */
export const CHECKING_MS = 2_000

/** Why a chosen request is no longer offered: resolved (or closed) by our team, or not theirs to see. */
export type Why = 'closed' | 'gone'

/** What the form knows besides the list. */
export interface Context {
  /** The app this is: only its own requests are ever chosen for them. */
  app: 'CUSTOMER' | 'PARTNER'
  /** The link filled the subject or the message in (a screen's name, a booking, an error): nothing is chosen for them. */
  linkFilled: boolean
  /** The link brought words for the message (an error, "Let us know"): it starts as a new request. */
  linkText: boolean
  /** The list came after the form had already offered a new request (slow): nothing is chosen for them. */
  late: boolean
  /** Why requests they had chosen dropped out (by id); one missing from the list without a reason: closed. */
  why: Record<string, Why>
  now: number
}

/**
 * A time as the backend writes it (Instant.toString: 0, 3, 6 or 9 digits after the second) made the same length,
 * so comparing the text keeps time order: "10:00:00.120Z" is earlier than "10:00:00.120456Z".
 */
function timeKey(iso: string): string {
  const m = /^(.*T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?Z$/.exec(iso)
  return m ? `${m[1]}.${(m[2] ?? '').padEnd(9, '0')}Z` : iso
}

/** Their open requests, newest first (by when they were sent); the same moment: the lower id first, as the backend. */
export function openRequests(list: MyRequest[] | undefined): MyRequest[] {
  return (list ?? [])
    .filter((r) => r.status !== 'RESOLVED')
    .sort((a, b) => timeKey(b.createdAt).localeCompare(timeKey(a.createdAt)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

/** From this app (an older backend that doesn't say: assumed so), not past its due date, and written on this week. */
export function choosable(r: MyRequest, ctx: Pick<Context, 'app' | 'now'>): boolean {
  if (r.source && r.source !== ctx.app) return false
  if (r.dueBy && Date.parse(r.dueBy) <= ctx.now) return false
  return ctx.now - Date.parse(r.lastMessageAt) <= QUIET_MS
}

/**
 * What the form does now.
 * - `checking`: the list isn't read yet (the first {@link CHECKING_MS}).
 * - `add`: into this open request.
 * - `new`: a new request; `fellBack` names the request they had chosen when it is no longer open.
 * - `choose`: open requests but none chosen yet: Send waits for a tap.
 * A list that couldn't be read in time (offline, 503, slow) is the normal new-request form, as before this change.
 */
export type Mode =
  | { kind: 'checking' }
  | { kind: 'add'; request: MyRequest }
  | { kind: 'new'; fellBack?: { number: string; subject?: string | null; why: Why } }
  | { kind: 'choose' }

export function modeOf(chosen: Target | undefined, list: MyRequest[] | undefined, failed: boolean, ctx: Context): Mode {
  if (chosen === 'new') return { kind: 'new' }
  if (list === undefined) return failed ? { kind: 'new' } : { kind: 'checking' }
  const open = openRequests(list)
  if (chosen) {
    const request = open.find((r) => r.id === chosen.id)
    if (request && !ctx.why[chosen.id]) return { kind: 'add', request }
    return { kind: 'new', fellBack: { number: chosen.number, subject: chosen.subject, why: ctx.why[chosen.id] ?? 'closed' } }
  }
  if (open.length === 0) return { kind: 'new' }
  if (ctx.linkText) return { kind: 'new' }
  if (open.length === 1 && !ctx.linkFilled && !ctx.late && choosable(open[0], ctx)) return { kind: 'add', request: open[0] }
  return { kind: 'choose' }
}

/** A target read back from a draft: anything else (an older draft, a broken value) is no choice at all. */
export function targetFrom(v: unknown): Target | undefined {
  if (v === 'new') return 'new'
  if (v && typeof v === 'object') {
    const { id, number, subject } = v as { id?: unknown; number?: unknown; subject?: unknown }
    if (typeof id === 'string' && id && typeof number === 'string') {
      return { id, number, subject: typeof subject === 'string' ? subject : null }
    }
  }
  return undefined
}

/** The backend's screen key (TicketService.ABOUT): anything else is never sent. */
const SCREEN_KEY = /^[a-z0-9][a-z0-9/:_.-]{0,59}$/

/** A screen key the backend takes; null for anything else (a hand-made link, an old app's value). */
export function validKey(key: string | null | undefined): string | null {
  return key && SCREEN_KEY.test(key) ? key : null
}

/**
 * The screen a page is, as the backend keeps it (`about`): its path in lowercase without the leading slash, ids as
 * ":id" ("/bookings/0b5f…" → "bookings/:id": a UUID, or anything all digits such as a phone number, or over 12
 * characters), at most 60 characters; null for none or the help pages. An item's short code (letters and digits, 4 to
 * 12, like a booking's SB7K3Q9X) stays, so support sees which one: a screen that knows its item passes it itself.
 */
export function screenKey(path: string | null | undefined): string | null {
  if (!path) return null
  const bare = path.split(/[?#]/)[0].replace(/^\/+|\/+$/g, '').toLowerCase()
  if (!bare || bare === 'help' || bare.startsWith('help/')) return null
  const key = bare
    .split('/')
    .map((part) =>
      /\d/.test(part) && (/^\d+$/.test(part) || part.includes('-') || part.length > 12 || part.length < 4)
        ? ':id'
        : part.replace(/[^a-z0-9_.-]/g, ''),
    )
    .filter(Boolean)
    .join('/')
    .slice(0, 60)
  return validKey(key)
}

/** The new request's subject after the one they chose closed: "About CLZ-1001: its subject" (at most 100). */
export function aboutClosed(number: string, subject: string | null | undefined, prefix: string): string {
  const about = `${prefix.replace('{number}', number)}${subject ? ` ${subject}` : ''}`
  return about.length <= 100 ? about : `${about.slice(0, 99)}…`
}
