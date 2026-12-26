import { useEffect, useRef } from 'react'
import { t as translate, useT } from '../i18n'
import { colour, lookOfMap, picture, type GMap, type GMarker, type GoogleMaps, type Point } from '../lib/googleMap'
import { movedBy } from '../lib/way'

const pin = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-24 -61 48 65"><path d="M0 2C-10-13-22-22-22-37a22 22 0 1 1 44 0C22-22 10-13 0 2z" fill="${colour('brand')}" stroke="${colour('ink')}" stroke-width="2.5"/><circle cy="-37" r="7.5" fill="${colour('ink')}"/></svg>`

const KEYS: Record<string, [number, number, string]> = {
  ArrowUp: [0, -1, 'ui.mapPinMovedNorth'],
  ArrowDown: [0, 1, 'ui.mapPinMovedSouth'],
  ArrowLeft: [-1, 0, 'ui.mapPinMovedWest'],
  ArrowRight: [1, 0, 'ui.mapPinMovedEast'],
}

/**
 * Google's map, small, with one pin the customer can drag (or tap the map to move it). Calls onMove with the new point.
 * The pin starts where the phone's GPS (or the address search) put it. `zoom` is used when the pin is placed (closer
 * for a precise point, wider for "somewhere in this area"), never when the customer moves it.
 * @param placement changes each time the screen places the pin, so placing it again where it already is still
 *        re-centres and re-zooms the map
 */
export function PinMap({
  maps,
  lat,
  lng,
  onMove,
  zoom = 18,
  placement = 0,
}: {
  maps: GoogleMaps
  lat: number
  lng: number
  onMove: (lat: number, lng: number) => void
  zoom?: number
  placement?: number
}) {
  const t = useT()
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<GMap | null>(null)
  const marker = useRef<GMarker | null>(null)
  /** Where the pin is on the map now, before the screen has heard of it. */
  const at = useRef<Point>({ lat, lng })
  const moved = useRef(onMove)
  /** A polite live region: where the pin went, for screen readers. */
  const said = useRef<HTMLSpanElement>(null)
  const saying = useRef<number | undefined>(undefined)
  useEffect(() => {
    moved.current = onMove
  }, [onMove])

  useEffect(() => {
    if (!box.current) return
    const m = new maps.Map(box.current, { ...lookOfMap(), zoomControl: true, center: at.current, zoom })
    const mk = new maps.Marker({ map: m, position: at.current, draggable: true, title: translate('ui.mapPinTitle'), icon: picture(maps, pin(), 44, 60, 22, 58) })
    const to = (p: Point) => {
      at.current = p
      moved.current(p.lat, p.lng)
    }
    mk.addListener('dragend', (e) => {
      if (e.latLng) to({ lat: e.latLng.lat(), lng: e.latLng.lng() })
    })
    m.addListener('click', (e) => {
      if (!e.latLng) return
      const p = { lat: e.latLng.lat(), lng: e.latLng.lng() }
      mk.setPosition(p)
      to(p)
    })
    map.current = m
    marker.current = mk
    return () => {
      mk.setMap(null)
      map.current = null
      marker.current = null
      window.clearTimeout(saying.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one map (each is a paid load); later positions come through the effect below
  }, [maps])

  const placed = useRef(placement)
  useEffect(() => {
    const newPlacement = placed.current !== placement
    placed.current = placement
    if (!newPlacement && at.current.lat === lat && at.current.lng === lng) return
    // Moved by the screen without a new placement: follow, keeping the zoom the customer chose
    at.current = { lat, lng }
    marker.current?.setPosition({ lat, lng })
    map.current?.setCenter({ lat, lng })
    if (newPlacement) map.current?.setZoom(zoom)
  }, [lat, lng, zoom, placement])

  /** The keyboard: on the map, the arrow keys move the pin a few metres (Shift: further), not the map. */
  function onKey(e: React.KeyboardEvent) {
    const key = KEYS[e.key]
    const m = map.current
    if (!key || !m) return
    e.preventDefault()
    e.stopPropagation()
    const step = e.shiftKey ? 40 : 8
    const next = movedBy(at.current, key[0] * step, key[1] * step, m.getZoom() ?? zoom)
    at.current = next
    marker.current?.setPosition(next)
    // Out of sight: the map follows
    if (m.getBounds()?.contains(next) === false) m.panTo(next)
    moved.current(next.lat, next.lng)
    // Screen readers hear each move (cleared first, so the same move twice is said twice); holding a key repeats it: only the last is said
    if (said.current) said.current.textContent = ''
    window.clearTimeout(saying.current)
    saying.current = window.setTimeout(() => {
      if (said.current) said.current.textContent = translate(key[2])
    }, 50)
  }

  return (
    <>
      <div role="application" tabIndex={0} aria-label={t('ui.mapAria')} onKeyDownCapture={onKey} className="isolate h-56 w-full overflow-hidden rounded-xl border border-line">
        <div ref={box} className="h-full w-full" />
      </div>
      <span ref={said} aria-live="polite" className="sr-only" />
    </>
  )
}
