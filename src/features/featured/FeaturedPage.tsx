import { useEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router'
import { useAllAds, type AdView } from '../../api/featured'
import { messageOf } from '../../api/errors'
import { Banner, Button, EmptyState, ErrorState, Loading, Page } from '../../components/ui'
import { useT } from '../../i18n'
import { useLocation as usePlace } from '../../store/location'
import { useSalonSearch } from '../../store/salonSearch'
import { AdCard } from './AdCard'
import { AdViewer } from './AdViewer'
import { HiddenToast } from './HiddenToast'
import { useHiddenAds } from './hidden'
import { useIndiaDay } from './useIndiaDay'
import { useOpenedAd } from './useOpened'

/** "Ads nearby": every salon featured near her, the ones she hasn't seen first. */
export function FeaturedPage() {
  const chosen = usePlace((s) => s.chosen)
  const here = usePlace((s) => s.place)
  const point = chosen ?? here
  // Opened without a place (a reload before the phone answered): Home asks for it
  if (!point) return <Navigate to="/" replace />
  return <Ads lat={point.lat} lng={point.lng} place={chosen?.label ?? null} />
}

function Ads({ lat, lng, place }: { lat: number; lng: number; place: string | null }) {
  const t = useT()
  const filters = useSalonSearch((s) => s.filters)
  const query = useAllAds(lat, lng, filters, useIndiaDay())
  const hidden = useHiddenAds((s) => s.salons)
  const { id, open, close } = useOpenedAd()
  const online = useOnline()
  const [offlineTap, setOfflineTap] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const focusIndex = useRef<number | null>(null)
  // A salon can come again on a later page if the list shifted: shown once
  const seenSalons = new Set<string>(hidden)
  const ads: AdView[] = (query.data?.pages.flatMap((p) => p.ads) ?? []).filter((a) => !seenSalons.has(a.salon.id) && seenSalons.add(a.salon.id))
  const fresh = ads.filter((a) => !a.seen)
  const old = ads.filter((a) => a.seen)
  const both = fresh.length > 0 && old.length > 0
  useEffect(() => {
    if (focusIndex.current !== null && ads.length > focusIndex.current) {
      list.current?.querySelectorAll<HTMLButtonElement>('button[data-ad]')[focusIndex.current]?.focus()
      focusIndex.current = null
    }
  }, [ads.length])

  const group = (items: AdView[], heading: string) =>
    items.length > 0 && (
      <section className="flex flex-col gap-3" aria-label={heading}>
        {both && <h2 className="font-semibold">{heading}</h2>}
        {items.map((ad) => (
          <AdCard key={ad.id} ad={ad} mark covered={id !== null} onOpen={() => open(ad.id)} />
        ))}
      </section>
    )

  return (
    <Page title={t('featured.pageTitle')} back="/" help={{ about: t('featured.pageTitle') }}>
      <p className="text-sm text-muted">{t('featured.intro')}</p>
      {!online && query.data && <Banner tone="warn">{t('featured.offline')}</Banner>}
      {query.isPending ? (
        <Loading />
      ) : query.isError && !query.data ? (
        <ErrorState message={`${t('featured.notLoaded')} ${messageOf(query.error)}`} onRetry={() => void query.refetch()} />
      ) : ads.length === 0 && !query.hasNextPage ? (
        <EmptyState
          title={place ? t('featured.none', { place }) : t('featured.noneHere')}
          action={
            <Link to="/" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-line bg-surface px-5 font-semibold text-link">
              {t('featured.seeSalons')}
            </Link>
          }
        />
      ) : (
        <div ref={list} className="flex flex-col gap-4">
          {group(fresh, t('featured.newToYou'))}
          {group(old, t('featured.seenBefore'))}
          {(query.isFetchNextPageError || offlineTap) && (
            <p role="alert" className="text-sm text-bad">
              {t(offlineTap ? 'salon.offlineShowMore' : 'salon.moreFailed')}
            </p>
          )}
          {query.hasNextPage && (
            <Button
              variant="secondary"
              aria-busy={query.isFetchingNextPage}
              onClick={() => {
                if (query.isFetchingNextPage) return
                if (!navigator.onLine) return setOfflineTap(true)
                setOfflineTap(false)
                focusIndex.current = ads.length
                void query.fetchNextPage()
              }}
            >
              {query.isFetchingNextPage ? t('salon.loadingMore') : t('salon.showMore')}
            </Button>
          )}
        </div>
      )}
      {id && <AdViewer key={id} id={id} lat={lat} lng={lng} place={place} from={ads.find((a) => a.id === id)} onClose={close} />}
      <HiddenToast />
    </Page>
  )
}

function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const now = () => setOnline(navigator.onLine)
    window.addEventListener('online', now)
    window.addEventListener('offline', now)
    return () => {
      window.removeEventListener('online', now)
      window.removeEventListener('offline', now)
    }
  }, [])
  return online
}
