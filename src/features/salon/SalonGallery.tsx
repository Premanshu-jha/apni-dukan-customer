import { useEffect, useRef, useState, type ReactNode } from 'react'
import { LineIcon } from '../../components/LineIcon'
import { SMALL_OWN } from '../cards/Picture'
import { useT } from '../../i18n'

/**
 * The photos of a salon page: its front photo, then the inside ones in the order the owner set (2 to 6). Swipe along
 * the strip, or tap a small photo below it; a tap on the big one opens it large (PhotoViewer). One photo alone shows
 * no strip, no counter and no small photos: nothing that looks missing. Plain CSS scrolling, no library.
 */
/** The salon's card, shown whole as the first photo: `slide` large, `thumb` small; `onOpen` opens it large. */
export interface GalleryCard {
  /** Room left above the card for the page's Save button */
  low?: boolean
  /** The salon's own photo: it may be taller than a drawn card, so its height is limited and it is shown whole */
  own?: { ai: boolean }
  slide: ReactNode
  thumb: ReactNode
  onOpen: () => void
}

/** The salon's video, one small tile at the end of the small photos. It opens outside the app. */
export interface GalleryVideo {
  href: string
  target?: string
  rel?: string
  label: string
  /** The word under the mark: Video, Page or Post */
  word: string
  onClick: () => void
}

export function SalonGallery({ urls, name, onOpen, card, video }: { urls: string[]; name: string; onOpen: (index: number) => void; card?: GalleryCard; video?: GalleryVideo }) {
  const t = useT()
  const strip = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState(0)
  const first = card ? 1 : 0
  const total = urls.length + first
  const slides = card ? ['card', ...urls] : urls
  const photoLabel = (i: number) => t('look.photoOf', { at: i + 1, total })
  const small = card ? 'w-14' : 'w-20'
  const go = (i: number) => {
    const el = strip.current
    if (el) el.scrollTo({ left: i * el.clientWidth })
    setAt(i)
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="relative -mx-4 -mt-4">
        <div
          // The card's answer may come after the salon's: the strip then starts again at the first picture, the card
          key={card ? 'card' : 'photos'}
          ref={strip}
          onScroll={(e) => {
            const el = e.currentTarget
            const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth))
            if (i !== at) setAt(Math.min(total - 1, Math.max(0, i)))
          }}
          className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {card && (
            <button
              type="button"
              onClick={card.onOpen}
              aria-label={t('cards.openCard', { photo: photoLabel(0) })}
              className={`relative flex h-64 w-full shrink-0 snap-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_center,#24467e_0%,#0a1f44_75%)] ${card.low ? 'items-end pb-2' : 'items-center'}`}
            >
              <span className={`block ${card.low ? 'w-[152px]' : 'w-[192px]'} ${card.own ? `[&_img]:w-full [&_img]:object-contain ${card.low ? (card.own.ai ? '[&_img]:max-h-40' : '[&_img]:max-h-[190px]') : card.own.ai ? '[&_img]:max-h-52' : '[&_img]:max-h-60'}` : ''} overflow-hidden rounded-xl shadow-[0_8px_24px_rgb(2_8_24/0.6)]`}>{card.slide}</span>
              <span className="absolute top-3 left-2 w-[70px] rounded-lg bg-scrim/85 py-1.5 text-center text-xs leading-tight font-semibold text-ink">{t('cards.fromSalonBadge')}</span>
            </button>
          )}
          {urls.map((u, i) => (
            <button
              key={u}
              type="button"
              onClick={() => onOpen(i)}
              aria-label={total > 1 ? `${photoLabel(i + first)}. ${t('look.seeAll', { count: urls.length })}` : photoLabel(i)}
              className="relative block h-64 w-full shrink-0 snap-center overflow-hidden bg-raised"
            >
              <img src={u} alt={i === 0 ? name : ''} loading={i === 0 ? 'eager' : 'lazy'} className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
        {total > 1 && (
          <>
            <span className="pointer-events-none absolute right-3 bottom-3 flex items-center gap-1.5 rounded-full bg-scrim/85 px-3 py-1.5 text-sm font-semibold text-ink">
              <LineIcon name="image" size={18} />
              {at + 1} / {total}
            </span>
            <span aria-hidden="true" className="pointer-events-none absolute bottom-5 left-4 flex gap-1.5">
              {slides.map((u, i) => (
                <span key={u} className={`h-1.5 rounded-full ${i === at ? 'w-5 bg-white' : 'w-1.5 bg-white/55'}`} />
              ))}
            </span>
          </>
        )}
      </div>
      {(total > 1 || video) && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {slides.map((u, i) => (
            <button
              key={u}
              type="button"
              onClick={() => go(i)}
              aria-label={photoLabel(i)}
              aria-current={i === at}
              className={`relative h-16 ${small} shrink-0 overflow-hidden rounded-xl ${i === at ? 'ring-[3px] ring-brand' : ''}`}
            >
              {card && i === 0 ? (
                <span className="flex h-full w-full items-center justify-center bg-raised">
                  <span className={`block w-12 ${SMALL_OWN}`}>{card.thumb}</span>
                </span>
              ) : (
                <img src={u} alt="" loading="lazy" className="h-full w-full object-cover" />
              )}
            </button>
          ))}
          {video && (
            <a
              href={video.href}
              target={video.target}
              rel={video.rel}
              onClick={video.onClick}
              aria-label={video.label}
              className="flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-xl border border-line bg-raised text-link"
            >
              <LineIcon name="play" size={22} />
              <span className="text-xs leading-tight font-semibold">{video.word}</span>
            </a>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * One photo, large, over the page. Back (the phone's, or the browser's) and Escape close the photo, not the salon: the
 * page keeps `?photo=` while it is open, so the caller closes it by going back. Arrows, a swipe or the arrow keys move
 * along the photos.
 */
export function PhotoViewer({ urls, name, index, onIndex, onClose }: { urls: string[]; name: string; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const t = useT()
  const box = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const touch = useRef<number | null>(null)
  const total = urls.length
  const i = Math.min(total - 1, Math.max(0, index))
  // The latest handlers, so the key listener is set up once
  const latest = useRef({ onClose, onIndex, i, total })
  useEffect(() => {
    latest.current = { onClose, onIndex, i, total }
  })
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    title.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      const l = latest.current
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
        <img src={urls[i]} alt={i === 0 ? name : `${name}, ${t('look.photoOf', { at: i + 1, total })}`} className="max-h-full max-w-full object-contain" />
      </div>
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
