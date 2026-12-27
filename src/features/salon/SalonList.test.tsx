import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, configure, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { api } from '../../api/client'
import { useSalonSearch } from '../../store/salonSearch'
import { setLanguage } from '../../i18n'
import { pillOf } from '../../lib/salonCard'
import { SalonList } from './SalonList'

vi.mock('../../api/client', () => ({ api: vi.fn() }))
// Asked once each time a card is drawn
vi.mock('../../lib/salonCard', async (real) => {
  const all = await real<typeof import('../../lib/salonCard')>()
  return { ...all, pillOf: vi.fn(all.pillOf) }
})
// The list waits 300 ms after typing: give a busy test machine room beyond the default 1 s
configure({ asyncUtilTimeout: 4000 })
const mocked = vi.mocked(api)

const salon = (id: string, name: string) => ({
  id, name, addressLine: 'Shop 1', area: 'Kondapur', city: 'Hyderabad', distanceKm: 0.4, distanceMetres: 400, photoUrl: null, photoSmallUrl: null,
  rating: { count: 0, average: null, tags: [] }, prices: [], serviceCount: 0, today: null, openNow: null, closedToday: false,
  offer: null, offerFreeToday: null, load: null, category: null, priceGroup: null, brand: null, knownFor: [],
})

/** Answers the list: every salon without q; with q, those whose name has it ("facial" finds "Facial Point"). */
function answer(all = [salon('a', 'Raju Hair'), salon('b', 'Facial Point')]) {
  mocked.mockImplementation((_method: string, path: string) => {
    const q = new URL(path, 'http://x').searchParams.get('q')
    const salons = q ? all.filter((s) => s.name.toLowerCase().includes(q.toLowerCase())) : all
    return Promise.resolve({ salons, next: null, city: 'Hyderabad', scope: 'CITY', cityTotal: all.length, tabs: [], shownGroup: null, foundIn: null, matchedBy: q && salons.length ? 'NAME' : null, filtersIgnored: false, allCount: null }) as never
  })
}

const asked = () => mocked.mock.calls.filter((c) => c[1].startsWith('/api/v1/salons/list?')).map((c) => new URL(c[1], 'http://x').searchParams)
const searched = () => asked().map((p) => p.get('q'))
const card = (name: RegExp) => screen.findByRole('link', { name })

function show() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <SalonList lat={17.466} lng={78.365} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('the salon list search', () => {
  beforeEach(() => {
    mocked.mockReset()
    useSalonSearch.getState().reset()
    // jsdom has none: nothing here is longer than a page
    vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
  })

  it('waits for a pause in typing, then asks once with the whole word and shows the matches', async () => {
    answer()
    show()
    expect(await screen.findByText('All 2 salons you can book right now in Hyderabad')).toBeInTheDocument()
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search salons' }), 'facial')
    await waitFor(() => expect(screen.queryByRole('link', { name: /Raju Hair/ })).not.toBeInTheDocument())
    expect(await card(/Facial Point/)).toBeInTheDocument()
    expect(searched()).toEqual([null, 'facial'])   // not one request per letter
  })

  it('one letter asks nothing and says to type more; clearing shows all salons again at once', async () => {
    answer()
    show()
    const box = await screen.findByRole('searchbox', { name: 'Search salons' })
    await userEvent.type(box, 'f')
    expect(screen.getByText('Type at least 2 letters to search')).toBeInTheDocument()
    await userEvent.type(box, 'acial')
    await waitFor(() => expect(searched()).toContain('facial'))
    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(box).toHaveValue('')
    expect(box).toHaveFocus()
    expect(await card(/Raju Hair/)).toBeInTheDocument()
    expect(searched().filter((q) => q === 'f')).toEqual([])
  })

  it('a chip says it is a service and searches at once for its word; tapping it again goes back to all', async () => {
    answer([salon('a', 'Raju Hair'), salon('b', 'Beard Bros')])
    show()
    await card(/Raju Hair/)
    const chip = screen.getByRole('button', { name: 'Beard' })
    await userEvent.click(chip)
    expect(chip).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('searchbox')).toHaveValue('Beard')
    await waitFor(() => expect(asked().at(-1)?.get('qKind')).toBe('SERVICE'))
    expect(searched()).toContain('beard')
    await userEvent.click(chip)
    expect(await card(/Raju Hair/)).toBeInTheDocument()
    expect(screen.getByRole('searchbox')).toHaveValue('')
  })

  it('other words are left to the backend: a name or a service', async () => {
    answer()
    show()
    await userEvent.type(await screen.findByRole('searchbox'), 'raju{Enter}')
    await waitFor(() => expect(asked().at(-1)?.get('q')).toBe('raju'))
    expect(asked().at(-1)?.has('qKind')).toBe(false)
  })

  it('nothing found: says so for a service or a name, with the way on', async () => {
    answer()
    show()
    await userEvent.type(await screen.findByRole('searchbox'), 'pedicure{Enter}')
    expect(await screen.findByText('No salon you can book right now in Hyderabad offers ‘pedicure’.')).toBeInTheDocument()
    await userEvent.clear(screen.getByRole('searchbox'))
    await userEvent.type(screen.getByRole('searchbox'), 'zzyzx{Enter}')
    expect(await screen.findByText('No salon named ‘zzyzx’ in Hyderabad that you can book right now')).toBeInTheDocument()
    const help = screen.getByRole('link', { name: 'Ask us to add this salon' })
    expect(decodeURIComponent(help.getAttribute('href')!.replace(/\+/g, ' '))).toContain('I searched for: zzyzx')
  })

  it('words typed before are searched at once when the list opens again (back from a salon)', async () => {
    answer()
    useSalonSearch.getState().setText('facial')
    show()
    expect(await card(/Facial Point/)).toBeInTheDocument()
    expect(screen.getByRole('searchbox')).toHaveValue('facial')
    expect(searched()).toEqual(['facial'])   // never the whole list first
  })

  it('a chip tapped in Hindi, then the app in English: still searches its English word, shows its English label pressed', async () => {
    answer([salon('a', 'Raju Hair'), salon('b', 'Beard Bros')])
    await setLanguage('hi')
    try {
      show()
      await userEvent.click(await screen.findByRole('button', { name: 'दाढ़ी' }))
      expect(screen.getByRole('searchbox')).toHaveValue('दाढ़ी')
      await waitFor(() => expect(searched()).toContain('beard'))
      await act(() => setLanguage('en'))
      expect(screen.getByRole('button', { name: 'Beard' })).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getByRole('searchbox')).toHaveValue('Beard')
      expect(searched().filter((q) => q !== null && q !== 'beard')).toEqual([])   // never q=दाढ़ी
    } finally {
      await setLanguage('en')
    }
  })

  it('a Hindi word that is no chip label is sent as the English word salons use', async () => {
    answer()
    show()
    await userEvent.type(await screen.findByRole('searchbox'), 'फेशियल{Enter}')
    await waitFor(() => expect(searched()).toEqual([null, 'facial']))
  })

  it('a letter typed draws no card again', async () => {
    answer(Array.from({ length: 30 }, (_, i) => salon(`x${i}`, `Salon ${i}`)))
    show()
    await card(/Salon 29/)
    vi.mocked(pillOf).mockClear()
    await userEvent.type(screen.getByRole('searchbox'), 's')
    expect(screen.getByText('Type at least 2 letters to search')).toBeInTheDocument()
    expect(pillOf).not.toHaveBeenCalled()
  })
})
