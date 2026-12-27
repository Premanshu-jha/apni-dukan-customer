import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { isApiError } from '../../api/errors'
import { useSalonBarbers, useSlots } from '../../api/salons'
import { personOf, samePerson, type Who } from '../../lib/askedFor'
import type { PersonChanged } from './PersonGone'
import type { ChosenBarber } from '../../store/bookingDraft'

/**
 * Why the chosen barber was taken off: no longer bookable here, he doesn't do all the services picked since, or she was chosen as a
 * woman and the salon doesn't say so of that profile any more (it may be another person: `name` is the one there now).
 */
export interface BarberGone {
  name: string
  why: 'gone' | 'notAll' | 'notWoman'
  /** Another person is on that profile now */
  changed?: PersonChanged
}

/**
 * Who the customer wants on the two screens with free times (book, move): the list to choose from, whether the times
 * shown are still being read, and what happens when the one they chose can't be booked: Anyone is chosen for them and
 * the screen says so (found from the list, or from the free times' 409 when the list is a few minutes old).
 * `unread`: they want a woman and who works there couldn't be read, which never means "no woman" nor "anyone will do".
 * `nobody`: read, and nobody there does these services any more.
 * `list`: without anybody the server said is no longer on that profile (`notThere`), who can stand in an older list that couldn't be read
 * again.
 */
export function useBarberChoice({ salonId, serviceIds, date, moving, chosen, onChoose, women = false, anyone = false, goneBefore }: {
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
  /** Somebody another screen was told is no longer on that profile (Confirm) */
  goneBefore?: Who
}) {
  const qc = useQueryClient()
  const read = useSalonBarbers(salonId, serviceIds, women ? date : null)
  const [notThere, setNotThere] = useState<Who[]>(() => (goneBefore ? [goneBefore] : []))
  const nobody = isApiError(read.error, 'NO_BARBER_FOR_SERVICES')
  const readData = read.data
  const data = useMemo(() => {
    if (!readData || nobody) return undefined
    const barbers = readData.barbers.filter((b) => !notThere.some((x) => samePerson(b, x)))
    return barbers.length === readData.barbers.length ? readData : barbers.length === 0 ? undefined : { ...readData, barbers }
  }, [readData, nobody, notThere])
  const list = { ...read, data } as typeof read
  const slots = useSlots(salonId, serviceIds, date, moving, chosen?.id, anyone)
  const [gone, setGone] = useState<BarberGone | null>(null)
  // Refused by the free times while the list still names them: never chosen again by the app (else it is asked and refused without end)
  const [out, setOut] = useState<string[]>([])
  const refused = chosen !== null && isApiError(slots.error, 'BARBER_NOT_AVAILABLE')
  const now = chosen === null ? undefined : list.data?.barbers.find((b) => b.id === chosen.id)
  const other = now !== undefined && !samePerson(now, chosen)
  const notWoman = !other && chosen?.woman === true && now !== undefined && !now.woman
  const nowName = now?.name
  const unlisted = chosen !== null && list.data !== undefined && !list.data.barbers.some((b) => b.id === chosen.id)

  useEffect(() => {
    if (chosen && other) {
      setGone({ name: chosen.name, why: 'gone', changed: { name: chosen.name, now: nowName ?? '', id: chosen.id, askedWoman: chosen.woman === true || women } })
      onChoose(null)
      return
    }
    if (chosen && notWoman) {
      setGone({ name: nowName ?? chosen.name, why: 'notWoman' })
      onChoose(null)
      return
    }
    if (!chosen || (!refused && !unlisted)) return
    const before = chosen.services
    const sameServices = !before || (before.length === serviceIds.length && before.every((s) => serviceIds.includes(s)))
    // Without his name (a link that had only his id) there is nothing to say: Anyone is simply chosen
    setGone(chosen.name ? { name: chosen.name, why: sameServices ? 'gone' : 'notAll' } : null)
    onChoose(null)
    if (refused) {
      setOut((ids) => (ids.includes(chosen.id) ? ids : [...ids, chosen.id]))
      void qc.invalidateQueries({ queryKey: ['salons', salonId, 'barbers'] })
    }
  }, [chosen, refused, unlisted, other, notWoman, nowName, women, serviceIds, onChoose, qc, salonId])

  // A link ("Book again") may carry only his id, and a salon may correct a name: the list's name is the one shown
  const listed = list.data?.barbers.find((b) => b.id === chosen?.id)
  useEffect(() => {
    if (!chosen || !listed || other || notWoman) return
    // The number goes with the name on the screen; a choice made before there were numbers gets it here
    if (listed.name !== chosen.name || (chosen.person === undefined && listed.person !== undefined)) onChoose({ ...chosen, name: listed.name, ...personOf(listed) })
  }, [chosen, listed, other, notWoman, onChoose])

  return {
    list,
    nobody,
    unread: women && list.isError && !list.data && !nobody,
    out,
    gone,
    clearGone: () => setGone(null),
    notThere: (who: Who) => setNotThere((all) => [...all, who]),
    timesPending: slots.isPending,
  }
}
