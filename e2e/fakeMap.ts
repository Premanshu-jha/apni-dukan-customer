import type { BrowserContext, Page } from '@playwright/test'

/**
 * A stand-in for Google's map in the tests: the script at Google's address answers with this instead, so no key, no paid load and
 * nothing of a real place. It knows only what the app uses (src/lib/googleMap.ts), draws invented streets and says that it is not a
 * real map. What stands on it is the app's own: the pins, the dot and the way.
 */
function fake(draws: boolean) {
  type P = { lat: number; lng: number }
  type Fn = (e: { latLng: { lat(): number; lng(): number } | null }) => void
  const w = window as unknown as Record<string, any>
  const seen = (w.__maps = w.__maps ?? { made: [], pans: [], lines: 0 })
  const SVG = 'http://www.w3.org/2000/svg'
  const STREETS = 'M-20 158H380M96 -20V320M240 -20V320M-20 60 170 74 380 40M150 74V158M190 158V320M-20 236 200 226 380 250M300 40V250M40 158V320M240 104H380M-20 110H96'
  const point = (p: P) => ({ latLng: { lat: () => p.lat, lng: () => p.lng } })
  class Map {
    el: HTMLElement
    center: P
    zoom: number
    on: Record<string, Fn[]> = {}
    layers = new Set<{ draw(): void }>()
    constructor(el: HTMLElement, options: Record<string, any>) {
      this.el = el
      this.center = options.center
      this.zoom = options.zoom
      seen.made.push({ colorScheme: options.colorScheme, clickableIcons: options.clickableIcons, zoomControl: options.zoomControl === true })
      el.style.cssText += 'position:absolute;inset:0;overflow:hidden;background:#152a50;touch-action:none'
      if (getComputedStyle(el.parentElement!).position === 'static') el.style.position = 'relative'
      el.innerHTML = `<svg viewBox="0 6 360 280" preserveAspectRatio="xMidYMid slice" style="position:absolute;inset:0;width:100%;height:100%"><rect x="104" y="166" width="78" height="54" rx="3" fill="#173a4a"/><path d="${STREETS}" fill="none" stroke="#2c4a7d" stroke-width="7"/><path d="M-20 158H380M240 -20V320" fill="none" stroke="#3a5c96" stroke-width="11"/></svg>
        <span style="position:absolute;top:8px;left:8px;background:#0a1f44cc;color:#a9b9da;font-size:11px;line-height:20px;padding:0 6px;border-radius:4px">Stand-in, not Google's map</span>
        <span data-logo style="position:absolute;bottom:4px;left:6px;background:#0a1f44b3;color:#fff;font-size:11px;line-height:18px;padding:0 6px;border-radius:4px">[Google's logo]</span>
        <span data-terms style="position:absolute;bottom:4px;right:6px;background:#0a1f44b3;color:#fff;font-size:10px;line-height:16px;padding:0 6px;border-radius:4px">[Google's map terms]</span>`
      el.addEventListener('click', (e) => {
        const r = el.getBoundingClientRect()
        this.tell('click', this.pointAt(e.clientX - r.left, e.clientY - r.top))
      })
      new ResizeObserver(() => this.draw()).observe(el)
      if (draws) setTimeout(() => this.tell('tilesloaded', this.center), 50)
    }
    private k() {
      return (256 * 2 ** this.zoom) / 360
    }
    at(p: P) {
      const cos = Math.cos((this.center.lat * Math.PI) / 180)
      return { x: this.el.clientWidth / 2 + (p.lng - this.center.lng) * this.k(), y: this.el.clientHeight / 2 - ((p.lat - this.center.lat) * this.k()) / cos }
    }
    pointAt(x: number, y: number): P {
      const cos = Math.cos((this.center.lat * Math.PI) / 180)
      return { lat: this.center.lat - ((y - this.el.clientHeight / 2) * cos) / this.k(), lng: this.center.lng + (x - this.el.clientWidth / 2) / this.k() }
    }
    draw() {
      this.layers.forEach((l) => l.draw())
    }
    tell(event: string, p: P) {
      this.on[event]?.forEach((fn) => fn(point(p)))
    }
    addListener(event: string, fn: Fn) {
      ;(this.on[event] ??= []).push(fn)
      return { remove: () => (this.on[event] = this.on[event].filter((f) => f !== fn)) }
    }
    setCenter(p: P) {
      this.center = p
      this.draw()
    }
    panTo(p: P) {
      seen.pans.push(p)
      this.setCenter(p)
    }
    getZoom() {
      return this.zoom
    }
    setZoom(z: number) {
      this.zoom = z
      this.draw()
    }
    getBounds() {
      return { contains: (p: P) => { const { x, y } = this.at(p); return x >= 0 && y >= 0 && x <= this.el.clientWidth && y <= this.el.clientHeight } }
    }
    fitBounds(b: Bounds, pad: { top: number; right: number; bottom: number; left: number }) {
      const mid = { lat: (b.n + b.s) / 2, lng: (b.e + b.w) / 2 }
      const cos = Math.cos((mid.lat * Math.PI) / 180)
      const kx = (this.el.clientWidth - pad.left - pad.right) / Math.max(b.e - b.w, 1e-5)
      const ky = ((this.el.clientHeight - pad.top - pad.bottom) * cos) / Math.max(b.n - b.s, 1e-5)
      this.zoom = Math.min(18, Math.log2((Math.min(kx, ky) * 360) / 256))
      this.center = mid
      this.setCenter(this.pointAt(this.el.clientWidth / 2 + (pad.right - pad.left) / 2, this.el.clientHeight / 2 + (pad.bottom - pad.top) / 2))
    }
  }
  class Bounds {
    n = -90
    s = 90
    e = -180
    w = 180
    extend(p: P) {
      this.n = Math.max(this.n, p.lat)
      this.s = Math.min(this.s, p.lat)
      this.e = Math.max(this.e, p.lng)
      this.w = Math.min(this.w, p.lng)
      return this
    }
  }
  class Marker {
    img = document.createElement('img')
    map: Map | null
    on: Record<string, Fn[]> = {}
    private o: Record<string, any>
    constructor(o: Record<string, any>) {
      this.o = o
      this.map = o.map
      this.img.src = o.icon.url
      this.img.alt = ''
      this.img.dataset.marker = o.title ?? 'me'
      this.img.draggable = false
      this.img.style.cssText = `position:absolute;max-width:none;width:${o.icon.scaledSize.width}px;height:${o.icon.scaledSize.height}px;z-index:${100 + (o.zIndex ?? 1)};${o.draggable ? '' : 'pointer-events:none'}`
      this.map!.el.append(this.img)
      this.map!.layers.add(this)
      this.draw()
      if (o.draggable) {
        this.img.addEventListener('click', (e) => e.stopPropagation())
        this.img.addEventListener('pointerdown', (down) => {
          this.img.setPointerCapture(down.pointerId)
          const from = this.map!.at(this.o.position)
          const move = (e: PointerEvent) => {
            this.o.position = this.map!.pointAt(from.x + e.clientX - down.clientX, from.y + e.clientY - down.clientY)
            this.draw()
          }
          this.img.addEventListener('pointermove', move)
          this.img.addEventListener('pointerup', () => {
            this.img.removeEventListener('pointermove', move)
            this.on.dragend?.forEach((fn) => fn(point(this.o.position)))
          }, { once: true })
        })
      }
    }
    draw() {
      if (!this.map) return
      const { x, y } = this.map.at(this.o.position)
      this.img.style.left = `${x - this.o.icon.anchor.x}px`
      this.img.style.top = `${y - this.o.icon.anchor.y}px`
    }
    setPosition(p: P) {
      this.o.position = p
      this.draw()
    }
    setMap(m: Map | null) {
      if (m) return
      this.map?.layers.delete(this)
      this.map = null
      this.img.remove()
    }
    addListener(event: string, fn: Fn) {
      ;(this.on[event] ??= []).push(fn)
      return { remove: () => {} }
    }
  }
  class Polyline {
    svg = document.createElementNS(SVG, 'svg')
    map: Map | null
    private o: Record<string, any>
    constructor(o: Record<string, any>) {
      this.o = o
      this.map = o.map
      seen.lines++
      this.svg.dataset.line = ''
      this.svg.style.cssText = `position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:${o.zIndex ?? 0}`
      this.map!.el.append(this.svg)
      this.map!.layers.add(this)
      this.draw()
    }
    draw() {
      const pts = this.o.path.map((p: P) => { const a = this.map!.at(p); return `${a.x.toFixed(1)},${a.y.toFixed(1)}` }).join(' ')
      this.svg.innerHTML = `<polyline points="${pts}" fill="none" stroke="${this.o.strokeColor}" stroke-width="${this.o.strokeWeight}" stroke-linecap="round" stroke-linejoin="round"/>`
    }
    setMap(m: Map | null) {
      if (m) return
      this.map?.layers.delete(this)
      this.svg.remove()
    }
  }
  class Size {
    width: number
    height: number
    constructor(width: number, height: number) {
      this.width = width
      this.height = height
    }
  }
  class Point {
    x: number
    y: number
    constructor(x: number, y: number) {
      this.x = x
      this.y = y
    }
  }
  const parts: Record<string, object> = { core: { LatLngBounds: Bounds, Size, Point }, maps: { Map, Polyline }, marker: { Marker } }
  w.google = { ...(w.google ?? {}), maps: { importLibrary: async (name: string) => parts[name] } }
  w.clozestMapReady()
}

/** How Google answers for its map: as ever, not at all (no connection to it), with a refused key a moment after the map is there, or with a map that is never drawn. */
export class FakeMap {
  mode: 'ok' | 'down' | 'refused' | 'slow' | 'blank' = 'ok'
  /** The script's addresses asked for */
  asked: URL[] = []

  async attach(context: BrowserContext) {
    await context.route('https://maps.googleapis.com/**', async (route) => {
      this.asked.push(new URL(route.request().url()))
      if (this.mode === 'down') return route.abort('connectionreset')
      if (this.mode === 'slow') await new Promise((r) => setTimeout(r, 3_000))
      const body = `(${fake.toString()})(${this.mode !== 'refused' && this.mode !== 'blank'});${this.mode === 'refused' ? 'setTimeout(() => window.gm_authFailure(), 300)' : ''}`
      return route.fulfill({ status: 200, contentType: 'text/javascript', body }).catch(() => {})
    })
  }
}

/** What was made on the stand-in: each map's options, where it was moved to, how many lines were drawn. */
export const mapsMade = (page: Page) =>
  page.evaluate(() => (window as unknown as { __maps?: { made: { colorScheme: string; clickableIcons: boolean; zoomControl: boolean }[]; pans: { lat: number; lng: number }[]; lines: number } }).__maps ?? { made: [], pans: [], lines: 0 })

/** Points as Google encodes a line (precision 5). */
export function encodeLine(points: { lat: number; lng: number }[]): string {
  let out = ''
  let before = [0, 0]
  for (const p of points) {
    const now = [Math.round(p.lat * 1e5), Math.round(p.lng * 1e5)]
    for (const i of [0, 1]) {
      const d = now[i] - before[i]
      let v = d < 0 ? ~(d << 1) : d << 1
      while (v >= 0x20) {
        out += String.fromCharCode((0x20 | (v & 0x1f)) + 63)
        v >>= 5
      }
      out += String.fromCharCode(v + 63)
    }
    before = now
  }
  return out
}
