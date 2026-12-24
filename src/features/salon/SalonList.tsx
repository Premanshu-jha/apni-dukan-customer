import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { isApiError, messageOf } from '../../api/errors'
import { SALONS_RADIUS_KM, isSearchLimited, useNearbySalons, useSalonCount, useSearchCity } from '../../api/salons'
import { Button, EmptyState, ErrorState, Loading } from '../../components/ui'
import { offerWhen, openText, ratingText, servicesText } from '../../lib/salonCard'
import { rupees } from '../../lib/money'
import { serviceName } from '../../lib/serviceName'
import { NO_FILTERS, filterParams, filtersOn, kindWords, levelWords, type Filters } from '../../lib/salonFilters'
import { SEARCH_CHIPS, SEARCH_DEBOUNCE_MS, foldSearch, namesService, searchQuery, tidySearch } from '../../lib/salonSearch'
import { useSalonSearch } from '../../store/salonSearch'
import { useT } from '../../i18n'
import { Featured } from '../featured/Featured'
import { chatLink } from '../help/helpLink'
import { FilterChips, FilterSheet } from './FilterSheet'
import { SalonSearchBox } from './SalonSearchBox'
import { BusyLabel } from './busy'


/** A moment as India time "HH:mm", for "Opens at …" on the cards. */
function hhmmIst(at: number): string {
  return new Date(at + 5.5 * 3600_000).toISOString().slice(11, 16)
}

/** What the list is searching for: q as sent (searchQuery; '' for all salons) and the words as the customer typed them. */
interface Search {
  q: string
  shown: string
}

/**
 * The salons near the point, with the search box above them. The typed text is kept in useSalonSearch (so it is
 * still there coming back from a salon, or after picking another place); the list follows it after a pause in typing
 * (SEARCH_DEBOUNCE_MS), at once for the keyboard's Search key, a chip, or clearing.
 */
export function SalonList({ lat, lng }: { lat: number; lng: number }) {
  const t = useT()
  const { text: typed, chip, filters, setText, clear, setFilters } = useSalonSearch()
  const [filtering, setFiltering] = useState(false)
  const input = useRef<HTMLInputElement | null>(null)
  // A chip tapped shows its label in the language showing now (tapped in Hindi, then switched to English: "Beard")
  const chipLabel = SEARCH_CHIPS.find((c) => c.q === chip)?.label
  const tappedChip = chipLabel ? chip : null
  const text = chipLabel ? t(chipLabel) : typed
  const wantedQ = searchQuery(text, tappedChip)
  const wantedShown = tidySearch(text)
  // Coming back with words already typed: their results at once (from the cache when they were just shown)
  const [search, setSearch] = useState<Search>({ q: wantedQ, shown: wantedShown })
  useEffect(() => {
    if (wantedQ === search.q) return
    const id = window.setTimeout(() => setSearch({ q: wantedQ, shown: wantedShown }), wantedQ === '' ? 0 : SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(id)
  }, [wantedQ, wantedShown, search.q])
  // The same search typed differently ("Facial " and "facial"): only the words in the heading follow, no new request
  const current: Search = wantedQ === search.q && wantedQ !== '' ? { q: search.q, shown: wantedShown } : search
  const clearSearch = () => {
    clear()
    setSearch({ q: '', shown: '' })
  }

  return (
    <>
      <SalonSearchBox
        text={text}
        chip={tappedChip}
        inputRef={input}
        onText={(next, tapped) => {
          setText(next, tapped ?? null)
          if (tapped) setSearch({ q: searchQuery(next, tapped), shown: tidySearch(next) })
        }}
        onSubmit={() => setSearch({ q: wantedQ, shown: wantedShown })}
        onClear={clearSearch}
        filtersOn={filtersOn(filters)}
        onFilter={() => setFiltering(true)}
      />
      <FilterChips filters={filters} onChange={setFilters} />
      <FilterSheet
        open={filtering}
        filters={filters}
        lat={lat}
        lng={lng}
        q={current.q}
        onApply={(f) => {
          setFilters(f)
          setFiltering(false)
        }}
        onClose={() => setFiltering(false)}
      />
      {/* One ad beside the list (never while she searches, or with a chip or filter on) */}
      <Featured key={filterParams(filters)} lat={lat} lng={lng} filters={filters} searching={wantedShown !== '' || current.q !== '' || filtersOn(filters) > 0} />
      {/* Keyed on the search: a new one starts afresh (no "You're offline" left from the last one's Show more) */}
      <SalonResults key={current.q} lat={lat} lng={lng} search={current} service={tappedChip !== null ? 'chip' : namesService(current.shown) ? 'typed' : null} filters={filters} onClearSearch={clearSearch} onClearFilters={() => setFilters(NO_FILTERS)} />
    </>
  )
}

function SalonResults({
  lat,
  lng,
  search,
  service,
  filters,
  onClearSearch,
  onClearFilters,
}: {
  lat: number
  lng: number
  search: Search
  /** The words are a service's (a chip tapped, or typed), not a salon's name */
  service: 'chip' | 'typed' | null
  filters: Filters
  onClearSearch: () => void
  onClearFilters: () => void
}) {
  const t = useT()
  const { q, shown } = search
  const salons = useNearbySalons(lat, lng, q, filters)
  const city = useSearchCity(lat, lng, q !== '')
  const noneMatch = filtersOn(filters) > 0 && !salons.isPending && !salons.data?.pages.flat().length
  // Filters that match nothing: how many others there are (without them), for the words under the title
  const others = useSalonCount(lat, lng, q, NO_FILTERS, noneMatch)
  const [offlineTap, setOfflineTap] = useState(false)
  const listRef = useRef<HTMLUListElement | null>(null)
  // Index of the first salon the next page brings (set when "Show more salons" is tapped)
  const focusIndex = useRef<number | null>(null)
  const loaded = salons.data?.pages.flat().length ?? 0

  // After "Show more salons", move focus to the first salon that just appeared (keyboard and screen readers)
  useEffect(() => {
    if (focusIndex.current !== null && loaded > focusIndex.current) {
      listRef.current?.querySelector<HTMLAnchorElement>(`a[data-index="${focusIndex.current}"]`)?.focus()
      focusIndex.current = null
    }
  }, [loaded])
  // Each page's cards are told from when that page was read, like their openNow (a page read later doesn't move them)
  const fallbackNow = salons.dataUpdatedAt

  // A new search while offline waits for the connection (TanStack holds it): say so instead of spinning
  if (salons.isPending && q && salons.fetchStatus === 'paused') {
    return <ErrorState message={t('salon.searchOffline')} />
  }
  // Past the backend's limit on searches: it is tried once more by itself after Retry-After, the words stay typed
  if (salons.isPending && q && isSearchLimited(salons.failureReason)) {
    return <ErrorState message={t('salon.searchLimitedWaiting')} />
  }
  if (salons.isPending) return <Loading label={q ? t('salon.searching', { q: shown }) : t('salon.lookingForSalons')} />
  // Only when nothing is on screen yet: a failed "Show more" (or a background refresh) keeps the list and says so
  if (salons.isError && !salons.data) {
    // The words themselves refused (an app that let fewer than 2 or more than 60 characters through)
    if (q && isApiError(salons.error, 'VALIDATION_FAILED') && salons.error.details.q !== undefined) {
      return <EmptyState title={t('salon.searchTypeMore')} action={<ClearSearch onClear={onClearSearch} />} />
    }
    // The backend answers VALIDATION_FAILED on lat/lng for a point outside India
    if (isApiError(salons.error, 'VALIDATION_FAILED')) {
      return (
        <EmptyState
          title={t('salon.outsideIndiaTitle')}
          body={t('salon.outsideIndiaBody')}
          action={<AnotherPlace />}
        />
      )
    }
    if (q && isSearchLimited(salons.error)) {
      return <ErrorState message={t('salon.searchLimited')} onRetry={() => salons.refetch()} />
    }
    return <ErrorState message={messageOf(salons.error)} onRetry={() => salons.refetch()} />
  }
  const list = salons.data.pages.flat()
  const moreFailed = salons.isFetchNextPageError
  const refreshFailed = salons.isRefetchError && !salons.isFetchNextPageError
  if (list.length === 0 && filtersOn(filters) > 0) {
    const names = [...filters.kinds.map((c) => kindWords(c)), ...filters.levels.map((c) => levelWords(c))].filter((w): w is string => w !== null).map((w) => t(w))
    return (
      <EmptyState
        title={t('look.noneTitle', { filters: names.join(', '), km: SALONS_RADIUS_KM })}
        body={others.data && others.data.count > 0 ? t('look.noneBody', { count: others.data.count }) : undefined}
        action={<Button onClick={onClearFilters}>{t('look.showAll')}</Button>}
      />
    )
  }
  if (list.length === 0 && q && city.data && !service) {
    return (
      <EmptyState
        title={t('city.noneTitle', { q: shown, city: city.data })}
        body={t('city.noneBody')}
        action={
          <div className="flex flex-col items-center gap-3">
            <Button onClick={onClearSearch}>{t('salon.clearSearchButton')}</Button>
            <Link
              className="inline-flex min-h-12 items-center justify-center rounded-xl border border-line bg-surface px-5 font-semibold text-link"
              to={chatLink({ text: t('salon.searchHelpText', { q: shown, lat: lat.toFixed(4), lng: lng.toFixed(4) }), from: 'salons/search' })}
            >
              {t('city.tellUs')}
            </Link>
          </div>
        }
      />
    )
  }
  if (list.length === 0 && q) {
    return (
      <EmptyState
        title={t('salon.searchNoneTitle', { q: shown, km: SALONS_RADIUS_KM })}
        // A chip: she typed nothing, so there is no spelling to check
        body={t(service === 'chip' ? 'salon.noSalonsBody' : 'salon.searchNoneBody')}
        action={
          <div className="flex flex-col items-center gap-3">
            <ClearSearch onClear={onClearSearch} />
            <Link
              className="text-link underline"
              to={chatLink({ text: t('salon.searchHelpText', { q: shown, lat: lat.toFixed(4), lng: lng.toFixed(4) }), from: 'salons/search' })}
            >
              {t('salon.letUsKnow')}
            </Link>
          </div>
        }
      />
    )
  }
  if (list.length === 0) {
    return (
      <EmptyState
        title={t('salon.noSalonsTitle')}
        body={t('salon.noSalonsBody')}
        action={
          <div className="flex flex-col items-center gap-3">
            <AnotherPlace />
            <Link
              className="text-link underline"
              to={chatLink({ text: `${t('salon.addSalonsHelpAbout')}\n${t('salon.addSalonsHelpText', { lat: lat.toFixed(4), lng: lng.toFixed(4) })}`, from: 'salons' })}
            >
              {t('salon.letUsKnow')}
            </Link>
          </div>
        }
      />
    )
  }

  // A name is looked for in the whole city: those beyond the near ones carry farInCity, after all the near ones
  const firstFar = list.findIndex((s) => s.farInCity)
  const cityName = list.find((s) => s.farInCity)?.farInCity ?? city.data ?? null
  const looksLikeAService = q !== '' && firstFar === -1 && !list.some((s) => foldSearch(s.name).includes(foldSearch(q)))
  const heading = (() => {
    if (!q) {
      return salons.hasNextPage
        ? t('salon.listHeadingMore', { km: SALONS_RADIUS_KM })
        : t('salon.listHeadingCount', { count: list.length, km: SALONS_RADIUS_KM })
    }
    // Never "within 2 km" over salons from the rest of the city, nor over a list that may go on into it
    if (firstFar !== -1) {
      return salons.hasNextPage || !cityName
        ? t('salon.searchHeadingNeutral', { q: shown })
        : t('city.foundName', { count: list.length, q: shown, city: cityName })
    }
    if (salons.hasNextPage) return cityName ? t('salon.searchHeadingNeutral', { q: shown }) : t('salon.searchHeadingMore', { q: shown, km: SALONS_RADIUS_KM })
    return t('salon.searchHeadingCount', { count: list.length, q: shown, km: SALONS_RADIUS_KM })
  })()
  return (
    <section aria-label={q ? t('salon.searchResultsLabel', { q: shown }) : t('salon.salonsNearYou')} className="flex flex-col gap-3">
      <p className="text-sm text-muted">{heading}</p>
      {firstFar === 0 && <p className="text-base font-semibold">{t('city.onlyFar')}</p>}
      <p aria-live="polite" className="sr-only">
        {t('salon.salonsShown', { count: list.length })}
      </p>
      <ul ref={listRef} className="flex flex-col gap-3">
        {list.map((s, i) => {
          // A badge only for a really cheaper price: that service, what it costs then, and when. Its usual price is
          // then left off the card (two prices side by side would need the 30-day lowest beside them)
          const deal = s.offer?.lower ? (s.offer.service ?? null) : null
          const top = (s.topServices ?? []).filter((x) => x.name !== deal?.name)
          const count = s.serviceCount - ((s.topServices?.length ?? 0) - top.length)
          return (
          <li key={s.id}>
            {firstFar > 0 && i === 0 && <h2 className="mb-2 text-base font-semibold">{t('city.near')}</h2>}
            {firstFar > 0 && i === firstFar && s.farInCity && <h2 className="mt-3 mb-2 text-base font-semibold">{t('city.rest', { city: s.farInCity })}</h2>}
            <Link
              data-index={i}
              to={`/salons/${s.id}`}
              className="flex gap-3 rounded-2xl border border-line bg-surface p-3 transition hover:bg-raised"
            >
              <SalonPhoto url={s.photoUrl} name={s.name} />
              <div className="flex min-w-0 flex-1 flex-col justify-center gap-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="line-clamp-2 break-words font-semibold">{s.name}</p>
                  <span className={`shrink-0 text-sm ${s.rating && s.rating.average !== null ? 'font-semibold text-accent' : 'text-muted'}`}>
                    {s.rating ? ratingText(s.rating) : ''}
                  </span>
                </div>
                {/* The area first: a long address is cut at its end */}
                <p className="truncate text-sm text-muted">
                  {s.area}
                  {s.addressLine ? `, ${s.addressLine}` : ''}
                </p>
                {s.load && <BusyLabel load={s.load} now={new Date(s.readAt ?? fallbackNow)} />}
                {deal && (
                  <p>
                    <span className="inline-block rounded-lg px-2 text-xs font-semibold text-accent ring-[1.5px] ring-accent/55 ring-inset">
                      {t('misc.badge', { service: serviceName(deal.name), price: rupees(deal.price.offerPricePaise, deal.price.priceIsFrom), when: offerWhen(s.offer!) })}
                    </span>
                  </p>
                )}
                {top.length > 0 && <p className="line-clamp-2 text-sm">{servicesText(top, count)}</p>}
                <LevelAndKind level={s.level} category={s.category} />
                <p className="text-sm">
                  <span className="text-link">{t('salon.kmAway', { km: s.distanceKm.toFixed(1) })}</span>
                  {openText(s, hhmmIst(s.readAt ?? fallbackNow)) && (
                    <span className={s.openNow ? ' text-good' : ' text-muted'}> · {openText(s, hhmmIst(s.readAt ?? fallbackNow))}</span>
                  )}
                </p>
              </div>
            </Link>
          </li>
          )
        })}
      </ul>
      {looksLikeAService && cityName && !salons.hasNextPage && (
        <p className="flex items-start gap-2 text-sm text-muted">
          <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width={20} height={20} className="mt-0.5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-4-4" />
          </svg>
          <span>{t('city.serviceNear', { city: cityName })}</span>
        </p>
      )}
      {(moreFailed || offlineTap || refreshFailed) && (
        <p role="alert" className="text-sm text-bad">
          {offlineTap
            ? t('salon.offlineShowMore')
            : moreFailed
              ? t('salon.moreFailed')
              : t('salon.refreshListFailed')}
        </p>
      )}
      {salons.hasNextPage && (
        // aria-busy, not disabled: a disabled button would drop the keyboard focus while it loads
        <Button
          variant="secondary"
          aria-busy={salons.isFetchingNextPage}
          onClick={() => {
            if (salons.isFetchingNextPage) return
            if (!navigator.onLine) {
              setOfflineTap(true)
              return
            }
            setOfflineTap(false)
            focusIndex.current = list.length
            void salons.fetchNextPage()
          }}
        >
          {salons.isFetchingNextPage ? t('salon.loadingMore') : t('salon.showMore')}
        </Button>
      )}
    </section>
  )
}

/** "Premium · Unisex" under a salon's name: its level and kind, each only when it has one (older salons have neither yet). */
export function LevelAndKind({ level, category, inline = false }: { level?: string | null; category?: string | null; inline?: boolean }) {
  const t = useT()
  const l = levelWords(level)
  const k = kindWords(category, true)
  if (!l && !k) return null
  const words = (
    <>
      {l && <span className="font-semibold text-link">{t(l)}</span>}
      {l && k && <span className="text-muted"> · </span>}
      {k && <span className="text-muted">{t(k)}</span>}
    </>
  )
  return inline ? <span className="text-sm">{words}</span> : <p className="text-sm">{words}</p>
}

/** Back to all the salons near the point (from a search that found nothing). */
function ClearSearch({ onClear }: { onClear: () => void }) {
  const t = useT()
  return (
    <Button variant="secondary" onClick={onClear}>
      {t('salon.clearSearchButton')}
    </Button>
  )
}

export function SalonPhoto({ url, name, large = false }: { url: string | null; name: string; large?: boolean }) {
  const size = large ? 'h-48 w-full rounded-2xl' : 'h-20 w-20 rounded-xl'
  if (!url) {
    return (
      <div aria-hidden className={`${size} flex shrink-0 items-center justify-center bg-raised text-3xl text-muted`}>
        ✂
      </div>
    )
  }
  return <img src={url} alt={large ? `${name}` : ''} loading="lazy" className={`${size} shrink-0 object-cover`} />
}

/** No salons here (or a point outside India, usually a wrong GPS fix): look near Home, Work or an address instead. */
function AnotherPlace() {
  const t = useT()
  return (
    <Link to="/places" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-action active:bg-action-deep px-5 font-semibold text-action-ink">
      {t('salon.lookNearAnotherPlace')}
    </Link>
  )
}
