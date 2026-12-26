import { metresBetween } from './addressPin'
import type { Point } from './googleMap'

/** Under this the salon's board can be seen: "You're almost there". It ends only a little further away, so it doesn't flicker. */
export const NEAR_METRES = 50
export const NEAR_ENDS_METRES = 80
/** This far from the line they have left the way. */
export const OFF_WAY_METRES = 200
/** A phone less sure than this: "Your location isn't exact." */
export const ROUGH_METRES = 100

/** Google's encoded line (precision 5) as points. */
export function pointsOf(line: string): Point[] {
  const out: Point[] = []
  let i = 0
  let lat = 0
  let lng = 0
  const next = () => {
    let shift = 0
    let value = 0
    let byte: number
    do {
      byte = line.charCodeAt(i++) - 63
      value |= (byte & 31) << shift
      shift += 5
    } while (byte >= 32)
    return value & 1 ? ~(value >> 1) : value >> 1
  }
  while (i < line.length) {
    lat += next()
    lng += next()
    out.push({ lat: lat / 1e5, lng: lng / 1e5 })
  }
  return out
}

const RAD = Math.PI / 180

/** Which way it is from a to b, in degrees from north. */
export function bearing(a: Point, b: Point): number {
  const dLng = (b.lng - a.lng) * RAD
  const y = Math.sin(dLng) * Math.cos(b.lat * RAD)
  const x = Math.cos(a.lat * RAD) * Math.sin(b.lat * RAD) - Math.sin(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos(dLng)
  return (Math.atan2(y, x) / RAD + 360) % 360
}

const SIDES = ['north', 'northEast', 'east', 'southEast', 'south', 'southWest', 'west', 'northWest'] as const
/** The words' key for that direction. */
export const sideOf = (degrees: number): string => `way.${SIDES[Math.round(degrees / 45) % 8]}`

/** How far a point is from the drawn line, in metres (flat ground: right for a town). */
export function metresFromLine(p: Point, line: Point[]): number {
  if (line.length === 0) return Infinity
  if (line.length === 1) return metresBetween(p, line[0])
  const kx = Math.cos(p.lat * RAD)
  let best = Infinity
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]].map((q) => ({ x: (q.lng - p.lng) * kx, y: q.lat - p.lat }))
    const dx = b.x - a.x
    const dy = b.y - a.y
    const on = Math.min(1, Math.max(0, -(a.x * dx + a.y * dy) / (dx * dx + dy * dy || 1)))
    best = Math.min(best, Math.hypot(a.x + on * dx, a.y + on * dy))
  }
  return Math.round(best * RAD * 6_371_000)
}

/** A point moved by that many pixels of the map at this zoom (one press of an arrow key). */
export function movedBy(p: Point, east: number, south: number, zoom: number): Point {
  const degrees = 360 / (256 * 2 ** zoom)
  return { lat: p.lat - south * degrees * Math.cos(p.lat * RAD), lng: p.lng + east * degrees }
}
