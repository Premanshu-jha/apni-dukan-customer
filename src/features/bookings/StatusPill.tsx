import type { Booking } from '../../api/types'
import { useT } from '../../i18n'
import { statusShown } from './status'

export function StatusPill({ booking }: { booking: Pick<Booking, 'status' | 'cancelReasonCode'> }) {
  const t = useT()
  const { key, tone } = statusShown(booking)
  // Never wraps or shrinks: the salon's name beside it wraps instead (the status stays whole in every language)
  return <span className={`inline-flex shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}>{t(key)}</span>
}
