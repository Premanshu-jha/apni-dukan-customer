import { EASE_IN, fade, move, type How } from './move'

/** A place on the screen, in px from the window's top left corner. */
export interface Box {
  left: number
  top: number
  width: number
  height: number
}
export interface PhotoPlace {
  /** Where the photo stands, filled as object-fit: cover does */
  box: Box
  /** The part of it that is seen (some of it behind a bar); all of it when left out */
  seen?: Box
  /** object-position, as parts of one: [0.5, 0.3] */
  crop: [number, number]
  /** The corners, as border-radius */
  round: string
}

/** Where a picture of this size stands to cover the box: one even scale, never two, so it can't stretch. */
export function cover(box: Box, width: number, height: number, [cropX, cropY]: [number, number]): { x: number; y: number; scale: number } {
  const scale = Math.max(box.width / width, box.height / height)
  return { x: box.left - (width * scale - box.width) * cropX, y: box.top - (height * scale - box.height) * cropY, scale }
}

/** How much of the box lies between these two heights of the window; null: nothing. */
export function seenBetween(box: Box, top: number, bottom: number): Box | null {
  const from = Math.max(box.top, top)
  const to = Math.min(box.top + box.height, bottom)
  return to > from ? { left: box.left, top: from, width: box.width, height: to - from } : null
}

/**
 * A finger is on a photo that would grow if this is a tap: its full size is got ready now, a good moment before the tap is one. Asked
 * for as early as `pointerdown`; nothing waits for it, and nothing is downloaded.
 */
export function readyPhoto(img: HTMLImageElement | null): void {
  if (img?.complete && img.naturalWidth > 0) void img.decode?.().catch(() => {})
}

export interface PhotoCopy {
  /** Its own size, to know a tall one */
  width: number
  height: number
  /** Moves on from where it is now. False: a newer movement took over, or it is gone */
  to: (place: PhotoPlace, ms: number, how?: How) => Promise<boolean>
  fade: (ms: number) => Promise<void>
  /** Gone at once */
  drop: () => void
  /** From now on it moves with the page when that is scrolled */
  follow: () => void
}

/** A canvas with a longer side than this isn't drawn on many phones: it stays empty. */
const CANVAS_MAX = 4096

/** A canvas' dots for a picture of w x h px, never over that limit: a very narrow, tall photo gets fewer, its shape stays. */
export function canvasSize(w: number, h: number, dots: number): { width: number; height: number } {
  const scale = Math.min(dots, CANVAS_MAX / Math.max(w, h))
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) }
}

/**
 * The same photo once more. A browser that has it on the screen has it for this one too, at once. Where it hasn't (its cache is off, or
 * full), it would be missing just when it should grow: then it is drawn from the one on the screen, which costs a few frames.
 */
function pictureOf(img: HTMLImageElement, w: number, h: number): HTMLElement {
  const again = document.createElement('img')
  again.alt = ''
  again.decoding = 'sync'
  again.src = img.currentSrc || img.src
  if (again.complete && again.naturalWidth > 0) return again
  const drawn = document.createElement('canvas')
  Object.assign(drawn, canvasSize(w, h, Math.min(window.devicePixelRatio || 1, 3)))
  drawn.getContext('2d')?.drawImage(img, 0, 0, drawn.width, drawn.height)
  return drawn
}

/** The window's corners, each a frame of its own as large as the screen: which side of it stands at the photo's right, which at its foot. */
const CORNERS = [
  { right: 0, foot: 0, round: (r: string) => `${r} 0px 0px 0px` },
  { right: 1, foot: 0, round: (r: string) => `0px ${r} 0px 0px` },
  { right: 1, foot: 1, round: (r: string) => `0px 0px ${r} 0px` },
  { right: 0, foot: 1, round: (r: string) => `0px 0px 0px ${r}` },
]

/**
 * A copy of a photo that is on the screen already, over the page, to grow into a larger place: the picture moves and scales evenly,
 * and a window opens round it. Nothing is downloaded and nothing waits for it. The page underneath is already the next one.
 *
 * The window is four frames, one in the other, each cutting at one corner, and like the picture they only ever move. So all of it runs
 * on the phone's drawing clock, also while the next page is being built. A clip-path would wait for that page and the picture would not:
 * it then slid out of its own window.
 * @param z     over the page, under its bars
 * @param shade the dark fade at the photo's foot, which goes first
 */
export function copyPhoto(img: HTMLImageElement, start: PhotoPlace, { z, shade = false }: { z: number; shade?: boolean }): PhotoCopy {
  const [width, height] = [img.naturalWidth, img.naturalHeight]
  const layer = document.createElement('div')
  layer.setAttribute('aria-hidden', 'true')
  layer.dataset.photoCopy = ''
  layer.style.cssText = `position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:${z}`
  const inside = (parent: HTMLElement, el: HTMLElement, css: string) => {
    el.style.cssText = `position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform;${css}`
    parent.append(el)
    return el
  }
  const frames: HTMLElement[] = []
  for (const _ of CORNERS) frames.push(inside(frames.at(-1) ?? layer, document.createElement('div'), 'width:100%;height:100%;overflow:hidden'))
  const last = frames[frames.length - 1]
  // In the size it is going to be shown: laid out in a large photo's own size, all of that would be worked out first
  const scale = Math.max(cover(start.box, width, height, start.crop).scale, Math.min(1, document.documentElement.clientWidth / width))
  const [w, h] = [width * scale, height * scale]
  const picture = pictureOf(img, w, h)
  inside(last, picture, `max-width:none;width:${w}px;height:${h}px`)
  document.body.append(layer)

  /** Every part's movement, and the frames' corners. */
  const look = ({ box, seen = box, crop, round }: PhotoPlace) => {
    const c = cover(box, width, height, crop)
    const [w, h] = [layer.clientWidth, layer.clientHeight]
    const radii = round.split(' ')
    let [x, y] = [0, 0]
    const parts = CORNERS.map((k, i) => {
      const at = [seen.left + k.right * (seen.width - w), seen.top + k.foot * (seen.height - h)]
      const transform = `translate(${at[0] - x}px, ${at[1] - y}px)`
      ;[x, y] = at
      return { transform, borderRadius: k.round(radii[i] ?? radii[0]) }
    })
    return { parts, picture: `translate(${c.x - x}px, ${c.y - y}px) scale(${c.scale / scale})` }
  }
  const first = look(start)
  let round = first.parts.map((p) => p.borderRadius)
  frames.forEach((el, i) => Object.assign(el.style, first.parts[i]))
  picture.style.transform = first.picture
  // Stands at the window's foot: the last frame's own corner is there
  const foot = shade ? document.createElement('i') : null
  if (foot) {
    const { box, seen = box } = start
    foot.style.cssText = `position:absolute;left:0;bottom:${seen.top + seen.height - box.top - box.height}px;width:100%;height:80px;background:linear-gradient(to top,var(--color-surface),color-mix(in srgb,var(--color-surface) 45%,transparent) 50%,transparent)`
    last.append(foot)
  }
  let scrolling: (() => void) | null = null
  const drop = () => {
    if (scrolling) window.removeEventListener('scroll', scrolling)
    scrolling = null
    layer.remove()
  }
  return {
    width,
    height,
    async to(place, ms, how = { ease: EASE_IN }) {
      if (!layer.isConnected) return false
      if (foot) void fade(foot, 0, Math.min(140, ms))
      const next = look(place)
      const was = round
      round = next.parts.map((p) => p.borderRadius)
      const there = await Promise.all([
        ...frames.flatMap((el, i) => {
          const { transform, borderRadius } = next.parts[i]
          // The corners alone wait for the page: a few px of a curve, never the photo
          return [move(el, { transform }, ms, how), ...(was[i] === borderRadius ? [] : [move(el, { borderRadius }, ms, how)])]
        }),
        move(picture, { transform: next.picture }, ms, how),
      ])
      return there.every(Boolean) && layer.isConnected
    },
    async fade(ms) {
      await fade(layer, 0, ms)
      drop()
    },
    drop,
    follow() {
      if (scrolling) return
      const at = window.scrollY
      scrolling = () => {
        layer.style.translate = `0 ${at - window.scrollY}px`
      }
      window.addEventListener('scroll', scrolling, { passive: true })
    },
  }
}
