import type { Chat, ChatEvent, ChatMessage } from '../../api/chat'
import { compareTimes, dateOfIst } from '../../lib/ist'
import { serverDate } from '../../lib/serverClock'

/** What stands in the conversation, top to bottom. */
export type Item =
  /** A new day; with the request's number above the very first message */
  | { kind: 'day'; date: string; number: string | null }
  | { kind: 'new' }
  | { kind: 'question'; number: string }
  | { kind: 'solved'; event: ChatEvent; now: boolean }
  | { kind: 'reopened'; event: ChatEvent }
  /** `named`: the support person's name stands above it (the first of a few in a row from the same person) */
  | { kind: 'message'; message: ChatMessage; named: boolean }

/** The message a line stands above. The server's own place for it, else (below the newest when it was read) the first
 *  message written since. */
function placeOf(e: ChatEvent, messages: ChatMessage[]): number | null {
  if (e.beforeSeq !== null) return e.beforeSeq
  return messages.find((m) => compareTimes(m.at, e.at) > 0)?.seq ?? null
}

/**
 * The conversation with its lines: days, "New reply" (above the first answer after `readSeq`, as it was when the chat
 * opened), "Solved", "Opened again" and "New question". A line about messages not loaded yet waits for them.
 */
export function timeline(chat: Chat, readSeq: number | null): Item[] {
  const { messages, request } = chat
  const items: Item[] = []
  const first = messages[0]?.seq ?? Infinity
  const last = messages.at(-1)?.seq ?? -Infinity
  const above = new Map<number, ChatEvent[]>()
  const below: ChatEvent[] = []
  for (const e of [...chat.events].sort((a, b) => compareTimes(a.at, b.at) || a.id - b.id)) {
    const seq = placeOf(e, messages)
    if (seq === null || seq > last) below.push(e)
    else if (seq >= first) above.set(seq, [...(above.get(seq) ?? []), e])
  }
  const solvedNow = [...chat.events].filter((e) => e.type === 'SOLVED').sort((a, b) => b.id - a.id)[0]
  const line = (e: ChatEvent): Item =>
    e.type === 'SOLVED' ? { kind: 'solved', event: e, now: e === solvedNow && below.includes(e) && request?.writingReopens === true && request.number === e.number }
      : e.type === 'REOPENED' ? { kind: 'reopened', event: e }
        : { kind: 'question', number: e.number }
  let date = ''
  let newShown = false
  messages.forEach((m, i) => {
    const lines = above.get(m.seq) ?? []
    // What happened before this day's first message (a solve the evening before) stays on its own day
    const day = dateOfIst(m.at)
    lines.filter((e) => e.type === 'SOLVED').forEach((e) => items.push(line(e)))
    if (day !== date) {
      items.push({ kind: 'day', date: day, number: i === 0 && !chat.hasOlder ? m.requestNumber : null })
      date = day
    }
    lines.filter((e) => e.type !== 'SOLVED').forEach((e) => items.push(line(e)))
    if (!newShown && readSeq !== null && m.fromSupport && m.seq > readSeq) {
      items.push({ kind: 'new' })
      newShown = true
    }
    const before = messages[i - 1]
    const follows = before?.fromSupport === true && before.supportName === m.supportName && items.at(-1)?.kind === 'message'
    items.push({ kind: 'message', message: m, named: m.fromSupport && !follows })
  })
  below.forEach((e) => items.push(line(e)))
  return items
}

/** Their message is the last word on a request nobody has answered yet: "We've got your message". */
export function waitsForFirstAnswer(chat: Chat): boolean {
  const m = chat.messages.at(-1)
  if (!m || m.fromSupport || chat.request?.status !== 'OPEN' || chat.request.number !== m.requestNumber) return false
  return !chat.messages.some((x) => x.fromSupport && x.requestNumber === m.requestNumber)
}

/** Our team answers (and takes calls) from 10 AM to 7 PM, India time. */
export function teamIsIn(now: Date = serverDate()): boolean {
  const hour = new Date(now.getTime() + 5.5 * 3_600_000).getUTCHours()
  return hour >= 10 && hour < 19
}
