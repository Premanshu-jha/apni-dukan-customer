import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { api } from './client'
import { ApiError } from './errors'
import { useBook } from './bookings'

vi.mock('./client', () => ({ api: vi.fn() }))
const mocked = vi.mocked(api)

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const spy = vi.spyOn(qc, 'invalidateQueries')
  const invalidated = { get list() { return spy.mock.calls.map((c) => (c[0] as { queryKey?: unknown } | undefined)?.queryKey) } }
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  return { ...renderHook(() => useBook(), { wrapper }), invalidated }
}

const booking = { salonId: 's1', serviceIds: ['v1'], startAt: '2030-01-10T04:30:00Z', idempotencyKey: 'k1', earlierAlert: false, expectedPricePaise: 10000, expectedPriceIsFrom: false }

describe('booking with the price Confirm showed', () => {
  beforeEach(() => mocked.mockReset())

  it('sends the total shown as expectedPricePaise, with the attempt’s key', async () => {
    mocked.mockResolvedValue({ id: 'b1' } as never)
    const { result } = setup()
    await act(() => result.current.mutateAsync(booking))
    expect(mocked).toHaveBeenCalledWith('POST', '/api/v1/bookings', {
      body: { salonId: 's1', serviceIds: ['v1'], startAt: '2030-01-10T04:30:00Z', expectedPricePaise: 10000, expectedPriceIsFrom: false },
      headers: { 'Idempotency-Key': 'k1' },
    })
  })

  it('409 PRICE_CHANGED: nothing booked, and the salon’s free times and services are read again', async () => {
    mocked.mockImplementationOnce(() => Promise.reject(new ApiError(409, { code: 'PRICE_CHANGED', message: 'The price changed just now.', details: { pricePaise: 20000 } })))
    const { result, invalidated } = setup()
    const error = await result.current.mutateAsync(booking).then(() => null, (e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(invalidated.list).toContainEqual(['salons', 's1', 'slots'])
    expect(invalidated.list).toContainEqual(['salons', 's1', 'services'])
  })
})
