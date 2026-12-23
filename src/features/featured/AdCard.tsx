import { useRef } from 'react'
import type { AdView } from '../../api/featured'
import { useLanguage, useT } from '../../i18n'
import { busyText } from '../../lib/busy'
import { kindWords } from '../../lib/salonFilters'
import { Art, SMALL_OWN } from '../cards/Picture'
import { AdPill } from './AdPill'
import { adCardInput, adWords } from './model'
import { useSeenOnScreen } from './useSeenOnScreen'

/**
 * One ad in a list; the whole of it is one button. `mark`: "Ad" before the name ("See all", which has no title line
 * of its own for each ad). At large text it gives way: a smaller picture, and only the name, distance and next free
 * time.
 */
export function AdCard({ ad, mark = false, covered, onOpen }: { ad: AdView; mark?: boolean; covered: boolean; onOpen: () => void }) {
  const t = useT()
  const lang = useLanguage()
  const picture = useRef<HTMLSpanElement>(null)
  useSeenOnScreen(picture, ad.id, covered)
  const salon = ad.salon
  const words = adWords(ad, lang, t('featured.ourPrices'))
  const kind = kindWords(salon.category, true)
  const rating = salon.rating?.average
  const next = salon.load ? busyText(salon.load).next : null
  const free = salon.closedToday ? [`${t('misc.closedToday')}.`, next].filter(Boolean).join(' ') : next
  const letter = (
    <span className="flex aspect-[4/5] items-center justify-center bg-bg font-display text-5xl text-link">{[...salon.name][0]}</span>
  )
  return (
    <div className="@container">
      <button type="button" onClick={onOpen} data-ad={ad.id} className="flex w-full items-stretch gap-3 rounded-2xl border border-edge bg-raised p-2.5 text-left">
        <span ref={picture} aria-hidden className={`flex w-[96px] shrink-0 flex-col self-start overflow-hidden rounded-xl @max-[18rem]:w-[76px]! [@media(min-height:700px)]:w-[112px] ${SMALL_OWN}`}>
          <Art card={adCardInput(ad, lang)} instead={letter} small />
          <span className="block bg-bg py-1 text-center text-sm leading-tight font-bold text-ink">{t('featured.ad')}</span>
        </span>
        <span className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
          <span className="font-display text-lg leading-snug font-semibold break-words">
            {mark && <AdPill />}
            {!mark && <span className="sr-only">{t('featured.ad')}. </span>}
            {salon.name}
          </span>
          {words && <span className="line-clamp-2 text-sm break-words @max-[18rem]:hidden">{words}</span>}
          {ad.madeWithAi && <span className="sr-only">{t('featured.madeWithAi')}. </span>}
          <span className="text-sm text-muted @max-[18rem]:hidden">
            {kind && `${t(kind)} · `}
            {rating != null ? (
              <>
                <span className="sr-only">{t('featured.rated')} </span>★ {rating.toFixed(1)} ({salon.rating.count})
              </>
            ) : (
              t('featured.noRatings')
            )}
          </span>
          <span className="text-sm text-muted">
            {t('salon.kmAway', { km: salon.distanceKm.toFixed(1) })}
            {free && ` · ${free}`}
          </span>
        </span>
      </button>
    </div>
  )
}
