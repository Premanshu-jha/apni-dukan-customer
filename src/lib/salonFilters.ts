/**
 * The salon list's filters (GET /salons?category=…&level=…, and /salons/count): the kinds and levels the backend knows,
 * each with the key of its words (kind.mens, level.local: src/i18n/<lang>/kind.json and level.json).
 */
export const KINDS = [
  { code: 'MENS_SALON', key: 'mens' },
  { code: 'BEAUTY_PARLOUR', key: 'beauty' },
  { code: 'UNISEX_SALON', key: 'unisex' },
  { code: 'SPA_WELLNESS', key: 'spa' },
  { code: 'OTHER', key: 'other' },
] as const

export const LEVELS = [
  { code: 'NEIGHBOURHOOD', key: 'local' },
  { code: 'PREMIUM', key: 'premium' },
  { code: 'CITY_BRAND', key: 'city' },
  { code: 'BIG_BRAND', key: 'big' },
] as const

/** What is on: backend codes, in the order of KINDS and LEVELS. */
export interface Filters {
  kinds: string[]
  levels: string[]
}

export const NO_FILTERS: Filters = { kinds: [], levels: [] }

export const filtersOn = (f: Filters): number => f.kinds.length + f.levels.length

/** Only codes the backend knows, each once and in order (what a tab's storage may hold is never trusted). */
export function tidyFilters(f: Partial<Filters> | null | undefined): Filters {
  const kinds = Array.isArray(f?.kinds) ? f.kinds : []
  const levels = Array.isArray(f?.levels) ? f.levels : []
  return {
    kinds: KINDS.map((k) => k.code).filter((c) => kinds.includes(c)),
    levels: LEVELS.map((l) => l.code).filter((c) => levels.includes(c)),
  }
}

/** "&category=A&category=B&level=C" for the list and the count. */
export function filterParams(f: Filters): string {
  return [...f.kinds.map((c) => `&category=${c}`), ...f.levels.map((c) => `&level=${c}`)].join('')
}

export const kindWords = (code: string | null | undefined, short = false): string | null => {
  const k = KINDS.find((x) => x.code === code)
  return k ? `kind.${k.key}${short ? 'Short' : ''}` : null
}
export const levelWords = (code: string | null | undefined): string | null => {
  const l = LEVELS.find((x) => x.code === code)
  return l ? `level.${l.key}` : null
}

export function toggle(list: string[], code: string): string[] {
  return list.includes(code) ? list.filter((c) => c !== code) : [...list, code]
}
