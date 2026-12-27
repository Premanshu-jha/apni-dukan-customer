import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useT } from '../../i18n'

/** Elements that banners rendered further down Home (they need the phone's location) are moved into. */
const Slots = createContext<Record<string, HTMLElement | null>>({})
/** Whether a note stands above the salons now: the list's own first-time hint then waits. */
const Shown = createContext(false)
export const useBannerShown = (): boolean => useContext(Shown)

/**
 * Home's notes and tips above the salons (verify your email, rough location, how booking works, the visit tip, save
 * as Home): at most ONE shows, the first one pending in this order (the most important first). The others wait behind
 * a small "2 more things" row that opens them. Each banner still decides for itself whether it is pending (it renders
 * nothing when it isn't); this only counts the ones that drew something. A `slot` item is filled from further down
 * the screen with <IntoBannerSlot>.
 */
export function BannerStack({ items, aside = false, children }: {
  items: Array<{ key: string; node?: ReactNode; slot?: boolean }>
  /** Out of sight for now (while the customer searches), nothing dismissed */
  aside?: boolean
  children?: ReactNode
}) {
  const t = useT()
  const box = useRef<HTMLDivElement>(null)
  const [pending, setPending] = useState<string[]>([])
  const [open, setOpen] = useState(false)
  const [slots, setSlots] = useState<Record<string, HTMLElement | null>>({})
  // One callback per slot, kept, so React calls it only when the element comes or goes
  const slotRefs = useRef<Record<string, (el: HTMLElement | null) => void>>({})
  const slotRef = (key: string) =>
    (slotRefs.current[key] ??= (el) => setSlots((s) => (s[key] === el ? s : { ...s, [key]: el })))

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const read = () => {
      const now = [...el.querySelectorAll<HTMLElement>(':scope > [data-banner]')]
        .filter((w) => w.childNodes.length > 0)
        .map((w) => w.dataset.banner!)
      setPending((before) => (before.join() === now.join() ? before : now))
    }
    read()
    // A banner can appear or go later (the account loads, a tip is dismissed)
    const watch = new MutationObserver(read)
    watch.observe(el, { childList: true, subtree: true })
    return () => watch.disconnect()
  }, [])

  const more = pending.length - 1
  return (
    <Slots.Provider value={slots}>
      <div ref={box} hidden={aside || pending.length === 0} className="peer/banners flex flex-col gap-3" data-testid="home-banners">
        {/* Hidden while nothing is pending, so the page's gap above the salons isn't spent on an empty box */}
        {items.map(({ key, node, slot }) => (
          <div
            key={key}
            data-banner={key}
            hidden={!(open || pending[0] === key)}
            className="empty:hidden"
            ref={slot ? slotRef(key) : undefined}
          >
            {node}
          </div>
        ))}
      </div>
      {more > 0 && !aside && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="-mt-1 flex min-h-12 items-center gap-2 self-start rounded-full px-2 text-sm font-semibold text-link hover:bg-raised"
        >
          <span aria-hidden className={`transition-transform motion-reduce:transition-none ${open ? '-rotate-90' : 'rotate-90'}`}>›</span>
          {open ? t('home.fewerThings') : t('home.moreThings', { count: more })}
        </button>
      )}
      <Shown.Provider value={!aside && pending.length > 0}>{children}</Shown.Provider>
    </Slots.Provider>
  )
}

/** Draws a banner into Home's banner stack (above the salons) from further down the screen. */
export function IntoBannerSlot({ name, children }: { name: string; children: ReactNode }) {
  const el = useContext(Slots)[name]
  return el ? createPortal(children, el) : null
}
