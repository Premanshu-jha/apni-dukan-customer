/*
 * The salon's photo, as a card uses it: whether it can be shown at all, where it sits in its place, and how an
 * ordinary photo (tube light, a dark corner) is pulled together with the card's colours. A good photo is left as it is.
 */
import type { Spot } from './designs'
import type { DesignName } from './types'

/** Darkest and lightest points (3% and 97%) of red, green, blue and of the brightness, each 0 to 1 */
export type Levels = [red: [number, number], green: [number, number], blue: [number, number], light: [number, number]]

export interface CardPhoto {
  image: HTMLImageElement
  url: string
  width: number
  height: number
  /** False when the photo can be shown but not read (the store sent no permission): no toning, no shared picture */
  readable: boolean
  levels: Levels | null
}

/** Smaller than this on its short side and a photo is only a blur on a card */
export const TINY = 200
/** A frame with no light and dark in it at all: a closed shutter, a black or a blank frame */
const FLAT = 0.12

export function levelsOf(data: Uint8ClampedArray): Levels {
  const counts = [0, 1, 2, 3].map(() => new Uint32Array(256))
  for (let i = 0; i < data.length; i += 4) {
    counts[0][data[i]]++
    counts[1][data[i + 1]]++
    counts[2][data[i + 2]]++
    counts[3][Math.round(0.213 * data[i] + 0.715 * data[i + 1] + 0.072 * data[i + 2])]++
  }
  const total = data.length / 4
  const at = (c: Uint32Array, share: number) => {
    let seen = 0
    for (let v = 0; v < 256; v++) {
      seen += c[v]
      if (seen >= total * share) return v / 255
    }
    return 1
  }
  return counts.map((c) => [at(c, 0.03), at(c, 0.97)]) as Levels
}

/** Can this photo carry a design? Too small, or nothing in it: the drawn card stands in. */
export const usable = (p: Pick<CardPhoto, 'width' | 'height' | 'levels'>) =>
  Math.min(p.width, p.height) >= TINY && (!p.levels || p.levels[3][1] - p.levels[3][0] >= FLAT)

/** The photo a card shows: the owner's own picture as it is, a design's photo only when it can carry one. */
export const forDesign = (photo: CardPhoto | null, design: DesignName | 'mirror') => (photo && (design === 'own' || usable(photo)) ? photo : null)

/** An ordinary photo: one whose own dark and light use less than three quarters of the range. */
export const needsTone = (levels: Levels) => levels.slice(0, 3).some(([lo, hi]) => hi - lo < 0.75)

/**
 * The designer's toning, on the photo's own pixels (so the screen and the shared picture are the same on every phone):
 * each colour's dark and light are stretched to the full range (tube light's green goes), a gentle lift, a little
 * more colour, then a light tint of the card's two colours. Skin keeps its own colour.
 */
export function tonePixels(data: Uint8ClampedArray, levels: Levels, tint: [string, string, number]): void {
  const [dark, light, amount] = tint
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
  const a = rgb(dark)
  const b = rgb(light)
  const lift = [0, 0.24, 0.52, 0.79, 1]
  const stretch = [0, 1, 2].map((c) => {
    const [lo, hi] = levels[c]
    // Never stretched more than 2.5 times: a very dark photo would turn to noise
    const k = Math.min(2.5, 0.94 / Math.max(hi - lo, 0.01))
    return Float32Array.from({ length: 256 }, (_, v) => {
      const s = Math.min(1, Math.max(0, (v / 255 - lo) * k + 0.03))
      const i = Math.min(3, Math.floor(s * 4))
      return lift[i] + (lift[i + 1] - lift[i]) * (s * 4 - i)
    })
  })
  for (let i = 0; i < data.length; i += 4) {
    const r = stretch[0][data[i]]
    const g = stretch[1][data[i + 1]]
    const bl = stretch[2][data[i + 2]]
    const grey = 0.213 * r + 0.715 * g + 0.072 * bl
    const s = [r, g, bl].map((v) => Math.min(1, Math.max(0, grey + 1.25 * (v - grey))))
    const luma = 0.213 * s[0] + 0.715 * s[1] + 0.072 * s[2]
    for (let c = 0; c < 3; c++) data[i + c] = ((1 - amount) * s[c] + amount * (a[c] + (b[c] - a[c]) * luma)) * 255
  }
}

/** Where a photo sits to fill its place: cut evenly at the sides, mostly from the bottom (faces are near the top). */
export function fill(spot: Pick<Spot, 'x' | 'y' | 'w' | 'h'>, width: number, height: number) {
  const k = Math.max(spot.w / width, spot.h / height)
  return { x: spot.x + (spot.w - width * k) / 2, y: spot.y + (spot.h - height * k) * 0.2, width: width * k, height: height * k }
}

const load = (url: string, anonymous: boolean) =>
  new Promise<HTMLImageElement>((ok, fail) => {
    const image = new Image()
    if (anonymous) image.crossOrigin = 'anonymous'
    image.onload = () => ok(image)
    image.onerror = () => fail(new Error('photo'))
    image.src = url
  })

function canvasOf(image: HTMLImageElement, longest: number) {
  const k = Math.min(1, longest / Math.max(image.naturalWidth, image.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.naturalWidth * k))
  canvas.height = Math.max(1, Math.round(image.naturalHeight * k))
  const pen = canvas.getContext('2d', { willReadFrequently: true })!
  pen.drawImage(image, 0, 0, canvas.width, canvas.height)
  return { canvas, pen }
}

async function read(source: string | Blob): Promise<CardPhoto> {
  const url = typeof source === 'string' ? source : URL.createObjectURL(source)
  let readable = true
  let image: HTMLImageElement
  try {
    image = await load(url, true)
  } catch {
    // Shown without reading it, where the photo's store gives no permission to read
    image = await load(url, false)
    readable = false
  }
  let levels: Levels | null = null
  if (readable) {
    try {
      const { canvas, pen } = canvasOf(image, 200)
      levels = levelsOf(pen.getImageData(0, 0, canvas.width, canvas.height).data)
    } catch {
      readable = false
    }
  }
  return { image, url, width: image.naturalWidth, height: image.naturalHeight, readable, levels }
}

const kept = new Map<string | Blob, Promise<CardPhoto | null>>()

/**
 * The photo, or null when it can't be shown. The last few are kept, so the small cards in a row
 * don't read the same photo again; a failure is not kept (no internet now, a photo later).
 */
export function loadPhoto(source: string | Blob): Promise<CardPhoto | null> {
  let found = kept.get(source)
  if (!found) {
    found = read(source).catch(() => {
      kept.delete(source)
      return null
    })
    kept.set(source, found)
    if (kept.size > 8) kept.delete(kept.keys().next().value!)
  }
  return found
}

const toned = new WeakMap<CardPhoto, Map<string, HTMLCanvasElement>>()

/** The photo to draw for a card: toned in the card's colours when it is an ordinary one, else as it is. */
export function photoFor(photo: CardPhoto, tint: [string, string, number] | undefined): HTMLImageElement | HTMLCanvasElement {
  if (!tint || !photo.readable || !photo.levels || !needsTone(photo.levels)) return photo.image
  let made = toned.get(photo)
  if (!made) toned.set(photo, (made = new Map()))
  let canvas = made.get(tint.join())
  if (!canvas) {
    const small = canvasOf(photo.image, 1200)
    const pixels = small.pen.getImageData(0, 0, small.canvas.width, small.canvas.height)
    tonePixels(pixels.data, photo.levels, tint)
    small.pen.putImageData(pixels, 0, 0)
    made.set(tint.join(), (canvas = small.canvas))
  }
  return canvas
}
