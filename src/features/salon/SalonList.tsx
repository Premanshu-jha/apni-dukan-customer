import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router'
import { cardsOf, dropLaterPages, isLimited, useCityList, useLoadedCards, waitsForLimit, type CityAsk, type ListedCard } from '../../api/cityList'
import { serverText } from '../../api/errors'
import type { PriceGroup, SalonListPage, SearchKind } from '../../api/types'
import { LineIcon } from '../../components/LineIcon'
import { ShapesSwap } from '../../components/motion/ShapesSwap'
import { ErrorState } from '../../components/ui'
import { useT } from '../../i18n'
import { farAway } from '../../lib/salonCard'
import { NO_FILTERS, filtersOn } from '../../lib/salonFilters'
import { SEARCH_CHIPS, SEARCH_DEBOUNCE_MS, namesService, searchQuery, tidySearch } from '../../lib/salonSearch'
import { storage } from '../../lib/storage'
import { useOld } from '../../lib/useOld'
import { useOnline } from '../../lib/useOnline'
import { useSalonSearch } from '../../store/salonSearch'
import { Hint } from '../guide/Hint'
import { useNeverBooked } from '../guide/HomeGuide'
import { useBannerShown } from '../home/BannerStack'
import { FilterChips, FilterSheet } from './FilterSheet'
import { AskAdd, FirstFailed, MoreFailed, NoneFound, ReadAtNote, TopLine } from './ListStates'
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
export function SalonList({ lat, lng, under, accuracy = 0 }: { lat: number; lng: number; /** How many metres off that point may be (a saved place's pin: 0) */ accuracy?: number; /** Between the search and the salons; steps aside while searching */ under?: ReactNode }) {
  const t = useT()
  const { text: typed, chip, filters, tab, setText, clear, reset, setFilters } = useSalonSearch()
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
  useBackClears(wantedShown !== '' || filtersOn(filters) > 0 || tab !== null, () => {
    reset()
    setSearch({ q: '', shown: '' })
  })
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
        accuracy={accuracy}
        searching={wantedShown !== '' || filtersOn(filters) > 0}
        onClearSearch={clearSearch}
        onClearFilters={() => setFilters(NO_FILTERS)}
      />
    </>
  )
}

/**
 * With words, a tab or a filter on, the phone's Back first clears them and the next one leaves (C1). `on` puts one more step in the
 * history over Home; Back from it is what clears. Cleared by hand, that step is taken off again.
 */
function useBackClears(on: boolean, clearAll: () => void) {
  const { pathname, search, state } = useLocation()
  const how = useNavigationType()
  const navigate = useNavigate()
  const over = (state as { searching?: boolean } | null)?.searching === true
  const was = useRef(over)
  const takingOff = useRef(false)
  // The step is asked for and not yet told of (quick typing: on, off and on again): it isn't put a second time
  const putting = useRef(false)
  const clear = useRef(clearAll)
  useEffect(() => {
    clear.current = clearAll
  })
  useEffect(() => {
    const before = was.current
    was.current = over
    if (over) putting.current = false
    if (before && !over && how === 'POP') {
      const byHand = takingOff.current
      takingOff.current = false
      if (!byHand) {
        window.history.scrollRestoration = 'auto'
        clear.current()
        return
      }
    }
    if (takingOff.current) return
    if (on && !over) {
      if (putting.current) return
      putting.current = true
      // Coming back to the step under it must not scroll the page to where it was then: the box stays under the thumb (Home)
      window.history.scrollRestoration = 'manual'
      void navigate({ pathname, search }, { state: { ...(state as object | null), searching: true } })
      return
    }
    window.history.scrollRestoration = 'auto'
    if (!on && over) {
      takingOff.current = true
      void navigate(-1)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only these two decide; the address and its state are read as they are
  }, [on, over])
}

/** Kept on the phone: whether the city's list had price tabs when it was last read. */
const TABS_SEEN = 'ad.tabs'

/** The next salons are read when this many cards are left below. */
const CARDS_LEFT = 10
/** The bars over the list when it is scrolled: the top bar and the tabs. */
const TOP_BARS_PX = 116

/**
 * Which request is on the screen. A tab tapped on a search's results is asked for as it is (`stay`): by itself a search by name
 * opens where the salons are.
 */
function useShownList(ask: CityAsk) {
  const searchTab = useSalonSearch((s) => s.searchTab)
  const first = useCityList(ask)
  const tapped = ask.q !== '' && searchTab !== undefined && first.data !== undefined
  const other: CityAsk = { ...ask, group: searchTab ?? null, stay: true }
  const second = useCityList(other, tapped)
  return { list: tapped ? second : first, asked: tapped ? other : ask, tapped }
}

function SalonResults({ ask, shown, accuracy, searching, onClearSearch, onClearFilters }: {
  ask: CityAsk
  /** The words searched for, as typed */
  shown: string
  accuracy: number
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
  const { list, asked, tapped } = useShownList(ask)
  const early = useLoadedCards(asked)
  const page = list.data?.pages[0]
  const cards = page ? cardsOf(list.data) : early
  const tabs = useTabs(ask, page)
  const group = page ? page.shownGroup : asked.group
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
  const nearEnd = useNearEnd(hasNextPage && !isFetchingNextPage && !isFetchNextPageError && online, () => void fetchNextPage())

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
  // Grey words in the tabs' place, unless the list last read had none: then nothing would come there, and the cards would jump up
  const [tabsExpected] = useState(() => storage.get(TABS_SEEN) !== 'no')
  const answered = page?.tabs != null && !q
  useEffect(() => {
    if (answered) storage.set(TABS_SEEN, withTabs ? 'yes' : 'no')
  }, [answered, withTabs])
  // The first-time line: for somebody who never booked, and not on top of another note
  const banner = useBannerShown()
  const firstTime = useNeverBooked()
  // `shapes`: the salons are read for the first time, and grey cards stand in their place
  const frame = (content: ReactNode, shapes?: ReactNode) => (
    <>
      {!searching && hasCards && firstTime && !banner && <Hint name="hint.list">{t('list.hint')}</Hint>}
      {(withTabs || (shapes && tabsExpected)) && <PriceTabs loading={!withTabs} on={group} tabs={tabs} onTab={openTab} />}
      <section
        ref={section}
        id="salon-list"
        role={withTabs ? 'tabpanel' : undefined}
        aria-label={q ? t('salon.searchResultsLabel', { q: shown }) : t('salon.salonsNearYou')}
      >
        <ShapesSwap loading={shapes !== undefined} shapes={shapes} className="flex flex-col gap-3">
          {content}
        </ShapesSwap>
      </section>
    </>
  )
  const card = (c: ListedCard, i: number) => (
    <li key={c.salon.id} ref={i === Math.max(0, cards.length - CARDS_LEFT) ? nearEnd : undefined}>
      <SalonCard salon={c.salon} readAt={c.readAt} index={i} byService={page?.matchedBy === 'SERVICE'} onOpen={rememberCard} />
    </li>
  )

  // ---------- not read yet ----------
  if (!page || noSuchTab) {
    const refused = list.isError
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
      null,
      <>
        <p role="status" data-words className="text-sm text-muted">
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
  const notes = (
    <>
      <ReadAtNote readAt={page.readAt} online={online} old={old && !list.isFetching} onRefresh={refresh} />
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
          onAll={() => openTab(null)}
          onClearSearch={onClearSearch}
          onClearFilters={onClearFilters}
        />
      </>,
    )
  }
  const plain = !q && filtersOn(filters) === 0
  // Fewer than ten in the city: those listed from just over its border are said too, so the sentence and the cards agree
  const outside = page.cityTotal === null ? 0 : hasNextPage ? null : Math.max(0, cards.length - page.cityTotal)
  // Of all salons only: with words, a filter or a tab the first card is the nearest of those
  const farKm = plain && group === null ? farAway(cards[0].salon.distanceMetres, accuracy) : null
  return frame(
    <>
      <TopLine farKm={farKm} page={page} group={group} plain={plain} moved={!tapped} ask={ask} outside={outside} />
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
          {farKm === null && <AskAdd ask={ask} />}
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

/** Calls `reached` once the card given the ref is on the screen, or above it (a fast scroll can jump past it). */
function useNearEnd(on: boolean, reached: () => void) {
  const [card, setCard] = useState<HTMLElement | null>(null)
  const act = useRef(reached)
  useEffect(() => {
    act.current = reached
  })
  useEffect(() => {
    if (!on) return
    if (!card) return
    const eye = new IntersectionObserver((seen) => {
      if (seen.some((e) => e.isIntersecting)) act.current()
    }, { rootMargin: '1000000px 0px 0px 0px' })
    eye.observe(card)
    return () => eye.disconnect()
  }, [on, card])
  return setCard
}
