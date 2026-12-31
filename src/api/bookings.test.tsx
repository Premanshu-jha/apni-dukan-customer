import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { api } from './client'
import { ApiError } from './errors'
import { bookingKeys, useBook, useCancelBooking } from './bookings'
import { useSession } from '../store/session'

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

describe('a cancel still on its way when its sender signs out', () => {
  const signIn = (id: string) => act(() => useSession.setState({ status: 'signedIn', user: { id } as never }))
  afterEach(() => act(() => useSession.setState({ status: 'signedOut', user: null })))

  /** A sends a cancel and leaves the page, signs out (`emptied`: as signOutHere does), B signs in, then the answer comes. */
  async function sentByA(emptied: boolean, answer: (ok: (r: unknown) => void, no: (e: unknown) => void) => void) {
    mocked.mockReset()
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    const page = () => renderHook(() => useCancelBooking('b1'), { wrapper })
    signIn('A')
    const hers = page()
    let settle = () => {}
    mocked.mockImplementationOnce(() => new Promise((ok, no) => void (settle = () => answer(ok as never, no))))
    act(() => hers.result.current.mutate({ id: 'b1', late: false }))
    await waitFor(() => expect(hers.result.current.isPending).toBe(true))
    hers.unmount()
    act(() => useSession.getState().signOut())
    if (emptied) qc.clear()
    signIn('B')
    const before = page()
    expect([before.result.current.isPending, before.result.current.onItsWay()]).toEqual([false, false])
    await act(async () => settle())
    await act(() => new Promise((r) => setTimeout(r, 20)))
    return { qc, page, seen: [before, page()].map(({ result: { current: c } }) => [c.isPending, c.isError, c.error, c.answer, c.late]) }
  }
  const nothing = [false, false, null, undefined, false]
  const fails = (_: unknown, no: (e: unknown) => void) => no(new ApiError(503, { code: 'SERVICE_BUSY', message: 'busy', details: {} }))

  it.each([true, false])('it fails: the next person sees nothing of it (emptied at sign-out: %s)', async (emptied) => {
    expect((await sentByA(emptied, fails)).seen).toEqual([nothing, nothing])
  })

  it('and it is gone for its sender too, who signs in again', async () => {
    const { page } = await sentByA(true, fails)
    signIn('A')
    const { isError, isPending } = page().result.current
    expect([isError, isPending]).toEqual([false, false])
  })

  it('it succeeds: nothing is said, and the booking isn’t put back for the next person', async () => {
    const { qc, seen } = await sentByA(true, (ok) => ok({ booking: { id: 'b1', salonId: 's1' }, countedAsLate: false }))
    expect(seen).toEqual([nothing, nothing])
    expect(qc.getQueryData(bookingKeys.one('b1'))).toBeUndefined()
  })

  it('without a sign-out its sender finds the failure in the next visit of the page', async () => {
    mocked.mockReset()
    mocked.mockRejectedValueOnce(new ApiError(503, { code: 'SERVICE_BUSY', message: 'busy', details: {} }))
    const wrapper = (({ qc }) => ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>)({ qc: new QueryClient() })
    signIn('A')
    const first = renderHook(() => useCancelBooking('b1'), { wrapper })
    act(() => first.result.current.mutate({ id: 'b1', late: true }))
    first.unmount()
    await act(() => new Promise((r) => setTimeout(r, 20)))
    const again = renderHook(() => useCancelBooking('b1'), { wrapper })
    expect([again.result.current.isError, again.result.current.late]).toEqual([true, true])
    act(() => again.result.current.forget())
    await waitFor(() => expect(again.result.current.isError).toBe(false))
  })
})
