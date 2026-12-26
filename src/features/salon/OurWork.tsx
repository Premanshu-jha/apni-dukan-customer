import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import type { WorkPhoto } from '../../api/types'
import { LineIcon } from '../../components/LineIcon'
import { Photo, TEXT_LINK } from '../../components/look'
import { Button } from '../../components/ui'
import { useT } from '../../i18n'
import { serviceName } from '../../lib/serviceName'
import { ReportPhoto } from './ReportPhoto'
import { PhotoViewer } from './PhotoViewer'

/** This many on the page, then "See all 12 photos". */
const FIRST = 6

/** The history entries this section adds: Back closes the large photo, then all the photos, then leaves the salon. */
interface Opened {
  workOpened?: boolean
  allWorkOpened?: boolean
}

/**
 * "Our work": the salon's photos of its own work, each with its service. `?work=<photo>` is one of them large and `?all-work=1` all
 * of them, over the page, so the salon stays where it was underneath. A large one has "Something wrong with this photo?".
 */
export function OurWork({ salonId, salon, photos, onRetry }: { salonId: string; salon: string; photos: WorkPhoto[]; /** Reads the salon again: links run out */ onRetry: () => void }) {
  const t = useT()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const state = useLocation().state as (Opened & object) | null
  const id = params.get('work')
  const all = params.get('all-work') === '1'
  // While one is being told of, the photos stay as they were: hidden meanwhile, it mustn't turn into the next one
  const [telling, setTelling] = useState<{ photo: WorkPhoto; among: WorkPhoto[] } | null>(null)
  const among = telling?.among ?? photos
  const at = among.findIndex((p) => p.id === id)
  const reporting = telling !== null && at >= 0
  const name = (p: WorkPhoto) => (p.serviceName ? serviceName(p.serviceName) : '')

  const close = (key: 'work' | 'all-work', opened: boolean | undefined) => {
    if (opened) navigate(-1)
    else setParams((p) => { p.delete(key); return p }, { replace: true, state })
  }
  const closePhoto = () => close('work', state?.workOpened)
  const open = (p: WorkPhoto) => setParams((q) => { q.set('work', p.id); return q }, { state: { ...state, workOpened: true } })
  // Its photo is gone (hidden by what they told us, taken off meanwhile, or an old address): back to the page, once, and the focus
  // to the photos' title, as the photo it came from isn't there any more
  const missing = id !== null && at < 0
  const closing = useRef(false)
  useEffect(() => {
    if (missing && !closing.current) {
      closing.current = true
      closePhoto()
    } else if (!missing && closing.current) {
      closing.current = false
      Array.from(document.querySelectorAll<HTMLElement>('[data-work-title]')).at(-1)?.focus()
    }
  })
  // The phone's Back closed the photo under the sheet: the sheet goes with it
  useEffect(() => {
    if (id === null) setTelling(null)
  }, [id])

  if (photos.length === 0 && !telling) return null
  const tile = (p: WorkPhoto, i: number, large: boolean) => (
    <li key={p.id}>
      <button type="button" onClick={() => open(p)} aria-label={p.serviceName ? t('page.workPhoto', { service: name(p), at: i + 1, total: photos.length }) : t('look.photoOf', { at: i + 1, total: photos.length })} className="relative block aspect-square w-full overflow-hidden rounded-xl bg-raised">
        <Photo urls={[p.smallUrl, p.url]} className="h-full w-full object-cover" instead={null} />
        {p.serviceName && (
          <span aria-hidden className={`absolute inset-x-0 bottom-0 bg-linear-to-t from-scrim/95 to-scrim/0 text-left leading-tight font-semibold break-words text-white ${large ? 'px-2.5 pt-8 pb-2 text-sm' : 'px-1.5 pt-6 pb-1.5 text-[0.8125rem]'}`}>
            {name(p)}
          </span>
        )}
      </button>
    </li>
  )

  return (
    <section aria-labelledby="work-title" className="flex flex-col gap-3">
      <h2 id="work-title" data-work-title tabIndex={-1} className="scroll-mt-20 outline-none! font-display text-lg leading-snug font-semibold">
        {t('page.ourWork')}
      </h2>
      <ul className="grid grid-cols-3 gap-1.5">{photos.slice(0, FIRST).map((p, i) => tile(p, i, false))}</ul>
      {photos.length > FIRST && (
        <Button variant="secondary" onClick={() => setParams((q) => { q.set('all-work', '1'); return q }, { state: { ...state, allWorkOpened: true } })}>
          {t('page.seeWork', { count: photos.length })}
        </Button>
      )}
      {all && photos.length > 0 && (
        <AllWork title={t('page.ourWork')} under={at >= 0} onClose={() => close('all-work', state?.allWorkOpened)}>
          <ul className="grid grid-cols-2 gap-2">{photos.map((p, i) => tile(p, i, true))}</ul>
        </AllWork>
      )}
      {at >= 0 && (
        <PhotoViewer
          photos={among.map((p) => (telling && !photos.some((x) => x.id === p.id) ? null : { url: p.url, small: p.smallUrl }))}
          onRetry={onRetry}
          name={name(among[at]) || salon}
          index={at}
          under={reporting}
          onIndex={(i) => setParams((p) => { p.set('work', among[i].id); return p }, { replace: true, state })}
          onClose={closePhoto}
          below={
            <button type="button" aria-haspopup="dialog" onClick={() => setTelling({ photo: among[at], among })} className={`${TEXT_LINK} self-center px-3 text-center text-sm`}>
              {t('page.photoWrong')}
            </button>
          }
        />
      )}
      {reporting && (
        <ReportPhoto
          key={telling.photo.id}
          salonId={salonId}
          salon={salon}
          photo={telling.photo}
          onClose={() => setTelling(null)}
        />
      )}
    </section>
  )
}

/** All the photos, over the page: a bar with Back as every screen has. */
function AllWork({ title, under, onClose, children }: { title: string; /** A large photo is open over it */ under: boolean; onClose: () => void; children: ReactNode }) {
  const t = useT()
  const box = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLHeadingElement>(null)
  const latest = useRef({ under, onClose })
  useEffect(() => {
    latest.current = { under, onClose }
  })
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    head.current?.focus()
    // The page underneath doesn't move while these are looked through
    const overflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (latest.current.under) return
      if (e.key === 'Escape') latest.current.onClose()
      if (e.key !== 'Tab') return
      const list = Array.from(box.current?.querySelectorAll<HTMLElement>('button') ?? [])
      const first = list[0]
      const last = list.at(-1)
      if (e.shiftKey && (document.activeElement === first || document.activeElement === head.current)) {
        e.preventDefault()
        last?.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.documentElement.style.overflow = overflow
      document.removeEventListener('keydown', onKey)
      before?.focus()
    }
  }, [])
  return (
    <div ref={box} role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-20 mx-auto max-w-lg overflow-y-auto overscroll-contain bg-bg">
      <div className="sticky top-0 z-10 flex min-h-14 items-center gap-2 bg-surface px-2 shadow-bar">
        <button type="button" aria-label={t('common.back')} onClick={onClose} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full hover:bg-raised">
          <LineIcon name="back" size={24} />
        </button>
        <h2 ref={head} data-work-title tabIndex={-1} className="bar-title min-w-0 flex-1 font-display font-semibold outline-none!">
          {title}
        </h2>
      </div>
      <div className="px-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">{children}</div>
    </div>
  )
}
