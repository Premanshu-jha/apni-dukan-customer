import { useLayoutEffect, useRef, type MouseEvent } from 'react'
import { fade, still } from '../../components/motion/move'
import { copyPhoto, readyPhoto, seenBetween, type Box, type PhotoCopy } from '../../components/motion/PhotoGrow'

/**
 * A salon's photo grows from its card into the top of its page. The page opens at once, as always: this is a copy of the photo over
 * it. It always grows to the whole block, where the grey block stands, as only the page's answer says how many photos there are; then
 * it settles into the first of them. Back takes it away at once.
 */
const GROW_MS = 280
/** The photos' block, whatever their number (PhotoBlock.tsx) */
const BLOCK_PX = 240
const SETTLE_MS = 200
/** Over the page and its foot, under its top bar (z-10) */
const LAYER = 8
/** The second half of a double tap on a card falls on the page's photos: not on those, for so long. */
const TAP_MS = 300

let growing: { id: string; copy: PhotoCopy; claimed: boolean; since: number } | null = null
/** When a card was last tapped */
let tappedAt = -Infinity

function drop() {
  window.removeEventListener('popstate', drop)
  growing?.copy.drop()
  growing = null
}

/** The window's part between the bars that lie over the page now (`data-bar`). */
function betweenBars(): [number, number] {
  let [top, bottom] = [0, window.innerHeight]
  for (const bar of document.querySelectorAll<HTMLElement>('[data-bar]')) {
    const r = bar.getBoundingClientRect()
    // A bar still in its place further down the page covers nothing
    if (bar.dataset.bar === 'top' && r.top <= top + 1) top = Math.max(top, r.bottom)
    if (bar.dataset.bar === 'bottom' && r.bottom >= window.innerHeight - 1) bottom = Math.min(bottom, r.top)
  }
  return [top, bottom]
}

const tall = (p: { width: number; height: number }) => p.height > p.width

/** A finger is on a card: its photo is got ready, should it be a tap. */
export function aboutToGrow(e: { currentTarget: HTMLElement }): void {
  if (!still()) readyPhoto(e.currentTarget.querySelector('img'))
}

/** A card is tapped: its photo is ready to grow, when it is loaded and at least half of it is seen. */
export function growFrom(e: MouseEvent<HTMLElement>, id: string): void {
  drop()
  // Another tab, or another window: this page stays
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  tappedAt = performance.now()
  if (still()) return
  const img = e.currentTarget.querySelector<HTMLImageElement>('img')
  if (!img?.complete || img.naturalWidth === 0) return
  const r = img.getBoundingClientRect()
  const box: Box = { left: r.left, top: r.top, width: r.width, height: r.height }
  const seen = seenBetween(box, ...betweenBars())
  if (!seen || seen.height < box.height / 2) return
  const copy = copyPhoto(img, { box, seen, crop: [0.5, 0.3], round: seen.top > box.top ? '0px' : '15px 15px 0px 0px' }, { z: LAYER, shade: true })
  const mine = { id, copy, claimed: false, since: 0 }
  growing = mine
  window.addEventListener('popstate', drop)
  // The page never came (a sign-in, an error)
  setTimeout(() => growing === mine && !mine.claimed && drop(), 1000)
}

/** On the salon's page: grows the photo of the card that opened it, and settles it once the page is read. */
export function useGrowingPhoto(id: string, { ready, failed }: { ready: boolean; failed: boolean }): { tooSoon: () => boolean } {
  const opened = useRef(-Infinity)
  useLayoutEffect(() => {
    // Opened by a tap on a card just now
    const byCard = performance.now() - tappedAt < 1000
    opened.current = byCard ? performance.now() : -Infinity
    // The page kept the list's scroll place, as far as its grey shapes reach, and the photo's top hid behind the bar
    if (byCard) void window.scrollTo(0, 0)
    const mine = growing
    if (!mine || mine.id !== id) return
    const place = document.querySelector<HTMLElement>('[data-photo-place]')
    if (!place) {
      drop()
      return
    }
    mine.claimed = true
    mine.since = performance.now()
    mine.copy.follow()
    const r = place.getBoundingClientRect()
    void mine.copy.to({ box: { left: r.left, top: r.top, width: r.width, height: BLOCK_PX }, crop: [0.5, tall(mine.copy) ? 0.3 : 0.1], round: '0px' }, GROW_MS)
    // The page round it comes softly; its bar is there from the first frame, only the words in it fade
    const page = document.querySelector('[data-screen]')
    const soft = (el: HTMLElement, ms: number) => void fade(el, 1, ms, 0).then((there) => there && (el.style.opacity = ''))
    const main = page?.querySelector<HTMLElement>('main')
    if (main) soft(main, 200)
    for (const el of page?.querySelectorAll<HTMLElement>('header > *') ?? []) soft(el, 120)
    return () => {
      mine.claimed = false
      // Left for another screen: gone before anything is drawn (React's double start in development takes it up again)
      queueMicrotask(() => growing === mine && !mine.claimed && drop())
    }
  }, [id])
  useLayoutEffect(() => {
    const mine = growing
    if (!mine || mine.id !== id || !(ready || failed)) return
    let gone = false
    const over = () => growing === mine && drop()
    if (failed) {
      void mine.copy.fade(150).then(over)
      return
    }
    const timer = setTimeout(async () => {
      const tile = document.querySelector<HTMLImageElement>('[data-photo-place] [data-photos] img')
      if (!tile) {
        await mine.copy.fade(150)
        over()
        return
      }
      const r = tile.getBoundingClientRect()
      const [x, y] = getComputedStyle(tile).objectPosition.split(' ').map((v) => parseFloat(v) / 100)
      // Not loaded yet, a tall photo's tile doesn't know that it is one
      const crop: [number, number] = [x, y === 0.1 && tall(mine.copy) ? 0.3 : y]
      const there = await mine.copy.to({ box: { left: r.left, top: r.top, width: r.width, height: r.height }, crop, round: '0px' }, SETTLE_MS)
      if (gone || !there) return
      // The tile's own photo is still on its way: the copy stands for it
      if (tile.complete) over()
      else {
        for (const event of ['load', 'error']) tile.addEventListener(event, over, { once: true })
        // A refresh with another address for it puts another tile in its place, and this one never loads
        new MutationObserver((_, seen) => {
          if (tile.isConnected && growing === mine) return
          seen.disconnect()
          over()
        }).observe(tile.closest('[data-photo-place]')!, { childList: true, subtree: true })
      }
    }, Math.max(0, mine.since + GROW_MS - performance.now()))
    return () => {
      gone = true
      clearTimeout(timer)
    }
  }, [id, ready, failed])
  return { tooSoon: () => performance.now() - opened.current < TAP_MS }
}
