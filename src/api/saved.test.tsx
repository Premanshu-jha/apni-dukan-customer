import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { api } from './client'
import { ApiError } from './errors'
import { salonKeys } from './salons'
import { useSaveSalon, useSavedSalons } from './saved'

vi.mock('./client', () => ({ api: vi.fn() }))
const mocked = vi.mocked(api)

function setup<T>(hook: () => T) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  qc.setQueryData(salonKeys.one('s1'), { id: 's1', saved: false })
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  return { ...renderHook(hook, { wrapper }), qc }
}

const saved = (qc: QueryClient) => qc.getQueryData<{ saved: boolean }>(salonKeys.one('s1'))?.saved

describe('saving a salon', () => {
  beforeEach(() => mocked.mockReset())

  it('one salon’s changes go one after another: an Undo never overtakes the save', async () => {
    let answer: (v: never) => void = () => {}
    mocked.mockImplementationOnce(() => new Promise((ok) => (answer = ok)))
    mocked.mockResolvedValueOnce({ saved: false, total: 0 } as never)
    const { result, qc } = setup(() => useSaveSalon())
    act(() => result.current.mutate({ id: 's1', saved: true }))
    await waitFor(() => expect(saved(qc)).toBe(true))
    act(() => result.current.mutate({ id: 's1', saved: false }))
    await waitFor(() => expect(saved(qc)).toBe(false))
    expect(mocked.mock.calls.map((c) => c[0])).toEqual(['PUT'])
    await act(async () => answer({ saved: true, total: 1 } as never))
    await waitFor(() => expect(mocked.mock.calls.map((c) => c[0])).toEqual(['PUT', 'DELETE']))
  })

  it('a refused save puts the heart back', async () => {
    mocked.mockImplementationOnce(() => Promise.reject(new ApiError(409, { code: 'TOO_MANY_SAVED', details: { max: 100 } })))
    const { result, qc } = setup(() => useSaveSalon())
    act(() => result.current.mutate({ id: 's1', saved: true }))
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(saved(qc)).toBe(false)
  })

  it('a point the backend refuses: the list is read again without it', async () => {
    mocked.mockImplementationOnce(() => Promise.reject(new ApiError(400, { code: 'VALIDATION_FAILED' })))
    mocked.mockResolvedValueOnce({ total: 0, more: false, salons: [] } as never)
    const { result } = setup(() => useSavedSalons({ point: { lat: 1, lng: 2 } }))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(mocked.mock.calls.map((c) => c[1])).toEqual(['/api/v1/me/saved-salons?lat=1&lng=2', '/api/v1/me/saved-salons'])
  })
})
