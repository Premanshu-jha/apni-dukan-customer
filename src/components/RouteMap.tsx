import { useEffect, useRef } from 'react'
import { useT } from '../i18n'
import { colour, lookOfMap, picture, type GLine, type GMap, type GMarker, type GoogleMaps, type Point } from '../lib/googleMap'
import { LineIcon } from './LineIcon'

/** The salon's pin: cream with scissors, as its services have. */
const salonPin = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-22 -56 44 60"><path d="M0 2C-9-12-20-20-20-34a20 20 0 1 1 40 0C20-20 9-12 0 2z" fill="${colour('service')}" stroke="${colour('bg')}" stroke-width="2.5"/><g transform="translate(-10.5 -45) scale(.875)" fill="none" stroke="${colour('service-ink')}" stroke-width="2" stroke-linecap="round"><circle cx="6.5" cy="6.5" r="2.75"/><circle cx="6.5" cy="17.5" r="2.75"/><path d="M8.6 8.3 20 19M8.6 15.7 20 5"/></g></svg>`
const myDot = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-24 -24 48 48"><circle r="23" fill="${colour('brand')}" opacity=".25"/><circle r="10" fill="${colour('white') || 'white'}"/><circle r="7" fill="${colour('brand')}"/></svg>`

/**
 * Google's map with the salon, the person's own dot and the way between them: the minimum. Google's logo stands at the bottom left and
 * its terms at the bottom right, and nothing of ours covers them.
 */
export function RouteMap({ maps, salon, name, me, line, onDrawn, className }: { maps: GoogleMaps; salon: Point; name: string; me: Point | null; line: Point[] | null; /** Google has drawn it: our key was taken */ onDrawn: () => void; className: string }) {
  const t = useT()
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<GMap | null>(null)
  const dot = useRef<GMarker | null>(null)
  const told = useRef(onDrawn)
  useEffect(() => {
    told.current = onDrawn
  })
  useEffect(() => {
    if (!box.current) return
    const m = new maps.Map(box.current, { ...lookOfMap(), center: salon, zoom: 16 })
    const pin = new maps.Marker({ map: m, position: salon, title: name, clickable: false, zIndex: 2, icon: picture(maps, salonPin(), 44, 60, 22, 56) })
    map.current = m
    const drawn = m.addListener('tilesloaded', () => told.current())
    return () => {
      drawn.remove()
      pin.setMap(null)
      dot.current?.setMap(null)
      map.current = null
      dot.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one map for as long as the screen shows it (each is a paid load)
  }, [maps])

  const [lat, lng] = [me?.lat, me?.lng]
  useEffect(() => {
    if (!map.current || lat === undefined || lng === undefined) return
    if (dot.current) dot.current.setPosition({ lat, lng })
    else dot.current = new maps.Marker({ map: map.current, position: { lat, lng }, clickable: false, zIndex: 3, icon: picture(maps, myDot(), 48, 48, 24, 24) })
  }, [maps, lat, lng])

  useEffect(() => {
    const m = map.current
    if (!m || !line?.length) return
    const drawn: GLine[] = [
      new maps.Polyline({ map: m, path: line, clickable: false, strokeColor: colour('bg'), strokeWeight: 11, zIndex: 1 }),
      new maps.Polyline({ map: m, path: line, clickable: false, strokeColor: colour('link'), strokeWeight: 6, zIndex: 2 }),
    ]
    const all = new maps.LatLngBounds().extend(salon)
    line.forEach((p) => all.extend(p))
    // Room for the pin above, for Google's own line below, and for our button at the right
    m.fitBounds(all, { top: 72, right: 64, bottom: 44, left: 40 })
    return () => drawn.forEach((l) => l.setMap(null))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when another way is drawn: a moving dot never moves the map
  }, [maps, line])

  return (
    <div className={`relative isolate overflow-hidden bg-raised ${className}`}>
      <div ref={box} role="region" aria-label={t('way.mapAria', { salon: name })} className="absolute inset-0" />
      {me && (
        <button
          type="button"
          aria-label={t('way.centre')}
          onClick={() => {
            const m = map.current
            if (!m) return
            m.panTo({ lat: me.lat, lng: me.lng })
            if ((m.getZoom() ?? 0) < 16) m.setZoom(16)
          }}
          className="absolute right-3 bottom-9 flex h-12 w-12 items-center justify-center rounded-full border border-edge bg-surface text-link shadow-bar active:bg-raised"
        >
          <LineIcon name="target" size={24} />
        </button>
      )}
    </div>
  )
}
