import { create } from 'zustand'
import type { PriceGroup } from '../api/types'
import { GROUPS, NO_FILTERS, filtersOn, tidyFilters, type Filters } from '../lib/salonFilters'
import { useSession } from './session'

/** What is typed in the salon list's search box, kept in this tab only (sessionStorage). */
export const SALON_SEARCH_KEY = 'ad.salonSearch'
/** The chip tapped, as its English word (SEARCH_CHIPS' q), kept with the text in this tab. */
export const SALON_SEARCH_CHIP_KEY = 'ad.salonSearchChip'
/** The filters on (kinds, women staff), kept in this tab only, so they are still on coming back from a salon. */
export const SALON_FILTERS_KEY = 'ad.salonFilters'
/** The price tab open, kept in this tab only, so it is still open on coming back from a salon. */
export const SALON_TAB_KEY = 'ad.salonTab'

function readFilters(): Filters {
  try {
    return tidyFilters(JSON.parse(window.sessionStorage.getItem(SALON_FILTERS_KEY) ?? 'null') as Partial<Filters> | null)
  } catch {
    return NO_FILTERS
  }
}

function writeFilters(f: Filters): void {
  try {
    if (filtersOn(f) > 0) window.sessionStorage.setItem(SALON_FILTERS_KEY, JSON.stringify(f))
    else window.sessionStorage.removeItem(SALON_FILTERS_KEY)
  } catch {
    /* storage blocked: they live only while the app is open */
  }
}

function read(key: string): string {
  try {
    return window.sessionStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}

function write(key: string, text: string): void {
  try {
    if (text) window.sessionStorage.setItem(key, text)
    else window.sessionStorage.removeItem(key)
  } catch {
    /* storage blocked: the text lives only while the app is open */
  }
}

const readTab = (): PriceGroup | null => GROUPS.find((g) => g.code === read(SALON_TAB_KEY))?.code ?? null

interface SalonSearchState {
  text: string
  /**
   * The chip tapped (its English word), null once the person types: its label in the box may be in another language
   * by now (tapped in Hindi, then the app switched to English), so the chip, not the words, says what is searched.
   */
  chip: string | null
  filters: Filters
  /** The price tab the person is on; null: All. A search that moves elsewhere leaves it, so clearing it comes back here. */
  tab: PriceGroup | null
  /** A tab tapped during this search; undefined: none yet. */
  searchTab: PriceGroup | null | undefined
  setTab: (tab: PriceGroup | null) => void
  /** Taps a tab on the results of a search: forgotten with the search. */
  setSearchTab: (tab: PriceGroup | null) => void
  setText: (text: string, chip?: string | null) => void
  /** Clears the words (the filters stay: they are cleared on their own). */
  clear: () => void
  setFilters: (filters: Filters) => void
  /** A sign-out: the words, the filters and the tab (a shared phone). */
  reset: () => void
}

/**
 * The search box's text. Kept here rather than in the screen, so it is still there after opening a salon and coming
 * back (the phone's Back or the page's back arrow, which opens Home afresh), after a reload, and when the customer
 * picks another place (the same words are searched near the new one). Not kept across tabs or sign-ins.
 */
export const useSalonSearch = create<SalonSearchState>((set) => ({
  text: read(SALON_SEARCH_KEY),
  chip: read(SALON_SEARCH_CHIP_KEY) || null,
  filters: readFilters(),
  tab: readTab(),
  searchTab: undefined,
  setTab: (tab) => {
    write(SALON_TAB_KEY, tab ?? '')
    set({ tab, searchTab: undefined })
  },
  setSearchTab: (searchTab) => set({ searchTab }),
  setFilters: (filters) => {
    const tidy = tidyFilters(filters)
    writeFilters(tidy)
    set({ filters: tidy })
  },
  setText: (text, chip = null) => {
    write(SALON_SEARCH_KEY, text)
    write(SALON_SEARCH_CHIP_KEY, chip ?? '')
    set({ text, chip, searchTab: undefined })
  },
  reset: () => {
    write(SALON_SEARCH_KEY, '')
    write(SALON_SEARCH_CHIP_KEY, '')
    write(SALON_TAB_KEY, '')
    writeFilters(NO_FILTERS)
    set({ text: '', chip: null, filters: NO_FILTERS, tab: null, searchTab: undefined })
  },
  clear: () => {
    write(SALON_SEARCH_KEY, '')
    write(SALON_SEARCH_CHIP_KEY, '')
    set({ text: '', chip: null, searchTab: undefined })
  },
}))

// A shared phone: the next person to sign in mustn't see what this one searched for. Any change to signed out (a
// sign-out, another tab's, the backend ending the session, also a session refused at start-up, which goes from
// 'starting' straight to signed out); main.tsx's whenSessionEnds clears it too
useSession.subscribe((now, before) => {
  if (now.status === 'signedOut' && before.status !== 'signedOut') {
    useSalonSearch.getState().reset()
  }
})
