import { act, renderHook, waitFor } from '@testing-library/react'

/** The loader, with a key and without one; the script itself is never fetched in jsdom. */
async function withKey(key: string) {
  vi.resetModules()
  vi.doMock('./config', () => ({ GOOGLE_MAPS_KEY: key }))
  return import('./googleMap')
}
const scripts = () => [...document.head.querySelectorAll<HTMLScriptElement>('script[src*="maps.googleapis.com"]')]
const w = window as unknown as Record<string, any>
const answer = () => {
  w.google = { maps: { importLibrary: async (name: string) => ({ [name === 'core' ? 'Size' : name === 'maps' ? 'Map' : 'Marker']: class {} }) } }
  w.clozestMapReady()
}
afterEach(() => {
  scripts().forEach((s) => s.remove())
  delete w.google
  vi.doUnmock('./config')
  vi.useRealTimers()
})

it('without a key: no script, and no "Try again" that can’t help', async () => {
  const { useGoogleMap, loadGoogleMap } = await withKey('')
  const { result } = renderHook(() => useGoogleMap(true))
  expect(result.current).toMatchObject({ maps: null, failed: 'never' })
  await expect(loadGoogleMap()).rejects.toThrow()
  act(() => result.current.retry())
  expect(result.current.failed).toBe('never')
  expect(scripts()).toHaveLength(0)
})

it('loads only when a map is shown, once for two screens, telling Google the site and not the page', async () => {
  const { useGoogleMap } = await withKey('test')
  const { result, rerender } = renderHook(({ on }) => useGoogleMap(on), { initialProps: { on: false } })
  expect(scripts()).toHaveLength(0)
  rerender({ on: true })
  renderHook(() => useGoogleMap(true))
  expect(scripts()).toHaveLength(1)
  const q = new URL(scripts()[0].src).searchParams
  expect([q.get('auth_referrer_policy'), q.get('region'), q.get('language')]).toEqual(['origin', 'IN', 'en'])
  act(answer)
  await waitFor(() => expect(result.current.maps).not.toBeNull())
  expect(result.current.failed).toBeNull()
})

it('a script that doesn’t come: "retry", and trying again asks anew', async () => {
  const { useGoogleMap } = await withKey('test')
  const { result } = renderHook(() => useGoogleMap(true))
  act(() => { scripts()[0].onerror?.(new Event('error')) })
  await waitFor(() => expect(result.current.failed).toBe('retry'))
  expect(scripts()).toHaveLength(0)
  act(() => result.current.retry())
  expect(result.current.failed).toBeNull()
  expect(scripts()).toHaveLength(1)
  act(answer)
  await waitFor(() => expect(result.current.maps).not.toBeNull())
})

it('no answer at all counts as failed after 20 seconds', async () => {
  vi.useFakeTimers()
  const { useGoogleMap } = await withKey('test')
  const { result } = renderHook(() => useGoogleMap(true))
  await act(() => vi.advanceTimersByTimeAsync(19_000))
  expect(result.current.failed).toBeNull()
  await act(() => vi.advanceTimersByTimeAsync(1_500))
  expect(result.current.failed).toBe('retry')
})

it('a refused key takes the map away, for good while the app is open', async () => {
  const { useGoogleMap } = await withKey('test')
  const { result } = renderHook(() => useGoogleMap(true))
  act(answer)
  await waitFor(() => expect(result.current.maps).not.toBeNull())
  act(() => w.gm_authFailure())
  expect(result.current).toMatchObject({ maps: null, failed: 'never' })
  expect(renderHook(() => useGoogleMap(true)).result.current.failed).toBe('never')
})
