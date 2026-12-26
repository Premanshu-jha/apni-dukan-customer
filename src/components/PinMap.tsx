import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import { useEffect, useRef } from 'react'
import { t as translate, useT } from '../i18n'

const TILES = (import.meta.env.VITE_MAP_TILES as string | undefined) || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'

const pin = L.divIcon({
  className: '',
  html: '<svg viewBox="-24 -61 48 65" width="44" height="60" aria-hidden="true" style="display:block"><path d="M0 2C-10-13-22-22-22-37a22 22 0 1 1 44 0C22-22 10-13 0 2z" fill="var(--color-brand)" stroke="#fff" stroke-width="2.5"/><circle cy="-37" r="7.5" fill="#fff"/></svg>',
  iconSize: [44, 60],
  iconAnchor: [22, 58],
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
