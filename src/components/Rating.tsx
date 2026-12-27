import type { RatingSummary } from '../api/types'
import { useT } from '../i18n'
import { LineIcon } from './LineIcon'

/** The star and "4.6 (120)"; "New" until a salon has 5 ratings (with how many it has, once it has any). */
export function Rating({ rating, className = '', loud = false }: { rating: RatingSummary; className?: string; /** On the salon's page: the count as strong as the stars */ loud?: boolean }) {
  const t = useT()
  if (rating.average === null) {
    return <span className={`text-sm font-semibold ${className}`}>{rating.count === 0 ? t('misc.ratingNew') : t('misc.ratingNewCount', { count: rating.count })}</span>
  }
  return (
    <span className={`inline-flex items-center gap-1 leading-snug ${className}`}>
      <span className="text-accent">
        <LineIcon name="star" size={16} />
      </span>
      <span className="font-semibold text-accent">{rating.average.toFixed(1)}</span>
      <span className={loud ? 'font-semibold text-accent' : 'text-sm text-muted'}>({rating.count.toLocaleString('en-IN')})</span>
    </span>
  )
}
