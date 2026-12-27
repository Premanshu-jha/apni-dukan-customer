import type { DayLoad } from '../../api/types'
import { useT } from '../../i18n'
import { dotClass, levelText } from '../../lib/busy'

/** The small dot under a day button (none on a day that can't be booked), ringed in white on the selected day. */
export function DayDot({ day, selected = false }: { day: DayLoad | undefined; selected?: boolean }) {
  if (!day || day.level === null) return null
  return <span aria-hidden="true" className={`mx-auto mt-0.5 block h-1.5 w-1.5 rounded-full ${dotClass(day.level, selected)}`} />
}

/** One line under the day buttons saying what the colours mean. */
export function BusyLegend() {
  const t = useT()
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
      <span>{t('salon.busyLegend')}:</span>
      {(['MANY', 'FILLING', 'FULL'] as const).map((l) => (
        <span key={l} className="inline-flex items-center gap-1">
          <span aria-hidden="true" className={`inline-block h-2 w-2 rounded-full ${dotClass(l)}`} />
          {levelText(l)}
        </span>
      ))}
    </p>
  )
}
