import { useRef } from 'react'
import { useSendCantFind } from '../../api/bookings'
import { ApiError, isApiError, messageOf } from '../../api/errors'
import type { Booking } from '../../api/types'
import { t } from '../../i18n'
import { timeIst } from '../../lib/ist'

/** What the one block "I can't find the salon" shows (C9). */
export type LostView = 'ready' | 'notSent' | 'waiting' | 'comingOut' | 'willCall' | 'noAnswer' | 'overWontCount' | 'overCounts'

/**
 * From what the server said, and the clock only for when the button starts and ends. Null: nothing to show (before the last half
 * hour, started, cancelled, or over with nothing sent).
 */
export function lostView(b: Pick<Booking, 'status' | 'cantFind' | 'salonSaysYes'>, now: number, failed = false): LostView | null {
  const c = b.cantFind
  if (!c) return null
  // The salon said that they agreed to somebody else: it isn't counted, sent or not (an older server's `wontCount` says so only where something was sent)
  if (b.status === 'NO_SHOW') return c.wontCount || b.salonSaysYes ? 'overWontCount' : c.state === 'NONE' ? null : 'overCounts'
  if (b.status !== 'CONFIRMED') return null
  const over = now >= Date.parse(c.sendUntil)
  if (c.state === 'NONE') return !over && (c.canSend || now >= Date.parse(c.sendFrom)) ? (failed ? 'notSent' : 'ready') : null
  if (over || c.state === 'ENDED') return c.wontCount ? 'overWontCount' : null
  return c.state === 'COMING_OUT' ? 'comingOut' : c.state === 'WILL_CALL' ? 'willCall' : c.state === 'NO_ANSWER' ? 'noAnswer' : 'waiting'
}

/** Nothing else on the screen is the next step then: "Get directions" is quiet (stay where you are; or another step is orange). */
export const lostLeads = (view: LostView | null): boolean => view !== null && view !== 'ready' && view !== 'waiting'

/** The booking changed meanwhile (started, cancelled, its time over): it is read again and shows that, so nothing failed. */
function changed(e: unknown): boolean {
  return (isApiError(e, 'WRONG_STATUS') && e.details.reason !== 'TOO_EARLY') || (e instanceof ApiError && e.status === 404)
}

function whyNot(e: unknown): string {
  if (e instanceof ApiError && e.nothingSent) return t('lost.notSent')
  if (isApiError(e, 'WRONG_STATUS') && typeof e.details.sendFrom === 'string') return t('lost.tooEarly', { time: timeIst(e.details.sendFrom) })
  return messageOf(e)
}

export interface Lost {
  view: LostView | null
  /** Why it wasn't sent, in words */
  problem: string | null
  busy: boolean
  send: () => void
}

export function useLost(b: Booking | null | undefined, now: number): Lost {
  const call = useSendCantFind()
  // A nervous second tap can come before the screen has drawn the first
  const sending = useRef(false)
  const mine = b !== null && b !== undefined && call.variables?.id === b.id && call.variables.sentAt === (b.cantFind?.sentAt ?? null)
  const problem = mine && call.isError && !changed(call.error) ? whyNot(call.error) : null
  return {
    view: b ? lostView(b, now, problem !== null) : null,
    problem,
    busy: call.isPending,
    send: () => {
      if (!b || sending.current) return
      sending.current = true
      call.mutate({ id: b.id, sentAt: b.cantFind?.sentAt ?? null }, { onSettled: () => { sending.current = false } })
    },
  }
}
