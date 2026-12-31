import { useEffect, useRef, useState, type ReactNode } from 'react'
import { LineIcon } from '../../components/LineIcon'
import { SwipePhotos } from '../../components/motion/SwipePhotos'
import { SWIPE } from '../../components/movements'
import { Button } from '../../components/ui'
import { useT } from '../../i18n'
import type { Picture } from './PhotoBlock'

/** The round buttons: X, previous, next. One look, seen on a light photo as on a dark one. */
const ROUND = 'flex shrink-0 items-center justify-center rounded-full border-[1.5px] border-edge bg-raised text-ink active:bg-line'

/**
 * One photo, large and whole, over the page. X, the phone's Back (or the browser's) and Escape close it, not the salon: the page
 * keeps it in its address, so the caller closes it by going back. The two arrows under it, a swipe or the arrow keys move along the
 * photos, which follow the finger and lean a little with it; at the first and the last there is no arrow further. The small copy shows at once, the big one over it when it comes.
 * @param photos  null: one that can't be seen any more
 * @param name    under the photo
 * @param below   what can be done with this photo
 * @param under   a sheet is open over it: the keys are the sheet's
 * @param onRetry "Try again" on one that didn't load: reads the salon again, as links run out
 */
export function PhotoViewer({ photos, name, index, onIndex, onClose, onRetry, below, under = false }: {
  photos: (Picture | null)[]
  name: string
  index: number
  onIndex: (i: number) => void
  onClose: () => void
  onRetry: () => void
  below?: ReactNode
  under?: boolean
}) {
  const t = useT()
  const box = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const back = useRef<HTMLButtonElement>(null)
  const next = useRef<HTMLButtonElement>(null)
  const [tries, setTries] = useState(0)
  const total = photos.length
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
  const step = (d: 1 | -1) => {
    const n = i + d
    if (n < 0 || n >= total) return
    onIndex(n)
    // The arrow just used is gone at the first and the last: the focus goes to the other one
    if (n === 0) requestAnimationFrame(() => next.current?.focus())
    if (n === total - 1) requestAnimationFrame(() => back.current?.focus())
  }
  const place = <span aria-hidden className="h-14 w-14 shrink-0" />
  return (
    <div ref={box} role="dialog" aria-modal="true" aria-labelledby="photo-title" className="fixed inset-0 z-30 mx-auto flex max-w-lg flex-col bg-scrim text-ink">
      <div className="flex min-h-16 items-center justify-between py-2 pr-3 pl-4 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <h2 id="photo-title" ref={title} tabIndex={-1} aria-label={t('look.photoOf', { at: i + 1, total })} className="font-semibold outline-none!">
          {total > 1 && t('look.nOf', { at: i + 1, total })}
        </h2>
        <button type="button" aria-label={t('common.close')} onClick={onClose} className={`${ROUND} h-12 w-12 text-white`}>
          <LineIcon name="x" size={26} />
        </button>
      </div>
      <p role="status" className="sr-only">
        {t('look.photoOf', { at: i + 1, total })}
      </p>
      <SwipePhotos
        {...SWIPE}
        count={total}
        index={i}
        onIndex={(n) => step(n > i ? 1 : -1)}
        className="relative min-h-0 flex-1"
        render={(at, near) => {
          const photo = photos[at]
          return photo && (
            <Large
              key={`${photo.url} ${tries}`}
              photo={photo}
              alt={name}
              near={near}
              onRetry={() => {
                setTries((n) => n + 1)
                onRetry()
              }}
            />
          )
        }}
      />
      {below}
      <div className="flex min-h-14 items-center justify-between gap-2 px-4 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {total > 1 && (i > 0 ? (
          <button ref={back} type="button" aria-label={t('look.prevPhoto')} onClick={() => step(-1)} className={`${ROUND} h-14 w-14 text-white`}>
            <Chevron left />
          </button>
        ) : (
          place
        ))}
        <p className="min-w-0 flex-1 text-center font-semibold break-words">{name}</p>
        {total > 1 && (i < total - 1 ? (
          <button ref={next} type="button" aria-label={t('look.nextPhoto')} onClick={() => step(1)} className={`${ROUND} h-14 w-14 text-white`}>
            <Chevron />
          </button>
        ) : (
          place
        ))}
      </div>
    </div>
  )
}

/** The small copy at once and the big one over it; neither came: said, with Try again. `near`: beside the one shown, its small copy or grey, nothing big is read. */
function Large({ photo: p, alt, near, onRetry }: { photo: Picture; alt: string; near: boolean; onRetry: () => void }) {
  const t = useT()
  const hasSmall = p.small !== null && p.small !== p.url
  const [small, setSmall] = useState<'wait' | 'ok' | 'failed'>(hasSmall ? 'wait' : 'failed')
  const [big, setBig] = useState<'wait' | 'ok' | 'failed'>('wait')
  if (big === 'failed' && small === 'failed') {
    return (
      <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center">
        <span className="text-muted">
          <LineIcon name="image" size={40} />
        </span>
        <p>{t('look.photoFailed')}</p>
        <Button variant="secondary" onClick={onRetry}>
          {t('common.retry')}
        </Button>
      </div>
    )
  }
  const look = 'absolute inset-0 h-full w-full object-contain'
  return (
    <>
      {hasSmall && small !== 'failed' && big !== 'ok' && <img src={p.small!} alt={big === 'failed' ? alt : ''} onLoad={() => setSmall('ok')} onError={() => setSmall('failed')} className={look} />}
      {near && small !== 'ok' && big === 'wait' && <span className="absolute inset-x-0 top-1/2 aspect-[4/3] -translate-y-1/2 bg-raised" />}
      {/* Without a small copy the page itself shows the big one: it is on the phone already */}
      {big !== 'failed' && (!near || !hasSmall || big === 'ok') && <img src={p.url} alt={alt} onLoad={() => setBig('ok')} onError={() => setBig('failed')} className={`${look} ${big === 'ok' ? '' : 'opacity-0'}`} />}
    </>
  )
}

function Chevron({ left = false }: { left?: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" width={28} height={28} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
      <path d={left ? 'M15 5 8 12l7 7' : 'm9 5 7 7-7 7'} />
    </svg>
  )
}
