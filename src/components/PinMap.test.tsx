import { act, fireEvent, render, screen } from '@testing-library/react'
import { zoomFor } from '../lib/addressPin'
import type { GoogleMaps, MapsEvent, Point } from '../lib/googleMap'
import { PinMap } from './PinMap'

/** A stand-in that records where the map was centred, at which zoom, and where the pin is. */
function fakeMaps() {
  const state = { made: 0, centre: null as Point | null, zoom: 0, pin: null as Point | null, on: {} as Record<string, (e: MapsEvent) => void> }
  const on = (event: string, fn: (e: MapsEvent) => void) => {
    state.on[event] = fn
    return { remove() {} }
  }
  const maps = {
    Map: class {
      constructor(_el: HTMLElement, o: Record<string, unknown>) {
        state.made++
        state.centre = o.center as Point
        state.zoom = o.zoom as number
      }
      setCenter(p: Point) { state.centre = p }
      panTo(p: Point) { state.centre = p }
      getZoom() { return state.zoom }
      setZoom(z: number) { state.zoom = z }
      getBounds() { return undefined }
      addListener = on
    },
    Marker: class {
      constructor(o: Record<string, unknown>) { state.pin = o.position as Point }
      setPosition(p: Point) { state.pin = p }
      setMap() {}
      addListener = on
    },
    Size: class {},
    Point: class {},
  } as unknown as GoogleMaps
  return { state, maps }
}
const event = (p: Point): MapsEvent => ({ latLng: { lat: () => p.lat, lng: () => p.lng } })

describe('PinMap', () => {
  it('zooms by precision each time the pin is placed, and keeps the customer’s zoom when they move it', () => {
    const { state, maps } = fakeMaps()
    const onMove = vi.fn()
    const at = (lat: number, lng: number, zoom: number, placement: number) => <PinMap maps={maps} lat={lat} lng={lng} zoom={zoom} placement={placement} onMove={onMove} />
    const view = render(at(28.627, 77.372, 18, 1))
    expect(state).toMatchObject({ centre: { lat: 28.627, lng: 77.372 }, zoom: 18 })
    view.rerender(at(28.6215, 77.3652, zoomFor('AREA'), 2))
    expect(state).toMatchObject({ centre: { lat: 28.6215, lng: 77.3652 }, pin: { lat: 28.6215, lng: 77.3652 }, zoom: 15 })
    // Placed again at the same point (a new search, a street this time): zoomed to 17
    view.rerender(at(28.6215, 77.3652, zoomFor('STREET'), 3))
    expect(state.zoom).toBe(17)
    // They zoom in and drag it: the screen follows with the same placement, and the map stays as it is
    state.zoom = 19
    act(() => state.on.dragend(event({ lat: 28.6301, lng: 77.3702 })))
    expect(onMove).toHaveBeenLastCalledWith(28.6301, 77.3702)
    view.rerender(at(28.6301, 77.3702, 17, 3))
    expect(state).toMatchObject({ centre: { lat: 28.6215, lng: 77.3652 }, zoom: 19, made: 1 })
  })

  it('a tap and the arrow keys move the pin; the keys are said', async () => {
    const { state, maps } = fakeMaps()
    const onMove = vi.fn()
    render(<PinMap maps={maps} lat={17.44} lng={78.35} onMove={onMove} />)
    act(() => state.on.click(event({ lat: 17.45, lng: 78.36 })))
    expect(state.pin).toEqual({ lat: 17.45, lng: 78.36 })
    fireEvent.keyDown(screen.getByRole('application'), { key: 'ArrowUp' })
    expect(state.pin!.lat).toBeGreaterThan(17.45)
    expect(onMove).toHaveBeenLastCalledWith(state.pin!.lat, 78.36)
    expect(await screen.findByText('Pin moved north.')).toBeInTheDocument()
  })
})
