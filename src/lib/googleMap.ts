import { useCallback, useEffect, useState } from 'react'
import { language } from '../i18n'
import { GOOGLE_MAPS_KEY } from './config'

/**
 * Google's map (the Maps JavaScript API), loaded the first time a map is opened and never before. Only what the app uses of it is
 * described here.
 */
export interface Point {
  lat: number
  lng: number
}
export interface MapsEvent {
  latLng: { lat(): number; lng(): number } | null
}
export interface GMap {
  setCenter(p: Point): void
  panTo(p: Point): void
  getZoom(): number | undefined
  setZoom(zoom: number): void
  getBounds(): { contains(p: Point): boolean } | undefined
  fitBounds(b: Bounds, padding?: number | { top: number; right: number; bottom: number; left: number }): void
  addListener(event: string, fn: (e: MapsEvent) => void): { remove(): void }
}
export interface Bounds {
  extend(p: Point): Bounds
}
export interface GMarker {
  setPosition(p: Point): void
  setMap(map: GMap | null): void
  addListener(event: string, fn: (e: MapsEvent) => void): { remove(): void }
}
export interface GLine {
  setMap(map: GMap | null): void
}
export interface GoogleMaps {
  Map: new (el: HTMLElement, options: Record<string, unknown>) => GMap
  Polyline: new (options: Record<string, unknown>) => GLine
  Marker: new (options: Record<string, unknown>) => GMarker
  LatLngBounds: new () => Bounds
  Size: new (width: number, height: number) => unknown
  Point: new (x: number, y: number) => unknown
}

type Win = Window & {
  google?: { maps?: { importLibrary?: (name: string) => Promise<unknown> } }
  clozestMapReady?: () => void
  gm_authFailure?: () => void
}
const win = () => window as unknown as Win

/** A script that hasn't answered by then counts as failed (Try again asks anew). */
const LOAD_MS = 20_000

let loading: Promise<GoogleMaps> | null = null
/** Google refused our key: no use in trying again while the app is open. */
let refused = false
const onRefused = new Set<() => void>()

/** The script's address. Google is told our site, never which page (a booking is named in it), and draws India's own borders. */
function scriptUrl(): string {
  const q = new URLSearchParams({
    key: GOOGLE_MAPS_KEY, v: 'quarterly', loading: 'async', callback: 'clozestMapReady',
    auth_referrer_policy: 'origin', region: 'IN', language: language(),
  })
  return `https://maps.googleapis.com/maps/api/js?${q}`
}

async function libraries(): Promise<GoogleMaps> {
  const get = win().google?.maps?.importLibrary
  if (!get) throw new Error('map')
  const parts = await Promise.all(['core', 'maps', 'marker'].map((name) => get(name)))
  return Object.assign({}, ...parts) as GoogleMaps
}

export function loadGoogleMap(): Promise<GoogleMaps> {
  if (!GOOGLE_MAPS_KEY || refused) return Promise.reject(new Error('no map'))
  loading ??= new Promise<GoogleMaps>((resolve, reject) => {
    const script = document.createElement('script')
    const fail = () => {
      window.clearTimeout(timer)
      script.remove()
      loading = null
      reject(new Error('map'))
    }
    const timer = window.setTimeout(fail, LOAD_MS)
    win().gm_authFailure = () => {
      refused = true
      onRefused.forEach((tell) => tell())
    }
    win().clozestMapReady = () => {
      window.clearTimeout(timer)
      libraries().then(resolve, fail)
    }
    script.src = scriptUrl()
    script.async = true
    script.onerror = fail
    document.head.append(script)
  })
  return loading
}

/**
 * The map for a screen that shows one now (`on`). `failed`: 'retry' when asking again can help, 'never' without a key or once
 * Google refused it.
 */
export function useGoogleMap(on: boolean): { maps: GoogleMaps | null; failed: 'retry' | 'never' | null; retry: () => void } {
  const [maps, setMaps] = useState<GoogleMaps | null>(null)
  const [failed, setFailed] = useState<'retry' | 'never' | null>(GOOGLE_MAPS_KEY && !refused ? null : 'never')
  const [tries, setTries] = useState(0)
  useEffect(() => {
    if (!on) return
    let here = true
    const no = () => {
      if (here) setFailed(!GOOGLE_MAPS_KEY || refused ? 'never' : 'retry')
    }
    onRefused.add(no)
    loadGoogleMap().then((m) => {
      if (here) setMaps(m)
    }, no)
    return () => {
      here = false
      onRefused.delete(no)
    }
  }, [on, tries])
  const retry = useCallback(() => {
    setFailed((f) => (f === 'never' ? f : null))
    setTries((n) => n + 1)
  }, [])
  return { maps: failed ? null : maps, failed, retry }
}

/** One of the app's own colours (index.css), as the map wants it. */
export const colour = (name: string): string => getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`).trim()

/** The look every map here has: Google's dark one (it can only be chosen when the map is made), and no places that open Google Maps. */
export const lookOfMap = (): Record<string, unknown> => ({
  colorScheme: 'DARK',
  backgroundColor: colour('raised'),
  disableDefaultUI: true,
  clickableIcons: false,
  gestureHandling: 'greedy',
  keyboardShortcuts: false,
})

/** A drawing as a marker's picture, its point at (x, y). */
export function picture(maps: GoogleMaps, svg: string, width: number, height: number, x: number, y: number) {
  return { url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`, scaledSize: new maps.Size(width, height), anchor: new maps.Point(x, y) }
}
