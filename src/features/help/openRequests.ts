import type { MyRequest } from '../../api/types'

/**
 * "Write to us" while a request is still open: the message goes into it by default, so one problem stays one request.
 * Open means not RESOLVED (OPEN: with our team; WAITING: we replied and wait for them), as TicketStatus has it.
 */

/** Where the message goes: a request (its id and number, kept so a closed one can still be named) or a new one. */
export type Target = { id: string; number: string } | 'new'

/** How many open requests show at first; the rest behind "Show N more". */
export const OPEN_SHOWN = 3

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

/**
 * What the form does now.
 * - `checking`: the list isn't read yet (first open): the form waits a moment rather than offer a new request first.
 * - `add`: into this open request.
 * - `new`: a new request; `fellBack` names the request they had chosen when it is no longer open (closed by our team)
 *   or no longer theirs to see (`gone`), so the screen says why.
 * - `choose`: several open and none chosen yet: Send waits for a tap.
 * A list that couldn't be read (offline, 503) is the normal new-request form, as before this change.
 */
export type Mode =
  | { kind: 'checking' }
  | { kind: 'add'; request: MyRequest }
  | { kind: 'new'; fellBack?: { number: string; why: 'closed' | 'gone' } }
  | { kind: 'choose' }

export function modeOf(chosen: Target | undefined, list: MyRequest[] | undefined, failed: boolean): Mode {
  if (chosen === 'new') return { kind: 'new' }
  if (list === undefined) return failed ? { kind: 'new' } : { kind: 'checking' }
  const open = openRequests(list)
  if (chosen) {
    const request = open.find((r) => r.id === chosen.id)
    if (request) return { kind: 'add', request }
    const why = list.some((r) => r.id === chosen.id) ? 'closed' : 'gone'
    return { kind: 'new', fellBack: { number: chosen.number, why } }
  }
  if (open.length === 0) return { kind: 'new' }
  if (open.length === 1) return { kind: 'add', request: open[0] }
  return { kind: 'choose' }
}

/** A target read back from a draft: anything else (an older draft, a broken value) is no choice at all. */
export function targetFrom(v: unknown): Target | undefined {
  if (v === 'new') return 'new'
  if (v && typeof v === 'object') {
    const { id, number } = v as { id?: unknown; number?: unknown }
    if (typeof id === 'string' && id && typeof number === 'string') return { id, number }
  }
  return undefined
}

/**
 * The words that go into the open request. A subject the link filled in or they typed ("Booking SB12") has no box of
 * its own on a request that already has one, so it goes as the message's first line: support still sees what it's about.
 */
export function addedText(subject: string, message: string): string {
  const about = subject.trim()
  const words = message.trim()
  if (!about) return words
  return words ? `${about}\n${words}` : about
}
