import { useQueryClient } from '@tanstack/react-query'
import { useSlots } from '../../api/salons'
import type { DayLoad, Slots } from '../../api/types'

/**
 * How busy each day is for these services (the day buttons' colours), from the same free-times answer the times
 * below come from (the same query: no extra request). While another day's answer loads, the colours of an answer
 * already read for the same salon, services, move and barber stay (every answer carries every day).
 */
export function useDayLoads(salonId: string, serviceIds: string[], date: string, moving?: string, staffId?: string | null, anyone = false): DayLoad[] | undefined {
  const slots = useSlots(salonId, serviceIds, date, moving, staffId, anyone)
  const client = useQueryClient()
  if (slots.data?.days) return slots.data.days
  // This day's answer failed (the salon paused, too many reads, no network): no colours rather than another day's
  // answer saying days are free when they may not be
  if (slots.isError) return undefined
  const sorted = [...serviceIds].sort()
  const other = client
    .getQueriesData<Slots>({ queryKey: ['salons', salonId, 'slots', sorted] })
    // salonKeys.slots: ['salons', id, 'slots', services, date, moving, barber, anyone]. The key filter matches by prefix (['s1']
    // also finds ['s1', 's2']), so the services must be exactly these: another set is another visit length
    .find(([key, data]) => sameList(key[3], sorted) && key[5] === (moving ?? null) && key[6] === (staffId ?? null) && key[7] === anyone && data?.days)
  return other?.[1]?.days
}

function sameList(a: unknown, b: string[]): boolean {
  return Array.isArray(a) && a.length === b.length && a.every((x, i) => x === b[i])
}
