import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { api } from '../../api/client'
import { ApiError } from '../../api/errors'
import { FROM_INSTALL_FOR_MS, keepFromSalon, waitingFromSalon } from '../../lib/fromSalon'
import { FromSalonOpener } from './FromSalonOpener'

vi.mock('../../api/client', () => ({ api: vi.fn() }))
const mocked = vi.mocked(api)

function show(at = '/') {
  render(
    <MemoryRouter initialEntries={[at]}>
      <FromSalonOpener />
      <Routes>
        <Route path="/" element={<p>Home</p>} />
        <Route path="/salons/:id" element={<p>Salon page</p>} />
        <Route path="/bookings" element={<p>My bookings</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('opening the salon a walk-in’s link came from', () => {
  beforeEach(() => {
    localStorage.clear()
    mocked.mockReset()
  })

  it('at Home: looks the code up once and opens that salon; the code is then forgotten', async () => {
    mocked.mockResolvedValue({ id: 'shop-uuid-1' } as never)
    keepFromSalon('1042', FROM_INSTALL_FOR_MS)
    show()
    expect(await screen.findByText('Salon page')).toBeInTheDocument()
    expect(mocked).toHaveBeenCalledTimes(1)
    expect(mocked).toHaveBeenCalledWith('GET', '/api/v1/salons/by-code/1042')
    expect(waitingFromSalon()).toBeNull()
  })

  it('a code kept while Home is on screen (the install referrer answered late) opens it too', async () => {
    mocked.mockResolvedValue({ id: 'shop-uuid-1' } as never)
    show()
    expect(screen.getByText('Home')).toBeInTheDocument()
    keepFromSalon('1042', FROM_INSTALL_FOR_MS)
    expect(await screen.findByText('Salon page')).toBeInTheDocument()
  })

  it('no such salon: stays at Home and forgets the code', async () => {
    mocked.mockRejectedValue(new ApiError(404, { code: 'SALON_NOT_FOUND', message: 'No such salon.' }))
    keepFromSalon('9999', FROM_INSTALL_FOR_MS)
    show()
    await waitFor(() => expect(waitingFromSalon()).toBeNull())
    expect(screen.getByText('Home')).toBeInTheDocument()
  })

  it('offline or busy: stays at Home and keeps the code for the next time Home shows', async () => {
    mocked.mockRejectedValue(new ApiError(503, { code: 'SERVICE_BUSY', message: 'Busy' }))
    keepFromSalon('1042', FROM_INSTALL_FOR_MS)
    show()
    await waitFor(() => expect(mocked).toHaveBeenCalledTimes(1))
    expect(screen.getByText('Home')).toBeInTheDocument()
    expect(waitingFromSalon()).toBe('1042')
  })

  it('on any other screen (a link they tapped, a screen they came back to): nothing is asked yet', () => {
    keepFromSalon('1042', FROM_INSTALL_FOR_MS)
    show('/bookings')
    expect(mocked).not.toHaveBeenCalled()
    expect(waitingFromSalon()).toBe('1042')
  })

  it('nothing kept: nothing is asked', () => {
    show()
    expect(mocked).not.toHaveBeenCalled()
  })
})
