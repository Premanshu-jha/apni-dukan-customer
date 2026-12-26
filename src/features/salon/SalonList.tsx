import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { cardsOf, dropLaterPages, isLimited, useCityList, useLoadedCards, waitsForLimit, type CityAsk, type ListedCard } from '../../api/cityList'
import { serverText } from '../../api/errors'
import type { PriceGroup, SalonListPage, SearchKind } from '../../api/types'
import { LineIcon } from '../../components/LineIcon'
import { Note } from '../../components/look'
import { ErrorState } from '../../components/ui'
import { useT } from '../../i18n'
import { timeIst } from '../../lib/ist'
import { NO_FILTERS, filtersOn } from '../../lib/salonFilters'
import { SEARCH_CHIPS, SEARCH_DEBOUNCE_MS, namesService, searchQuery, tidySearch } from '../../lib/salonSearch'
import { useOnline } from '../../lib/useOnline'
import { useSalonSearch } from '../../store/salonSearch'
import { Hint } from '../guide/Hint'
import { FilterChips, FilterSheet } from './FilterSheet'
import { AskAdd, FirstFailed, MoreFailed, NoneFound, TopLine } from './ListStates'
import { PriceTabs } from './PriceTabs'
import { GreyCard, SalonCard } from './SalonCard'
import { SalonSearchBox } from './SalonSearchBox'
import { backToCard, rememberCard, startingPoint } from './place'

/** What the list is searching for: q as sent (searchQuery; '' for all salons) and the words as the customer typed them. */
interface Search {
  q: string
  shown: string
}

/**
 * Every salon of the city, nearest first, with the search box above them. The typed text, the filters and the open tab are
 * kept in useSalonSearch (so they are still there coming back from a salon, or after picking another place); the list follows
 * the words after a pause in typing (SEARCH_DEBOUNCE_MS), at once for the keyboard's Search key, a chip, or clearing.
 */
export function SalonList({ lat, lng, under }: { lat: number; lng: number; /** Between the search and the salons; steps aside while searching */ under?: ReactNode }) {
  const t = useT()
  const { text: typed, chip, filters, tab, setText, clear, setFilters } = useSalonSearch()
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
  // The same search typed differently ("Facial " and "facial"): only the words follow, no new request
  const current: Search = wantedQ === search.q && wantedQ !== '' ? { q: search.q, shown: wantedShown } : search
  const clearSearch = () => {
    clear()
    setSearch({ q: '', shown: '' })
  }
  // A chip, or words of our service list, is a service; for any other words the backend knows whether a salon is called so
  const kind: SearchKind | null = current.q && (tappedChip !== null || namesService(current.shown)) ? 'SERVICE' : null
  const ask: CityAsk = { ...startingPoint({ lat, lng }), q: current.q, kind, group: tab, filters }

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
        ask={ask}
        onApply={(f) => {
          setFilters(f)
          setFiltering(false)
        }}
        onClose={() => setFiltering(false)}
      />
      {under && <div className={wantedShown !== '' || filtersOn(filters) > 0 ? 'hidden' : 'empty:hidden'}>{under}</div>}
      {/* Keyed on the search: a new one starts afresh */}
      <SalonResults
        key={current.q}
        ask={ask}
        shown={current.shown}
        searching={wantedShown !== '' || filtersOn(filters) > 0}
        onClearSearch={clearSearch}
        onClearFilters={() => setFilters(NO_FILTERS)}
      />
    </>
  )
}

/** The next salons are read when this many cards are left below. */
const CARDS_LEFT = 10
/** Coming back after longer than this, "These salons are from …" offers Refresh. Nothing moves by itself. */
const OLD_AFTER_MS = 5 * 60_000
/** The bars over the list when it is scrolled: the top bar and the tabs. */
const TOP_BARS_PX = 116

/**
 * Which request is on the screen. A tab tapped on a search's results: by name the backend always opens where the salons are, so
 * the tab picks from what was found (`pick`); by service the tab is asked for, as without a search.
 */
function useShownList(ask: CityAsk) {
  const searchTab = useSalonSearch((s) => s.searchTab)
  const first = useCityList(ask)
  const tapped = ask.q !== '' && searchTab !== undefined && first.data !== undefined
  const byName = first.data?.pages[0].matchedBy === 'NAME'
  const other: CityAsk = { ...ask, group: searchTab ?? null }
  const second = useCityList(other, tapped && !byName)
  return {
    list: tapped && !byName ? second : first,
    asked: tapped && !byName ? other : ask,
    pick: tapped && byName ? { group: searchTab ?? null } : null,
  }
}

function SalonResults({ ask, shown, searching, onClearSearch, onClearFilters }: {
  ask: CityAsk
  /** The words searched for, as typed */
  shown: string
  searching: boolean
  onClearSearch: () => void
  onClearFilters: () => void
}) {
  const t = useT()
  const qc = useQueryClient()
  const online = useOnline()
  const { q, filters } = ask
  const setTab = useSalonSearch((s) => s.setTab)
  const setSearchTab = useSalonSearch((s) => s.setSearchTab)
  const { list, asked, pick } = useShownList(ask)
  const early = useLoadedCards(asked)
  const page = list.data?.pages[0]
  const all = page ? cardsOf(list.data) : early
  const cards = pick?.group ? all.filter((c) => c.salon.priceGroup === pick.group) : all
  const tabs = useTabs(ask, page)
  const group = pick ? pick.group : page ? page.shownGroup : asked.group
  const readAt = page?.readAt ?? null
  const old = useOld(readAt)
  const section = useRef<HTMLElement>(null)

  // The tab kept from before isn't one of this city's: All
  const noSuchTab = page?.tabs != null && ask.group !== null && !page.tabs.includes(ask.group)
  useEffect(() => {
    if (noSuchTab) setTab(null)
  }, [noSuchTab, setTab])
  // Back from a salon: the same card, where it was on the screen
  const hasCards = page !== undefined && cards.length > 0
  useLayoutEffect(() => {
    if (hasCards) backToCard()
  }, [hasCards])

  const { fetchNextPage, hasNextPage, isFetchingNextPage, isFetchNextPageError } = list
  const nearEnd = useNearEnd(hasNextPage && !isFetchingNextPage && !isFetchNextPageError && online, cards.length, () => void fetchNextPage())

  // The list from its first salon, when it was scrolled past that
  const toTop = () => {
    const above = section.current ? section.current.getBoundingClientRect().top - TOP_BARS_PX : 0
    if (above < 0) window.scrollBy(0, above)
  }
  const openTab = (g: PriceGroup | null) => {
    toTop()
    if (g === group) return
    if (q) setSearchTab(g)
    else setTab(g)
  }
  const refresh = () => {
    if (!navigator.onLine) return
    dropLaterPages(qc, asked)
    toTop()
    void list.refetch()
  }

  const withTabs = tabs.length > 0
  const frame = (content: ReactNode) => (
    <>
      {!searching && hasCards && <Hint name="hint.list">{t('list.hint')}</Hint>}
      {withTabs && <PriceTabs on={group} tabs={tabs} onTab={openTab} />}
      <section
        ref={section}
        id="salon-list"
        role={withTabs ? 'tabpanel' : undefined}
        aria-label={q ? t('salon.searchResultsLabel', { q: shown }) : t('salon.salonsNearYou')}
        className="flex flex-col gap-3"
      >
        {content}
      </section>
    </>
  )
  const card = (c: ListedCard, i: number) => (
    <li key={c.salon.id} ref={i === Math.max(0, cards.length - CARDS_LEFT) ? nearEnd : undefined}>
      <SalonCard salon={c.salon} readAt={c.readAt} index={i} byService={page?.matchedBy === 'SERVICE'} onOpen={() => rememberCard(c.salon.id)} />
    </li>
  )

  // ---------- not read yet ----------
  if (!page || noSuchTab) {
    const refused = list.isError || (list.isPending && list.fetchStatus === 'paused')
    const again = () => void list.refetch()
    if (cards.length > 0 && !noSuchTab) {
      // The salons of this tab that All had brought, at once; the rest is on its way, or says why not
      return frame(
        <>
          <p className="text-sm text-muted">{t('list.notQuality')}</p>
          <ul className="flex flex-col gap-3">
            {cards.map(card)}
            {!refused && (
              <li>
                <GreyCard />
              </li>
            )}
          </ul>
          {refused && <MoreFailed error={list.error} onRetry={again} />}
        </>,
      )
    }
    // Past a limit: tried once more by itself after Retry-After, the words stay typed
    if (list.isPending && isLimited(list.failureReason) && waitsForLimit(list.failureReason)) {
      return frame(<ErrorState message={q ? t('salon.searchLimitedWaiting') : serverText(list.failureReason.message)} />)
    }
    if (refused) return frame(<FirstFailed error={list.error} searching={q !== ''} onRetry={again} onClearSearch={onClearSearch} />)
    return frame(
      <>
        <p role="status" className="text-sm text-muted">
          {t('list.loading')}
        </p>
        <ul className="flex flex-col gap-3">
          {[0, 1, 2, 3].map((i) => (
            <li key={i}>
              <GreyCard />
            </li>
          ))}
        </ul>
      </>,
    )
  }

  // ---------- read ----------
  const time = timeIst(new Date(page.readAt).toISOString())
  const notes = (
    <>
      {!online ? (
        <Note icon="wifi" tone="warn">
          {t('list.offline', { time })}
        </Note>
      ) : old && !list.isFetching ? (
        <Note
          icon="clock"
          act={
            <button type="button" onClick={refresh} className="min-h-11 shrink-0 px-1 font-semibold text-link">
              {t('list.refresh')}
            </button>
          }
        >
          {t('list.stale', { time })}
        </Note>
      ) : null}
      {list.isRefetchError && !isFetchNextPageError && (
        <p role="alert" className="text-sm text-bad">
          {t('salon.refreshListFailed')}
        </p>
      )}
    </>
  )
  if (cards.length === 0 && !hasNextPage) {
    return frame(
      <>
        {notes}
        <NoneFound
          page={page}
          ask={asked}
          shown={shown}
          picked={pick !== null}
          total={all.length}
          onAll={() => openTab(null)}
          onClearSearch={onClearSearch}
          onClearFilters={onClearFilters}
        />
      </>,
    )
  }
  const plain = !q && filtersOn(filters) === 0
  return frame(
    <>
      <TopLine page={page} group={group} plain={plain} moved={pick === null} ask={ask} />
      {notes}
      <p aria-live="polite" className="sr-only">
        {t('salon.salonsShown', { count: cards.length })}
      </p>
      <ul className="flex flex-col gap-3">
        {cards.map(card)}
        {isFetchingNextPage && (
          <li>
            <GreyCard />
          </li>
        )}
      </ul>
      {isFetchNextPageError ? (
        <MoreFailed error={list.error} onRetry={() => void fetchNextPage()} />
      ) : hasNextPage && !online ? (
        <MoreFailed error={null} onRetry={() => navigator.onLine && void fetchNextPage()} />
      ) : null}
      {!hasNextPage && plain && page.scope === 'CITY' && (
        <>
          {group === null && page.cityTotal === null && page.city && (
            <p className="flex items-center justify-center gap-2 pt-2 text-center text-sm text-muted">
              <LineIcon name="check" size={18} />
              {t('list.end', { city: page.city })}
            </p>
          )}
          <AskAdd ask={ask} />
        </>
      )}
    </>,
  )
}

/** The tabs of the first page; while another list is read near the same point, the ones shown before stay. */
function useTabs(ask: CityAsk, page: SalonListPage | undefined): PriceGroup[] {
  const at = `${ask.lat},${ask.lng}`
  const [kept, setKept] = useState<{ at: string; tabs: PriceGroup[] } | null>(null)
  const now = page?.tabs ?? null
  useEffect(() => {
    if (now) setKept({ at, tabs: now })
  }, [at, now])
  const loaded = useLoadedTabs(ask)
  return now ?? (kept?.at === at ? kept.tabs : loaded)
}

/** As All has them, when this list has only just been opened (a new search starts afresh). */
function useLoadedTabs(ask: CityAsk): PriceGroup[] {
  const plain: CityAsk = { ...ask, q: '', kind: null, group: null, filters: NO_FILTERS }
  return useCityList(plain, false).data?.pages[0].tabs ?? []
}

/** Read over 5 minutes ago when they came back to it (to the app, or to Home); while they stay on it, nothing is said. */
function useOld(readAt: number | null): boolean {
  const [old, setOld] = useState(false)
  useEffect(() => {
    if (readAt === null) return
    const look = () => {
      if (document.visibilityState === 'visible') setOld(Date.now() - readAt > OLD_AFTER_MS)
    }
    look()
    document.addEventListener('visibilitychange', look)
    window.addEventListener('focus', look)
    return () => {
      document.removeEventListener('visibilitychange', look)
      window.removeEventListener('focus', look)
    }
  }, [readAt])
  return old
}

/** Calls `reached` once the card given the ref is on the screen, or above it (a fast scroll can jump past it). */
function useNearEnd(on: boolean, cards: number, reached: () => void) {
  const [card, setCard] = useState<HTMLElement | null>(null)
  const act = useRef(reached)
  useEffect(() => {
    act.current = reached
  })
  useEffect(() => {
    if (!on) return
    // None to wait for (the tab picked has none among what was read so far): read on
    if (cards === 0) {
      act.current()
      return
    }
    if (!card) return
    const eye = new IntersectionObserver((seen) => {
      if (seen.some((e) => e.isIntersecting)) act.current()
    }, { rootMargin: '1000000px 0px 0px 0px' })
    eye.observe(card)
    return () => eye.disconnect()
  }, [on, cards, card])
  return setCard
}
