import { Link } from 'react-router'
import { useStoppedSalons } from '../../api/saved'
import { useT } from '../../i18n'

/**
 * In You, under the message switches: the way to stop one salon only, and the salons stopped (the row only once there
 * is one). Nothing until the backend has answered it can.
 */
export function StoppedSalonsRow() {
  const t = useT()
  const stopped = useStoppedSalons()
  const total = stopped.data?.pages[0]?.total
  if (total === undefined) return null
  return (
    <>
      <p className="border-t border-line pt-3 text-sm text-muted">{t('saved.oneSalonHint')}</p>
      {total > 0 && (
        <Link to="/stopped-salons" className="flex min-h-12 items-center justify-between gap-3 border-t border-line pt-3">
          <span>
            <span className="block font-medium">{t('saved.rowStopped', { count: total })}</span>
            <span className="block text-sm text-muted">{t('saved.rowStoppedSub')}</span>
          </span>
          <span aria-hidden className="text-muted">›</span>
        </Link>
      )}
    </>
  )
}
