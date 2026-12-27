import { filterParams, filterWords, filtersOn, groupWords, kindWords, NO_FILTERS, tidyFilters, toggle } from './salonFilters'

describe('the salon filters', () => {
  it('writes the kinds and "women staff" as the backend asks for them', () => {
    expect(filterParams(NO_FILTERS)).toBe('')
    expect(filterParams({ kinds: ['MENS_SALON', 'UNISEX_SALON'], women: true })).toBe('&category=MENS_SALON&category=UNISEX_SALON&womenStaff=true')
  })

  it('keeps only codes the backend knows, each once, in the order of the sheet; storage is never trusted', () => {
    expect(tidyFilters({ kinds: ['UNISEX_SALON', 'NOPE', 'MENS_SALON', 'MENS_SALON'], women: true })).toEqual({ kinds: ['MENS_SALON', 'UNISEX_SALON'], women: true })
    expect(tidyFilters(null)).toEqual(NO_FILTERS)
    expect(tidyFilters({ kinds: 'MENS_SALON' as unknown as string[], women: 'yes' as unknown as boolean })).toEqual(NO_FILTERS)
    // Kept by the app before the levels went
    expect(tidyFilters({ kinds: ['OTHER'], levels: ['PREMIUM'] } as never)).toEqual({ kinds: ['OTHER'], women: false })
  })

  it('counts what is on, toggles a code and names the words of each', () => {
    expect(filtersOn({ kinds: ['OTHER', 'SPA_WELLNESS'], women: true })).toBe(3)
    expect(filterWords({ kinds: ['SPA_WELLNESS'], women: true })).toEqual(['kind.spa', 'look.womenStaff'])
    expect(toggle(['A'], 'B')).toEqual(['A', 'B'])
    expect(toggle(['A', 'B'], 'A')).toEqual(['B'])
    expect(kindWords('SPA_WELLNESS', true)).toBe('kind.spaShort')
    expect(kindWords(null)).toBeNull()
    expect(groupWords('MID')).toBe('list.tabMid')
    expect(groupWords('LUXURY')).toBeNull()
    expect(groupWords(null)).toBeNull()
  })
})
