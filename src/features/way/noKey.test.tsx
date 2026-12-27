import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readdirSync, readFileSync } from 'node:fs'
import { MemoryRouter, Route, Routes } from 'react-router'
import type { User } from '../../api/types'
import { useSession } from '../../store/session'
import { EditPlace } from '../places/EditPlace'
import { DirectionsSwitch } from '../profile/DirectionsSwitch'
import { SalonWay } from './WayPage'

/** The app built without VITE_GOOGLE_MAPS_KEY, as it is until there is one: everything works, without a map and without Google. */
vi.mock('../../lib/config', async (real) => ({ ...(await real<object>()), GOOGLE_MAPS_KEY: '' }))

const SALON = { id: 's1', name: 'Sree Style', addressLine: 'Shop 4', area: 'Yapral', city: 'Hyderabad', pincode: '500087', latitude: 17.5, longitude: 78.54, publicPhone: '9848012345', landmark: 'Opposite the water tank', photoUrl: null }
const PLACE = { id: 'p1', kind: 'HOME', name: null, addressLine: 'Flat 4B', area: 'Yapral', city: 'Hyderabad', pincode: '500087', latitude: 17.49, longitude: 78.53 }
const asked: string[] = []

beforeEach(() => {
  asked.length = 0
  useSession.setState({ status: 'signedIn', accessToken: 'a', user: { id: 'u1', name: 'Kiran' } as unknown as User })
  vi.stubGlobal('scrollTo', () => {})
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname.replace('/api/v1', '')
    asked.push(`${init?.method ?? 'GET'} ${path}`)
    const body = path === '/salons/s1' ? SALON : path === '/me/places/p1' ? PLACE : path === '/me/places' ? [PLACE] : null
    return new Response(JSON.stringify(body ?? { code: 'NOT_FOUND', message: 'no' }), { status: body ? 200 : 404, headers: { 'content-type': 'application/json' } })
  }))
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
    watchPosition: (ok: (p: object) => void) => { ok({ coords: { latitude: 17.49, longitude: 78.53, accuracy: 12 } }); return 1 },
    clearWatch: () => {},
  } })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'geolocation')
})

function at(path: string) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/salons/:id/way" element={<SalonWay />} />
          <Route path="/places/:id" element={<EditPlace />} />
          <Route path="/places" element={<p>saved</p>} />
          <Route path="/profile" element={<><p>profile</p><DirectionsSwitch /></>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

it('the way: address, landmark, number, how far and which way; no sheet about Google, no question to it, no Try again', async () => {
  at('/salons/s1/way')
  expect(await screen.findByText("Couldn't draw the way.")).toBeInTheDocument()
  expect(screen.getByText('1.5 km')).toBeInTheDocument()
  expect(screen.getByText('north-east')).toBeInTheDocument()
  expect(screen.getByText('Shop 4, Yapral, Hyderabad 500087')).toBeInTheDocument()
  expect(screen.getByText('Opposite the water tank')).toBeInTheDocument()
  expect(screen.getByText('+91 98480 12345')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Copy address' })).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  expect(asked.filter((a) => !a.includes('/chat/'))).toEqual(['GET /salons/s1'])
  expect(document.querySelector('script[src*="google"]')).toBeNull()
})

it('a saved place: no map and no word of dragging a pin; it is saved all the same', async () => {
  at('/places/p1')
  expect(await screen.findByText(/The map couldn't load\. Your pin is kept and can be saved\./)).toBeInTheDocument()
  expect(screen.queryByText(/drag/i)).toBeNull()
  expect(screen.queryByRole('application')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  expect(await screen.findByText('saved')).toBeInTheDocument()
  expect(asked).toContain('PUT /me/places/p1')
})

it('under You: no switch for a map that isn’t there', () => {
  at('/profile')
  expect(screen.getByText('profile')).toBeInTheDocument()
  expect(screen.queryByRole('switch')).toBeNull()
  expect(asked).toEqual([])
})

it('no link to Google Maps, no other map and no map tiles are left in the app', () => {
  const found: string[] = []
  for (const file of readdirSync(`${process.cwd()}/src`, { recursive: true, encoding: 'utf8' })) {
    if (!/\.(tsx?|json)$/.test(file) || /\.test\./.test(file) || /privacy\.json$/.test(file)) continue
    if (/google\.com\/maps|maps\.app\.goo|geo:\d|mapLink|openstreetmap|leaflet|MAP_TILES/i.test(readFileSync(`${process.cwd()}/src/${file}`, 'utf8'))) found.push(file)
  }
  expect(found).toEqual([])
})
