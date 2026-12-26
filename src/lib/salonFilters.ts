import type { PriceGroup } from '../api/types'

/**
 * The salon list's filters (GET /salons/list and its count: category=…&womenStaff=true): the kinds the backend knows, each with
 * the key of its words (kind.mens: src/i18n/<lang>/kind.json), and "Women staff" (the salon said a woman can serve you).
 */
export const KINDS = [
  { code: 'MENS_SALON', key: 'mens' },
  { code: 'BEAUTY_PARLOUR', key: 'beauty' },
  { code: 'UNISEX_SALON', key: 'unisex' },
  { code: 'SPA_WELLNESS', key: 'spa' },
  { code: 'OTHER', key: 'other' },
] as const

/** The price tabs, in order, with the key of their words. */
export const GROUPS: ReadonlyArray<{ code: PriceGroup; key: string }> = [
  { code: 'POCKET', key: 'list.tabPocket' },
  { code: 'MID', key: 'list.tabMid' },
  { code: 'HIGHER', key: 'list.tabHigher' },
]
/** A price group's words; null for none, and for one this app doesn't know. */
export const groupWords = (code: string | null | undefined): string | null => GROUPS.find((g) => g.code === code)?.key ?? null

/** What is on: backend codes, in the order of KINDS. */
export interface Filters {
  kinds: string[]
  women: boolean
}

export const NO_FILTERS: Filters = { kinds: [], women: false }

export const filtersOn = (f: Filters): number => f.kinds.length + (f.women ? 1 : 0)

/** Only codes the backend knows, each once and in order (what a tab's storage may hold is never trusted). */
export function tidyFilters(f: Partial<Filters> | null | undefined): Filters {
  const kinds = Array.isArray(f?.kinds) ? f.kinds : []
  return { kinds: KINDS.map((k) => k.code).filter((c) => kinds.includes(c)), women: f?.women === true }
}

/** "&category=A&category=B&womenStaff=true" for the list and the count. */
export function filterParams(f: Filters): string {
  return [...f.kinds.map((c) => `&category=${c}`), ...(f.women ? ['&womenStaff=true'] : [])].join('')
}

/** The keys of the words of what is on, in order. */
export const filterWords = (f: Filters): string[] => [...KINDS.filter((k) => f.kinds.includes(k.code)).map((k) => `kind.${k.key}`), ...(f.women ? ['look.womenStaff'] : [])]

export const kindWords = (code: string | null | undefined, short = false): string | null => {
  const k = KINDS.find((x) => x.code === code)
  return k ? `kind.${k.key}${short ? 'Short' : ''}` : null
}

export function toggle(list: string[], code: string): string[] {
  return list.includes(code) ? list.filter((c) => c !== code) : [...list, code]
}
