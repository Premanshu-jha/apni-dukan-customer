import type { OfferPrice } from '../../api/types'
import { useT } from '../../i18n'
import { rupees } from '../../lib/money'

/** A price that may be crossed out: only one really cheaper than the lowest of the 30 days before the offer. */
export function isCut(p: OfferPrice | null | undefined): p is OfferPrice & { lowestPricePaise: number } {
  return Boolean(p?.lower && p.lowestPricePaise !== null)
}

/** "~~₹200~~ ₹160", read as "Was ₹200, now ₹160". For an offer `was` is the backend's lowest, never a list price. */
export function WasNow({ was, now, wasClass = 'text-sm font-normal text-muted' }: { was: string; now: string; wasClass?: string }) {
  const t = useT()
  return (
    // The two prices stay together: a line breaks before them, not between them
    <span className="inline-block text-right">
      <span aria-hidden>
        <s className={wasClass}>{was}</s> <span className="font-bold text-accent">{now}</span>
      </span>
      <span className="sr-only">{t('salon.wasNow', { was, now })}</span>
    </span>
  )
}

/**
 * "Lowest in the 30 days before this offer: ₹200". Only beside a price that really is lower (else the price stands
 * alone), except where two prices stand together (`beside`): then whenever there is a lowest price.
 */
export function LowestLine({ price, beside = false }: { price: OfferPrice; beside?: boolean }) {
  const t = useT()
  if ((!price.lower && !beside) || price.lowestPricePaise === null || price.lowestPeriod === null) return null
  const key = price.lowestPeriod === 'BEFORE_OFFER' ? 'salon.lowestBefore' : 'salon.lowest30'
  return <span className="block text-right text-xs font-normal text-muted">{t(key, { price: rupees(price.lowestPricePaise, price.lowestPriceIsFrom) })}</span>
}
