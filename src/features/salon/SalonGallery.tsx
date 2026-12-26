import { useEffect, useRef, useState, type ReactNode } from 'react'
import { LineIcon } from '../../components/LineIcon'
import { NoPhoto } from '../../components/look'
import { useT } from '../../i18n'

/** The salon's card, shown whole as the first photo; `onOpen` opens it large. */
export interface GalleryCard {
  /** The salon's own photo: it may be taller than a drawn card, so its height is limited and it is shown whole */
  own?: { ai: boolean }
  slide: ReactNode
  onOpen: () => void
}

/**
 * The photos of a salon page, 208 px high: its front photo, then the inside ones in the order the owner set (2 to 6). Swipe along
 * them, or tap one to see it large (PhotoViewer). Only "1 / 4" stands on them, and nothing when there is one alone. None: the
 * band with the salon's first letters.
 */
export function SalonGallery({ urls, name, onOpen, card }: { urls: string[]; name: string; onOpen: (index: number) => void; card?: GalleryCard }) {
  const t = useT()
  const [at, setAt] = useState(0)
  const first = card ? 1 : 0
  const total = urls.length + first
  const photoLabel = (i: number) => t('look.photoOf', { at: i + 1, total })
  if (total === 0) return <NoPhoto name={name} />
  return (
    <div className="relative">
      <div
        // The card's answer may come after the salon's: the strip then starts again at the first picture, the card
        key={card ? 'card' : 'photos'}
        onScroll={(e) => {
          const el = e.currentTarget
          const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth))
          if (i !== at) setAt(Math.min(total - 1, Math.max(0, i)))
        }}
        className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]"
      >
        {card && (
          <button
            type="button"
            onClick={card.onOpen}
            aria-label={t('cards.openCard', { photo: photoLabel(0) })}
            className="relative flex h-52 w-full shrink-0 snap-center items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_center,#24467e_0%,#0a1f44_75%)]"
          >
            <span className={`block w-[152px] ${card.own ? `[&_img]:w-full [&_img]:object-contain ${card.own.ai ? '[&_img]:max-h-40' : '[&_img]:max-h-[190px]'}` : ''} overflow-hidden rounded-xl shadow-[0_8px_24px_rgb(2_8_24/0.6)]`}>{card.slide}</span>
            <span className="absolute top-3 left-2 w-[70px] rounded-lg bg-scrim/85 py-1.5 text-center text-xs leading-tight font-semibold text-ink">{t('cards.fromSalonBadge')}</span>
          </button>
        )}
        {urls.map((u, i) => (
          <button
            key={u}
            type="button"
            onClick={() => onOpen(i)}
            aria-label={total > 1 ? `${photoLabel(i + first)}. ${t('look.seeAll', { count: urls.length })}` : photoLabel(i)}
            className="relative block h-52 w-full shrink-0 snap-center overflow-hidden bg-raised"
          >
            <img src={u} alt={i === 0 ? name : ''} loading={i === 0 ? 'eager' : 'lazy'} className="h-full w-full object-cover object-[50%_35%]" />
          </button>
        ))}
      </div>
      {total > 1 && (
        <span className="pointer-events-none absolute right-3 bottom-3 flex items-center gap-1.5 rounded-full bg-scrim/85 px-3 py-1.5 text-sm font-semibold text-ink">
          <LineIcon name="image" size={18} />
          {at + 1} / {total}
        </span>
      )}
    </div>
  )
}

/**
 * One photo, large, over the page. Back (the phone's, or the browser's) and Escape close the photo, not the salon: the
 * page keeps `?photo=` while it is open, so the caller closes it by going back. Arrows, a swipe or the arrow keys move
 * along the photos.
 * @param urls  null: one that can't be seen any more
 * @param below under the photo: what can be done with it
 * @param under a sheet is open over it: the keys are the sheet's
 */
export function PhotoViewer({ urls, name, index, onIndex, onClose, below, under = false }: { urls: (string | null)[]; name: string; index: number; onIndex: (i: number) => void; onClose: () => void; below?: ReactNode; under?: boolean }) {
  const t = useT()
  const box = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const touch = useRef<number | null>(null)
  const total = urls.length
  const i = Math.min(total - 1, Math.max(0, index))
  // The latest handlers, so the key listener is set up once
  const latest = useRef({ onClose, onIndex, i, total, under })
  useEffect(() => {
    latest.current = { onClose, onIndex, i, total, under }
  })
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    title.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      const l = latest.current
      if (l.under) return
      if (e.key === 'Escape') l.onClose()
      else if (e.key === 'ArrowRight' && l.i < l.total - 1) l.onIndex(l.i + 1)
      else if (e.key === 'ArrowLeft' && l.i > 0) l.onIndex(l.i - 1)
      else if (e.key === 'Tab') {
        const all = Array.from(box.current?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? [])
        const first = all[0]
        const last = all.at(-1)
        if (e.shiftKey && (document.activeElement === first || document.activeElement === title.current)) {
          e.preventDefault()
          last?.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first?.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      before?.focus()
    }
  }, [])
  const step = (d: number) => {
    const n = i + d
    if (n >= 0 && n < total) onIndex(n)
  }
  return (
    <div ref={box} role="dialog" aria-modal="true" aria-labelledby="photo-title" className="fixed inset-0 z-30 mx-auto flex max-w-lg flex-col bg-scrim text-ink">
      <div className="flex items-center justify-between px-1 py-1">
        <button type="button" aria-label={t('common.close')} onClick={onClose} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full">
          <LineIcon name="x" size={26} />
        </button>
        <h2 id="photo-title" ref={title} tabIndex={-1} className="pr-4 font-semibold">
          {t('look.photoOf', { at: i + 1, total })}
        </h2>
      </div>
      <div
        className="flex min-h-0 flex-1 items-center justify-center"
        onTouchStart={(e) => {
          touch.current = e.touches[0]?.clientX ?? null
        }}
        onTouchEnd={(e) => {
          const from = touch.current
          touch.current = null
          const to = e.changedTouches[0]?.clientX
          if (from === null || to === undefined || Math.abs(to - from) < 40) return
          step(to < from ? 1 : -1)
        }}
      >
        {urls[i] && <img src={urls[i]} alt={i === 0 ? name : `${name}, ${t('look.photoOf', { at: i + 1, total })}`} className="max-h-full max-w-full object-contain" />}
      </div>
      {below}
      <div className="flex items-center justify-between gap-2 px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <button type="button" aria-label={t('look.prevPhoto')} aria-disabled={i === 0 || undefined} onClick={() => step(-1)} className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-raised text-2xl text-ink aria-disabled:opacity-40">
          ‹
        </button>
        <p className="min-w-0 text-center font-semibold break-words">{name}</p>
        <button type="button" aria-label={t('look.nextPhoto')} aria-disabled={i === total - 1 || undefined} onClick={() => step(1)} className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-raised text-2xl text-ink aria-disabled:opacity-40">
          ›
        </button>
      </div>
    </div>
  )
}
