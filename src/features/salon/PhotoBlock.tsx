import { useState, type ReactNode } from 'react'
import { LineIcon } from '../../components/LineIcon'
import { initials, NoPhoto } from '../../components/look'
import { useT } from '../../i18n'
import type { SalonDetails } from '../../api/types'

/** A photo with its small copy (640 px wide); null: only the big one. */
export interface Picture {
  url: string
  small: string | null
}
export interface SalonPhoto extends Picture {
  where: 'outside' | 'inside'
}

/** Customers see this many of the inside photos, the first ones in the owner's order. */
export const INSIDE_SHOWN = 3

/** The salon's photos as customers see them: the outside one, then at most three of the inside. */
export function photosOf(s: Pick<SalonDetails, 'photoUrl' | 'photoSmallUrl' | 'insidePhotoUrls' | 'insidePhotoSmallUrls'>): SalonPhoto[] {
  const inside = (s.insidePhotoUrls ?? []).map((url, i): SalonPhoto => ({ url, small: s.insidePhotoSmallUrls?.[i] ?? null, where: 'inside' })).slice(0, INSIDE_SHOWN)
  return s.photoUrl ? [{ url: s.photoUrl, small: s.photoSmallUrl ?? null, where: 'outside' }, ...inside] : inside
}

/** How they stand in the block, by how many there are. In px, not rem: there are no words on them to grow. */
const LAYOUT: Record<number, { block: string; first: string }> = {
  1: { block: '', first: '' },
  2: { block: 'grid-cols-[2fr_1fr]', first: '' },
  3: { block: 'grid-cols-[2fr_1fr] grid-rows-2', first: 'row-span-2' },
  4: { block: 'grid-cols-3 grid-rows-[150fr_88fr]', first: 'col-span-3' },
}

/**
 * All of a salon's photos at once, in one block 240 px high whatever their number, so the page never jumps: the outside one first and
 * largest. Nothing to swipe and no number on it. A tap opens that one large. None at all: the band with the salon's first letters.
 */
export function PhotoBlock({ photos, name, onOpen }: { photos: SalonPhoto[]; name: string; onOpen: (index: number) => void }) {
  const t = useT()
  if (photos.length === 0) return <NoPhoto name={name} />
  const { block, first } = LAYOUT[Math.min(photos.length, 4)]
  return (
    <div role="group" aria-label={t('look.photosOf', { salon: name })} data-photos={photos.length} className={`grid h-[240px] gap-[2px] ${block}`}>
      {photos.slice(0, 4).map((p, i) => (
        <button
          key={`${i} ${p.url}`}
          type="button"
          onClick={() => onOpen(i)}
          aria-label={t(p.where === 'outside' ? 'look.photoOutside' : 'look.photoInside', { at: i + 1, total: photos.length })}
          className={`relative block min-h-0 min-w-0 overflow-hidden bg-raised focus-visible:z-10 ${i === 0 ? first : ''}`}
        >
          <Tile photo={p} first={i === 0} instead={p.where === 'outside' ? <Letters name={name} /> : <Missing />} />
        </button>
      ))}
    </div>
  )
}

/** The small copy, then once the big one; neither: its place stays. A wide outside photo is cut from below, so the name board stays. */
function Tile({ photo: p, first, instead }: { photo: SalonPhoto; first: boolean; instead: ReactNode }) {
  const [failed, setFailed] = useState(0)
  const [tall, setTall] = useState(false)
  const tries = p.small && p.small !== p.url ? [p.small, p.url] : [p.url]
  if (failed >= tries.length) return instead
  return (
    <img
      key={tries[failed]}
      src={tries[failed]}
      alt=""
      decoding="async"
      fetchPriority={first ? 'high' : 'auto'}
      onLoad={(e) => setTall(e.currentTarget.naturalHeight > e.currentTarget.naturalWidth)}
      onError={() => setFailed((n) => n + 1)}
      className={`absolute inset-0 h-full w-full object-cover ${p.where === 'inside' ? 'object-center' : tall ? 'object-[50%_30%]' : 'object-[50%_10%]'}`}
    />
  )
}

const Letters = ({ name }: { name: string }) => (
  <span aria-hidden data-no-photo className="absolute inset-0 flex items-center justify-center bg-linear-165 from-brand-deep to-raised font-display text-[48px] leading-none font-bold text-ink">
    {initials(name)}
  </span>
)
const Missing = () => (
  <span aria-hidden className="absolute inset-0 flex items-center justify-center text-muted">
    <LineIcon name="image" size={28} />
  </span>
)

/** A salon's card from its message: alone at the top of the page, whole; a tap opens it large. */
export function MessageCardTop({ slide, own, onOpen }: { slide: ReactNode; /** The salon's own photo: it may be taller than a drawn card, so its height is limited */ own?: { ai: boolean }; onOpen: () => void }) {
  const t = useT()
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={t('cards.openCard', { photo: t('look.photoOf', { at: 1, total: 1 }) })}
      className="relative flex h-52 w-full items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_center,#24467e_0%,#0a1f44_75%)]"
    >
      <span className={`block w-[152px] ${own ? `[&_img]:w-full [&_img]:object-contain ${own.ai ? '[&_img]:max-h-40' : '[&_img]:max-h-[190px]'}` : ''} overflow-hidden rounded-xl shadow-[0_8px_24px_rgb(2_8_24/0.6)]`}>{slide}</span>
      <span className="absolute top-3 left-2 w-[70px] rounded-lg bg-scrim/85 py-1.5 text-center text-xs leading-tight font-semibold text-ink">{t('cards.fromSalonBadge')}</span>
    </button>
  )
}
