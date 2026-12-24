import { useState } from 'react'
import { Link } from 'react-router'
import { useHomeAd } from '../../api/featured'
import { useNearbySalons } from '../../api/salons'
import { useT } from '../../i18n'
import type { Filters } from '../../lib/salonFilters'
import { useLocation as usePlace } from '../../store/location'
import { AdCard } from './AdCard'
import { AdPill } from './AdPill'
import { AdViewer } from './AdViewer'
import { HiddenToast } from './HiddenToast'
import { useHiddenAds } from './hidden'
import { useIndiaDay } from './useIndiaDay'
import { useOpenedAd } from './useOpened'

/**
 * "Featured nearby" on Home: one ad beside the list, never before it. It is drawn with the list; one that comes after
 * the list has been drawn waits for the next opening, so nothing moves under her thumb. `searching` hides it while
 * she types. Keyed by its owner on the filters, as each set has its own list and ad.
 */
export function Featured({ lat, lng, filters, searching }: { lat: number; lng: number; filters: Filters; searching: boolean }) {
  const t = useT()
  // The same list as the one below (no request of its own), and not asked for while she searches
  const salons = useNearbySalons(searching ? null : lat, lng, '', filters)
  const day = useIndiaDay()
  const home = useHomeAd(lat, lng, filters, day)
  const chosen = usePlace((s) => s.chosen)
  const hidden = useHiddenAds((s) => s.salons)
  const quietToday = useHiddenAds((s) => s.quiet)
  const { id, open, close } = useOpenedAd()
  // Decided the first time the list is there
  const [drawn, setDrawn] = useState<boolean | null>(null)
  if (drawn === null && salons.data) setDrawn(home.data !== undefined)

  // She said no to one today: no other ad takes its place, only the way to the list
  const quiet = quietToday.some((q) => q.day === day)
  const ad = drawn && !quiet && !searching && home.data?.ad && !hidden.includes(home.data.ad.salon.id) ? home.data.ad : null
  return (
    <>
      {/* Every salon near is full this week, or she said no today: no box and nothing marked "Ad", only the way to the list */}
      {drawn && !searching && home.data && (quiet ? home.data.ad !== null || home.data.more : home.data.ad === null && home.data.more) && (
        <Link to="/featured" className="inline-flex min-h-12 items-center self-end text-sm font-semibold text-link">
          {t('featured.seeAllLabel')}
        </Link>
      )}
      {ad && (
        <section aria-labelledby="featured-title" className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <h2 id="featured-title" tabIndex={-1} className="font-display text-lg leading-snug font-semibold">
              <AdPill />
              {t('featured.title')}
            </h2>
            {home.data?.more && (
              <Link to="/featured" aria-label={t('featured.seeAllLabel')} className="ml-auto inline-flex min-h-12 items-center text-sm font-semibold text-link">
                {t('featured.seeAll')}
              </Link>
            )}
          </div>
          <AdCard ad={ad} covered={id !== null} onOpen={() => open(ad.id)} />
        </section>
      )}
      {id && <AdViewer key={id} id={id} lat={lat} lng={lng} place={chosen?.label ?? null} from={home.data?.ad?.id === id ? home.data.ad : undefined} onClose={close} />}
      <HiddenToast />
    </>
  )
}
