import { filterParams, filtersOn, kindWords, levelWords, NO_FILTERS, tidyFilters, toggle } from './salonFilters'

describe('the salon filters', () => {
  it('writes the kinds and levels the backend asks for, in a fixed order', () => {
    expect(filterParams(NO_FILTERS)).toBe('')
    expect(filterParams({ kinds: ['UNISEX_SALON', 'MENS_SALON'], levels: ['PREMIUM'] })).toBe('&category=UNISEX_SALON&category=MENS_SALON&level=PREMIUM')
  })

  it('keeps only codes the backend knows, each once, in the order of the sheet; storage is never trusted', () => {
    expect(tidyFilters({ kinds: ['UNISEX_SALON', 'NOPE', 'MENS_SALON', 'MENS_SALON'], levels: ['BIG_BRAND', 'x'] })).toEqual({ kinds: ['MENS_SALON', 'UNISEX_SALON'], levels: ['BIG_BRAND'] })
    expect(tidyFilters(null)).toEqual(NO_FILTERS)
    expect(tidyFilters({ kinds: 'MENS_SALON' as unknown as string[] })).toEqual(NO_FILTERS)
  })

  it('counts what is on, toggles a code and names the words of each', () => {
    expect(filtersOn({ kinds: ['OTHER'], levels: ['PREMIUM', 'CITY_BRAND'] })).toBe(3)
    expect(toggle(['A'], 'B')).toEqual(['A', 'B'])
    expect(toggle(['A', 'B'], 'A')).toEqual(['B'])
    expect(kindWords('SPA_WELLNESS')).toBe('kind.spa')
    expect(kindWords('SPA_WELLNESS', true)).toBe('kind.spaShort')
    expect(levelWords('NEIGHBOURHOOD')).toBe('level.local')
    expect(kindWords(null)).toBeNull()
    expect(levelWords('SOMETHING')).toBeNull()
  })
})
