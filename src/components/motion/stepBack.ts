import { EASE_IN, EASE_OUT, fade, move, still } from './move'

/** How a panel comes and what the screen behind it does meanwhile. */
export interface StepBack {
  /** The screen's size behind the panel; 1: it only gets dark (over a photo, a card or a live map) */
  scale: number
  /** Its corners then, in px */
  radius: number
  inMs: number
  outMs: number
  /** Up from the bottom edge and down again; or a short rise, solid from its first frame, and gone at once: its text never lies over the page's */
  enter: 'slide' | 'rise'
  /** How dark, as an opacity */
  dim: number
}

/** The screen that stands back now (`[data-screen]`, the app's column), how to cut it afresh, and how to put everything as it was. */
let behind: { screen: HTMLElement; place: () => void; clear: () => void } | null = null
/** A panel on its way out: only a drawing of it. */
let ghost: { of: Element; box: HTMLElement; dim: HTMLElement; at: number } | null = null

const RISE_PX = 24
const DIALOG = '[role="dialog"][aria-modal="true"]'
/** The first one that isn't kept out of sight (`inert`: a screen held while something else is asked). */
const inUse = <E extends Element>(css: string, not?: Element) => Array.from(document.querySelectorAll<E>(css)).find((el) => el !== not && !el.closest('[inert]'))

function screenBack(screen: HTMLElement, { scale, radius, inMs }: StepBack) {
  if (behind && behind.screen !== screen) behind.clear()
  if (!behind) {
    const top = screen.getBoundingClientRect().top + window.scrollY
    const { height } = document.body.style
    let placed = ''
    const place = () => {
      const y = Math.max(0, window.scrollY - top)
      const [seen, high] = [window.innerHeight, screen.offsetHeight]
      if (placed === `${y} ${seen} ${high}`) return
      placed = `${y} ${seen} ${high}`
      // From the middle of what is seen, not of the long page; cut to what is seen, or rows scrolled away show above the bar
      screen.style.transformOrigin = `50% ${y + seen / 2}px`
      screen.style.clipPath = `inset(${y > 0 ? Math.ceil(y) + 1 : 0}px 0px ${Math.max(0, high - y - seen)}px 0px round ${radius}px)`
    }
    // A list that gets shorter behind the panel (a filter, another screen) sends no scroll: the old cut would leave nothing of it.
    // Told after the layout and before it is drawn; neither the cut nor the size it stands back to changes the height, so it can't go round
    const grown = typeof ResizeObserver === 'function' ? new ResizeObserver(place) : null
    const clear = () => {
      grown?.disconnect()
      gap.remove()
      window.removeEventListener('scroll', place)
      window.removeEventListener('resize', place)
      void move(screen, { transform: 'none' }, 0)
      for (const k of ['transform', 'transformOrigin', 'clipPath', 'background', 'willChange'] as const) screen.style[k] = ''
      delete screen.dataset.behind
      document.body.style.height = height
      behind = null
    }
    // A smaller screen makes the page shorter, and near its bottom the browser would then move the scroll: the page keeps its height
    document.body.style.height = `${document.documentElement.scrollHeight + 1}px`
    // The gap round it: a layer under the page. Another background on the page itself would work out every style on it again
    const gap = document.createElement('div')
    gap.setAttribute('aria-hidden', 'true')
    gap.dataset.gap = ''
    gap.style.cssText = 'position:fixed;inset:0;z-index:-1;pointer-events:none;background:var(--color-scrim)'
    document.body.append(gap)
    screen.dataset.behind = ''
    screen.style.background = 'var(--color-bg)'
    screen.style.willChange = 'transform'
    screen.style.transform = 'scale(1)'
    place()
    grown?.observe(screen)
    window.addEventListener('scroll', place, { passive: true })
    window.addEventListener('resize', place)
    behind = { screen, place, clear }
  }
  void move(screen, { transform: `scale(${scale})` }, inMs, { ease: EASE_IN })
}

function screenForward(outMs: number) {
  const now = behind
  if (!now) return
  // What closed the panel may have made the page shorter in the same moment
  if (now.screen.isConnected) now.place()
  void move(now.screen, { transform: 'scale(1)' }, still() ? 0 : outMs, { ease: EASE_IN }).then((there) => {
    if (there && behind === now) now.clear()
  })
  // Another screen has come meanwhile: nothing is left to put back slowly. Or a full-screen part (a camera, a photo) has come in this
  // one in the panel's place: a screen that is still scaled would hold it in the wrong place
  requestAnimationFrame(() => {
    if (behind === now && (!now.screen.isConnected || now.screen.querySelector(DIALOG))) now.clear()
  })
}

/**
 * For whatever measures or scrolls the page while a panel is open or closing: the screen has its own size for that moment, or every
 * distance would be `scale` too short. Nothing of it is drawn: the movement goes on from where it is.
 */
export function atFullSize<T>(act: () => T): T {
  const now = behind
  if (!now) return act()
  const { transform } = now.screen.style
  // "important" stands above a movement that is playing
  now.screen.style.setProperty('transform', 'none', 'important')
  try {
    return act()
  } finally {
    now.screen.style.setProperty('transform', transform)
    now.place()
  }
}

/** What a copy of the elements doesn't have by itself: how far lists are scrolled, and what was typed. */
function sameState(from: Element, to: Element) {
  const [a, b] = [from.querySelectorAll('*'), to.querySelectorAll('*')]
  a.forEach((x, i) => {
    const y = b[i]
    if (!y) return
    if (x.scrollTop || x.scrollLeft) y.scrollTo(x.scrollLeft, x.scrollTop)
    if ((x instanceof HTMLInputElement && y instanceof HTMLInputElement) || (x instanceof HTMLTextAreaElement && y instanceof HTMLTextAreaElement) || (x instanceof HTMLSelectElement && y instanceof HTMLSelectElement)) {
      if (x instanceof HTMLInputElement && x.type === 'file') return
      y.value = x.value
      if (x instanceof HTMLInputElement && y instanceof HTMLInputElement) y.checked = x.checked
    }
  })
}

/**
 * A panel that has just been drawn comes in, and the screen behind steps back. Answers what to do when it goes: the real panel is
 * then gone at once (no dialog, no taps, the next Back is the screen's own), and only a drawing of it leaves.
 * @param box   the whole layer, a direct child of the body: a scaled screen would move it otherwise
 * @param panel the panel in it
 * @param dim   the dark part in it, behind the panel
 */
export function panelIn(box: HTMLElement, panel: HTMLElement, dim: HTMLElement, how: StepBack): () => void {
  const path = window.location.pathname
  const old = ghost
  const dark = old && old.of !== box ? Number(getComputedStyle(old.dim).opacity) : 0
  // One panel in the place of another, in the same moment: it is simply there, as before
  const instead = old !== null && old.of !== box && performance.now() - old.at < 50
  old?.box.remove()
  ghost = null
  const screen = inUse<HTMLElement>('[data-screen]')
  const over = inUse(DIALOG, panel) !== undefined
  if (!still() && screen && !over && how.scale < 1) screenBack(screen, how)
  void fade(dim, how.dim, how.inMs, dark)
  if (!instead) {
    void move(panel, { transform: 'none' }, how.inMs, { ease: EASE_IN, from: { transform: how.enter === 'slide' ? 'translateY(100%)' : `translateY(${RISE_PX}px)` } })
  }
  return () => {
    // Its screen went with it, to another address or out of sight: nothing of it leaves slowly over the one that is on now
    const alone = window.location.pathname === path && !box.closest('[inert]')
    if (!over) screenForward(alone ? how.outMs : 0)
    if (still() || !box.isConnected || !alone) return
    const [from, light] = [getComputedStyle(panel).transform, getComputedStyle(dim).opacity]
    const copy = box.cloneNode(true) as HTMLElement
    const [copyPanel, copyDim] = [match(box, panel, copy), match(box, dim, copy)]
    if (!copyPanel || !copyDim) return
    // A drawing: no dialog, nothing to find, focus or tap
    for (const el of [copy, ...copy.querySelectorAll('*')]) for (const a of ['id', 'for', 'name', 'role', 'aria-modal', 'aria-live', 'aria-label', 'data-opening', 'data-too-soon']) el.removeAttribute(a)
    copy.setAttribute('aria-hidden', 'true')
    copy.dataset.leaving = ''
    copy.inert = true
    copy.style.pointerEvents = 'none'
    document.body.append(copy)
    if (how.enter === 'rise') copyPanel.remove()
    else sameState(box, copy)
    const own = { of: box, box: copy, dim: copyDim, at: performance.now() }
    ghost = own
    const gone = [fade(copyDim, 0, how.outMs, Number(light))]
    if (how.enter === 'slide') gone.push(move(copyPanel, { transform: 'translateY(100%)' }, how.outMs, { ease: EASE_OUT, from: { transform: from } }))
    void Promise.all(gone).then(() => {
      copy.remove()
      if (ghost === own) ghost = null
    })
  }
}

/** The element of the copy that stands where `el` stands in the original. */
function match(root: Element, el: Element, copy: Element): HTMLElement | null {
  const at = Array.from(root.querySelectorAll('*')).indexOf(el)
  return at < 0 ? null : (copy.querySelectorAll('*')[at] as HTMLElement)
}
