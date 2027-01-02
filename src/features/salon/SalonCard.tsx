import { Link } from 'react-router'
import { memo, type ReactNode } from 'react'
import type { ListedSalon, PriceLine } from '../../api/types'
import { NoPhoto, Photo } from '../../components/look'
import { Rating } from '../../components/Rating'
import { useT } from '../../i18n'
import { rupees } from '../../lib/money'
import { groupWords, kindWords } from '../../lib/salonFilters'
import { kmText, offerToday, pillOf } from '../../lib/salonCard'
import { serviceName } from '../../lib/serviceName'
import { aboutToGrow, growFrom } from './growing'

const DOT = { good: 'bg-good', warn: 'bg-warn', full: 'border-2 border-bad' } as const

/** The one line on the photo: when you can come. Words and shape say it too, never only the colour. */
function TimePill({ salon, readAt }: { salon: ListedSalon; readAt: number }) {
  const pill = pillOf(salon, readAt)
  if (!pill) return null
  return (
    <span className="absolute bottom-2 left-2 flex min-h-8 max-w-[calc(100%-1rem)] items-center gap-2 rounded-[1rem] bg-scrim/85 px-3 py-1 text-sm leading-snug font-medium text-ink">
      {pill.dot !== 'none' && <span aria-hidden data-dot={pill.dot} className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT[pill.dot]}`} />}
      {/* Both on one line with a dot between; when they don't fit, one under the other, and the dot is cut off at the left */}
      <span className="pillword min-w-0 overflow-hidden">
        <span className={`flex flex-wrap ${pill.first ? '-ml-3.5 *:pl-3.5' : ''}`}>
          {pill.first && <span className={`font-semibold ${pill.dot === 'warn' ? 'text-warn' : ''}`}>{pill.first}</span>}
          <span className="relative">
            {pill.first && <span className="absolute left-0 w-3.5 text-center whitespace-pre"> · </span>}
            {pill.rest}
          </span>
        </span>
      </span>
    </span>
  )
}

/**
 * A salon in the city's list: its photo as wide as the card with when you can come on it, then the facts to choose by.
 * `index`: its place in the list.
 * @param km        how far it is, when the card's own distance isn't it; null: not known, so nothing is said
 * @param noBooking why it can't be booked now, in place of when you can come
 * @param onPhoto   a button on the photo (Saved salons' heart), beside the card's own link
 * Kept as drawn while nothing of it changed: with hundreds of them open, a letter typed in the search must not draw them again.
 */
export const SalonCard = memo(function SalonCard({ salon: s, readAt, index, byService = false, onOpen, km = s.distanceKm, noBooking, onPhoto }: { km?: number | null; noBooking?: string | null; onPhoto?: ReactNode; salon: ListedSalon; /** When it was read: the times are told from it */ readAt: number; index?: number; /** Found by a service: its price stands first here, and it first on the salon's page */ byService?: boolean; onOpen?: (id: string) => void }) {
  const t = useT()
  const kind = kindWords(s.category, true)
  const group = groupWords(s.priceGroup)
  const deal = offerToday(s)
  // Its usual price is left off beside its offer price: two prices for one service would need the 30-day lowest beside them
  const prices = s.prices.filter((p) => p.name !== deal?.service)
  const say = (p: PriceLine) => `${serviceName(p.name)} ${rupees(p.pricePaise, p.priceIsFrom)}`
  const card = (
    <Link to={`/salons/${s.id}`} state={byService && s.prices[0] ? { searched: s.prices[0].name } : undefined} data-index={index} data-salon={s.id} onPointerDown={aboutToGrow} onClick={(e) => { growFrom(e, s.id); onOpen?.(s.id) }} className="block overflow-hidden rounded-2xl border border-edge/60 bg-surface transition-colors active:bg-raised">
      <span className="relative block">
        <Photo
          urls={[s.photoSmallUrl, s.photoUrl]}
          className="h-[132px] w-full bg-raised object-cover object-[50%_30%]"
          instead={<NoPhoto name={s.name} beside={onPhoto !== undefined} />}
        />
        {(s.photoSmallUrl || s.photoUrl) && <span aria-hidden className="absolute inset-x-0 bottom-0 h-20 bg-linear-to-t from-surface via-surface/45 to-surface/0" />}
        {!noBooking && <TimePill salon={s} readAt={readAt} />}
      </span>
      <span className="flex flex-col gap-1 px-3 pt-2.5 pb-3">
        <span className="flex flex-wrap items-start justify-between gap-x-3">
          <span className="line-clamp-2 min-w-0 flex-[1_1_9.5rem] text-[1.0625rem] leading-snug font-semibold break-words">{s.name}</span>
          <Rating rating={s.rating} className="shrink-0" />
        </span>
        <span className="text-sm break-words text-muted">
          {km !== null && (
            <>
              <span className="font-semibold whitespace-nowrap text-ink">{t('list.km', { km: kmText(km) })}</span>
              {' · '}
            </>
          )}
          {s.area}
          {kind && <> · {t(kind)}</>}
        </span>
        {noBooking && <span className="text-sm leading-snug break-words text-warn">{noBooking}</span>}
        {s.brand && <span className="line-clamp-2 text-[0.8125rem] break-words text-muted">{t('list.brand', { brand: s.brand.name, count: s.brand.branches })}</span>}
        {(prices.length > 0 || group) && (
          <span data-prices className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-sm">
            {/* Never narrower than the first price needs (`min-w-fit`): the price group then goes under it, not over it. A name too
                long for the card wraps, its price stays whole. The second price asks for no room (`w-0`): it is shown whole where
                it fits, else it falls to a second line that isn't shown */}
            {prices[0] && (
              <span className="flex min-w-fit grow basis-0">
                <span className="min-w-0 font-semibold break-words">
                  {serviceName(prices[0].name)} <span data-price className="whitespace-nowrap">{rupees(prices[0].pricePaise, prices[0].priceIsFrom)}</span>
                </span>
                {prices[1] && (
                  <span className="flex h-[1.5em] w-0 grow flex-wrap overflow-hidden">
                    <span aria-hidden className="h-[1.5em] w-px" />
                    <span className="font-semibold whitespace-pre">
                      <span className="font-normal text-muted"> · </span>
                      {say(prices[1])}
                    </span>
                  </span>
                )}
              </span>
            )}
            {group && <span className="ml-auto shrink-0 font-semibold text-link">{t(group)}</span>}
          </span>
        )}
        {deal && (
          <span className="mt-0.5">
            <span className="inline-block rounded-lg px-2 py-0.5 text-sm leading-snug font-semibold text-accent ring-[1.5px] ring-accent/55 ring-inset">{deal.text}</span>
          </span>
        )}
      </span>
    </Link>
  )
  return onPhoto ? (
    <div className="relative">
      {card}
      <span className="absolute top-2 right-2">{onPhoto}</span>
    </div>
  ) : (
    card
  )
})

/** The size and shape of a card while the salons are read, so nothing jumps when they come. */
export function GreyCard() {
  const grey = 'animate-pulse rounded bg-raised motion-reduce:animate-none'
  return (
    <div aria-hidden className="overflow-hidden rounded-2xl border border-line bg-surface">
      <span className="block h-[132px] animate-pulse bg-raised motion-reduce:animate-none" />
      <span className="flex flex-col gap-3 p-3">
        <span className="flex justify-between">
          <span className={`${grey} h-4 w-3/5`} />
          <span className={`${grey} h-4 w-1/5`} />
        </span>
        <span className={`${grey} h-3 w-1/2`} />
        <span className="flex justify-between">
          <span className={`${grey} h-3 w-3/5`} />
          <span className={`${grey} h-3 w-1/5`} />
        </span>
      </span>
    </div>
  )
}
