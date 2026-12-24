/*
 * A ready-made salon card on the screen. Both apps draw a card from the same few facts (CardInput), in the reader's
 * language. The card keeps its 4:5 shape at any width.
 */
import { useEffect, useId, useMemo, useState, type CSSProperties } from 'react'
import { design, TINTS, type Design, type Spot } from './designs'
import { salonCardWords } from './newPeople'
import { loadCardFonts, canLoadFonts } from './fonts'
import { canvasMeasure, layout, type Laid, type TextBox } from './layout'
import { fill, forDesign, loadPhoto, photoFor, type CardPhoto } from './photo'
import { cardLine, designName, drawnDesign, WITH_PHOTO } from './rules'
import type { CardInput, DrawnName } from './types'
import { CARD_WORDS } from './words'
import { textZoom } from './zoom'

/** The photo being read ('loading'), ready, or null: none to show. */
function usePhoto(source: CardInput['photo']): CardPhoto | null | 'loading' {
  const [found, setFound] = useState<{ source: CardInput['photo']; photo: CardPhoto | null }>()
  useEffect(() => {
    if (!source) return
    let off = false
    void loadPhoto(source).then((photo) => !off && setFound({ source, photo }))
    return () => {
      off = true
    }
  }, [source])
  if (!source) return null
  return found && found.source === source ? found.photo : 'loading'
}

/** True once the letters for these words are in (at once where the browser can't tell). */
function useFonts(boxes: readonly TextBox[]): boolean {
  const key = boxes.map((b) => `${b.face}${b.weight}${b.text}`).join('\n')
  const [ready, setReady] = useState<string>()
  useEffect(() => {
    let off = false
    void loadCardFonts(boxes).then(() => !off && setReady(key))
    return () => {
      off = true
    }
    // The boxes are new on every drawing; their words are what matters
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return !canLoadFonts() || ready === key
}

const clipOf = (spot: Spot) =>
  spot.clip.kind === 'path' ? <path d={spot.clip.d} /> : <rect x={spot.x} y={spot.y} width={spot.w} height={spot.h} rx={spot.clip.r} />

function Picture({ spot, photo, name, id }: { spot: Spot; photo: CardPhoto; name: DrawnName; id: string }) {
  const href = useMemo(() => {
    const drawn = photoFor(photo, TINTS[name])
    return drawn instanceof HTMLCanvasElement ? drawn.toDataURL('image/jpeg', 0.9) : photo.url
  }, [photo, name])
  return (
    <g transform={spot.dy ? `translate(0 ${spot.dy})` : undefined}>
      <clipPath id={id}>{clipOf(spot)}</clipPath>
      <image href={href} {...fill(spot, photo.width, photo.height)} preserveAspectRatio="none" clipPath={`url(#${id})`} />
    </g>
  )
}

function Words({ laid, zoom }: { laid: Laid; zoom: number }) {
  const line = (text: string, x: number, y: number, fill: string, key: string) => (
    <text
      key={key}
      x={x}
      y={y}
      fill={fill}
      textAnchor={laid.anchor}
      style={{ fontFamily: laid.font.family, fontWeight: laid.font.weight, fontStyle: laid.font.italic ? 'italic' : 'normal', fontSize: `${laid.font.size / zoom}px`, letterSpacing: laid.spacing ? `${laid.spacing / zoom}px` : 'normal' }}
    >
      {text}
    </text>
  )
  return (
    <>
      {laid.shadow && laid.lines.map((l, i) => line(l.text, l.x, l.y + laid.shadow!.dy, laid.shadow!.color, `s${i}`))}
      {laid.lines.map((l, i) => line(l.text, l.x, l.y, laid.color, `t${i}`))}
    </>
  )
}

/** One mark between parts, so a screen reader hears no "look?." and no "come.." */
const spoken = (parts: (string | undefined)[]) =>
  (parts.filter(Boolean) as string[]).map((x) => x.replace(/[.।]+$/, '')).reduce((a, b) => (a ? `${a}${/[?!]$/.test(a) ? '' : '.'} ${b}` : b), '')

/**
 * On a small picture "Made with AI" is said as "AI", still easy to read; the full words stand on the opened picture.
 * Change it here (and only here) if the label's words are decided otherwise.
 */
export const SMALL_AI = 'AI'

/** "Made with AI": a solid band under the picture, so it never covers a face, at the app's own text size. */
const AiBand = ({ text, small }: { text: string; small?: boolean }) =>
  small ? (
    <span className="block bg-bg text-center text-xs leading-4 font-bold text-ink" title={text}>
      <span aria-hidden>{SMALL_AI}</span>
      <span className="sr-only">{text}</span>
    </span>
  ) : (
    <span className="block bg-bg px-2 py-1 text-center text-base font-bold text-ink">{text}</span>
  )

export interface SalonCardProps {
  card: CardInput
  className?: string
  style?: CSSProperties
  /** A picture that only repeats what is already said beside it (a small card in a row): silent for screen readers */
  quiet?: boolean
  /** A small picture in a row or a list */
  small?: boolean
}

export function SalonCard({ card, className = '', style, quiet, small }: SalonCardProps) {
  const wanted = designName(card.design)
  const read = usePhoto(WITH_PHOTO.has(wanted) ? card.photo : null)
  const loading = read === 'loading'
  const photo = read === 'loading' ? null : forDesign(read, wanted)
  const name = drawnDesign(card, loading || photo !== null)
  const id = `card${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const words = CARD_WORDS[card.lang] ?? CARD_WORDS.en
  const line = name === 'own' || (name === 'salon' && !salonCardWords(card.salonKind)) ? '' : cardLine(card, name)
  const happy = name === 'marigold' || name === 'vanity' || name === 'poles' || name === 'gold' ? words.happy : ''
  const drawing: Design | null = name === 'own' ? null : design(name, { salon: card.salon, area: card.area, words: line, happy, kind: card.salonKind, title: words.prices, prices: card.prices, bare: !loading && photo === null }, id)
  const ready = useFonts(drawing?.boxes ?? [])
  const band = card.ai && photo ? <AiBand text={words.ai} small={small} /> : null
  const wrap = `overflow-hidden ${className}`

  if (!drawing) {
    // The owner's own picture: whole, never cut
    return (
      <div className={wrap} style={style} data-card="own" data-ready={loading ? undefined : ''}>
        {photo ? <img src={photo.url} alt={quiet ? '' : spoken([card.salon])} className="block h-auto w-full" /> : <span className="block aspect-[4/5] bg-raised" />}
        {band}
      </div>
    )
  }
  const zoom = ready ? textZoom() : 1
  // With the letter in the photo's place there is no face to keep clear
  const face = name === 'salon' && !loading && !photo ? undefined : drawing.face
  return (
    <div className={wrap} style={style} data-card={name} data-ready={ready && !loading ? '' : undefined}>
      <svg
        viewBox="0 0 400 500"
        className="block h-auto w-full"
        {...(quiet ? { 'aria-hidden': true } : { role: 'img', 'aria-label': spoken(name === 'prices' ? [`${words.prices}: ${(card.prices ?? []).map((p) => `${p.name} ${p.price}`).join(', ')}`, card.salon] : [happy, line, card.salon]) })}
        data-face={face ? `${face.x} ${face.y} ${face.w} ${face.h}` : undefined}
      >
        {drawing.defs && <defs>{drawing.defs}</defs>}
        {drawing.under}
        {drawing.photo && photo && <Picture spot={drawing.photo} photo={photo} name={name as DrawnName} id={`${id}p`} />}
        {drawing.over}
        {ready &&
          drawing.boxes.map((box, i) => {
            const laid = layout(box, canvasMeasure)
            return laid ? <Words key={i} laid={laid} zoom={zoom} /> : null
          })}
      </svg>
      {band}
    </div>
  )
}
