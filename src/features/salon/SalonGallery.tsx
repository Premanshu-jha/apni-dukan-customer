import { useEffect, useRef, useState } from 'react'
import { LineIcon } from '../../components/LineIcon'
import { useT } from '../../i18n'

/**
 * The photos of a salon page: its front photo, then the inside ones in the order the owner set (2 to 6). Swipe along
 * the strip, or tap a small photo below it; a tap on the big one opens it large (PhotoViewer). One photo alone shows
 * no strip, no counter and no small photos: nothing that looks missing. Plain CSS scrolling, no library.
 */
export function SalonGallery({ urls, name, onOpen }: { urls: string[]; name: string; onOpen: (index: number) => void }) {
  const t = useT()
  const strip = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState(0)
  const total = urls.length
  const go = (i: number) => {
    const el = strip.current
    if (el) el.scrollTo({ left: i * el.clientWidth })
    setAt(i)
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="relative -mx-4 -mt-4">
        <div
          ref={strip}
          onScroll={(e) => {
            const el = e.currentTarget
            const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth))
            if (i !== at) setAt(Math.min(total - 1, Math.max(0, i)))
          }}
          className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {urls.map((u, i) => (
            <button
              key={u}
              type="button"
              onClick={() => onOpen(i)}
              aria-label={total > 1 ? `${t('look.photoOf', { at: i + 1, total })}. ${t('look.seeAll', { count: total })}` : t('look.photoOf', { at: i + 1, total })}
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
              {urls.map((u, i) => (
                <span key={u} className={`h-1.5 rounded-full ${i === at ? 'w-5 bg-white' : 'w-1.5 bg-white/55'}`} />
              ))}
            </span>
          </>
        )}
      </div>
      {total > 1 && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {urls.map((u, i) => (
            <button
              key={u}
              type="button"
              onClick={() => go(i)}
              aria-label={t('look.photoOf', { at: i + 1, total })}
              aria-current={i === at}
              className={`relative h-16 w-20 shrink-0 overflow-hidden rounded-xl ${i === at ? 'ring-[3px] ring-brand' : ''}`}
            >
              <img src={u} alt="" loading="lazy" className="h-full w-full object-cover" />
            </button>
          ))}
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
