import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { isApiError } from '../../api/errors'
import { useSalonBarbers, useSlots } from '../../api/salons'
import type { ChosenBarber } from '../../store/bookingDraft'

/** Why the chosen barber was taken off: no longer bookable here, or he doesn't do all the services picked since. */
export interface BarberGone {
  name: string
  why: 'gone' | 'notAll'
}

/**
 * Who the customer wants on the two screens with free times (book, move): the list to choose from, whether the times
 * shown are still being read, and what happens when the one they chose can't be booked: Anyone is chosen for them and
 * the screen says so (found from the list, or from the free times' 409 when the list is a few minutes old).
 */
export function useBarberChoice({ salonId, serviceIds, date, moving, chosen, onChoose, women = false, anyone = false }: {
  salonId: string
  serviceIds: string[]
  date: string
  moving?: string
  chosen: ChosenBarber | null
  onChoose: (barber: ChosenBarber | null) => void
  /** They asked for women staff: the list then also says who is free on the day */
  women?: boolean
  /** useSlots' `anyone` */
  anyone?: boolean
}) {
  const qc = useQueryClient()
  const list = useSalonBarbers(salonId, serviceIds, women ? date : null)
  const slots = useSlots(salonId, serviceIds, date, moving, chosen?.id, anyone)
  const [gone, setGone] = useState<BarberGone | null>(null)
  const refused = chosen !== null && isApiError(slots.error, 'BARBER_NOT_AVAILABLE')
  const unlisted = chosen !== null && list.data !== undefined && !list.data.barbers.some((b) => b.id === chosen.id)

  useEffect(() => {
    if (!chosen || (!refused && !unlisted)) return
    const before = chosen.services
    const sameServices = !before || (before.length === serviceIds.length && before.every((s) => serviceIds.includes(s)))
    // Without his name (a link that had only his id) there is nothing to say: Anyone is simply chosen
    setGone(chosen.name ? { name: chosen.name, why: sameServices ? 'gone' : 'notAll' } : null)
    onChoose(null)
    if (refused) void qc.invalidateQueries({ queryKey: ['salons', salonId, 'barbers'] })
  }, [chosen, refused, unlisted, serviceIds, onChoose, qc, salonId])

  // A link ("Book again") may carry only his id, and a salon may correct a name: the list's name is the one shown
  const listed = list.data?.barbers.find((b) => b.id === chosen?.id)
  useEffect(() => {
    if (chosen && listed && listed.name !== chosen.name) onChoose({ ...chosen, name: listed.name })
  }, [chosen, listed, onChoose])

  return { list, gone, clearGone: () => setGone(null), timesPending: slots.isPending }
}
