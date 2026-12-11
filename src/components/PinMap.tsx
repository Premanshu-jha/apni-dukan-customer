import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import { useEffect, useRef } from 'react'
import { t as translate, useT } from '../i18n'

const TILES = (import.meta.env.VITE_MAP_TILES as string | undefined) || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'

const pin = L.divIcon({
  className: '',
  html: '<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:var(--color-brand);border:3px solid var(--color-bg);box-shadow:0 2px 6px color-mix(in srgb, var(--color-scrim) 50%, transparent)"></div>',
  iconSize: [28, 28],
  iconAnchor: [14, 28],
})

/**
 * A small map with one pin the customer can drag (or tap the map to move it). Calls onMove with the new point.
 * The pin starts where the phone's GPS (or the address search) put it. `zoom` is used when the pin is placed (closer
 * for a precise point, wider for "somewhere in this area"), never when the customer moves it.
 * @param placement changes each time the screen places the pin, so placing it again where it already is still
 *        re-centres and re-zooms the map
 */
export function PinMap({
  lat,
  lng,
  onMove,
  zoom = 18,
  placement = 0,
}: {
  lat: number
  lng: number
  onMove: (lat: number, lng: number) => void
  zoom?: number
  placement?: number
}) {
  const t = useT()
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const marker = useRef<L.Marker | null>(null)
  const moved = useRef(onMove)
  /** A polite live region: where the pin went, for screen readers. */
  const said = useRef<HTMLSpanElement>(null)
  const saying = useRef<number | undefined>(undefined)
  useEffect(() => {
    moved.current = onMove
  }, [onMove])

  useEffect(() => {
    if (!box.current || map.current) return
    const m = L.map(box.current, { zoomControl: true, attributionControl: true }).setView([lat, lng], zoom)
    L.tileLayer(TILES, { maxZoom: 19, attribution: translate('ui.mapAttribution') }).addTo(m)
    const mk = L.marker([lat, lng], { draggable: true, icon: pin, keyboard: true, title: translate('ui.mapPinTitle') }).addTo(m)
    mk.on('dragend', () => {
      const p = mk.getLatLng()
      moved.current(p.lat, p.lng)
    })
    // The keyboard: with the pin focused (Tab), the arrow keys move it a few metres (Shift: further), not the map
    mk.getElement()?.addEventListener('keydown', (e: KeyboardEvent) => {
      const step = e.shiftKey ? 40 : 8
      const by = ({ ArrowUp: [0, -step], ArrowDown: [0, step], ArrowLeft: [-step, 0], ArrowRight: [step, 0] } as Record<string, [number, number]>)[e.key]
      if (!by) return
      e.preventDefault()
      e.stopPropagation()
      const at = m.latLngToContainerPoint(mk.getLatLng()).add(L.point(by[0], by[1]))
      const next = m.containerPointToLatLng(at)
      mk.setLatLng(next)
      // Near the edge: the map follows, so the focused pin stays in sight
      if (!m.getBounds().pad(-0.15).contains(next)) m.panTo(next)
      moved.current(next.lat, next.lng)
      // Screen readers hear each move (cleared first, so the same move twice is said twice)
      const words = ({ ArrowUp: 'ui.mapPinMovedNorth', ArrowDown: 'ui.mapPinMovedSouth', ArrowLeft: 'ui.mapPinMovedWest', ArrowRight: 'ui.mapPinMovedEast' } as Record<string, string>)[e.key]
      if (said.current) said.current.textContent = ''
      // Holding a key repeats it: only the last move is said
      window.clearTimeout(saying.current)
      saying.current = window.setTimeout(() => {
        if (said.current) said.current.textContent = translate(words)
      }, 50)
    })
    m.on('click', (e: L.LeafletMouseEvent) => {
      mk.setLatLng(e.latlng)
      moved.current(e.latlng.lat, e.latlng.lng)
    })
    map.current = m
    marker.current = mk
    return () => {
      m.remove()
      map.current = null
      marker.current = null
    }
    // Created once; later positions come through the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const placed = useRef(placement)
  useEffect(() => {
    const p = marker.current?.getLatLng()
    if (!p) return
    const newPlacement = placed.current !== placement
    placed.current = placement
    if (newPlacement) {
      marker.current?.setLatLng([lat, lng])
      map.current?.setView([lat, lng], zoom)
    } else if (p.lat !== lat || p.lng !== lng) {
      // Moved by the screen without a new placement: follow, keeping the zoom the customer chose
      marker.current?.setLatLng([lat, lng])
      map.current?.setView([lat, lng])
    }
  }, [lat, lng, zoom, placement])

  return (
    <>
      <div
        ref={box}
        role="application"
        aria-label={t('ui.mapAria')}
        className="isolate h-56 w-full overflow-hidden rounded-xl border border-line"
      />
      <span ref={said} aria-live="polite" className="sr-only" />
    </>
  )
}
