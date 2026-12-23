/*
 * The same card as one picture file, for sharing: drawn on the phone from the same drawings, words and letters as on
 * the screen, so it works without internet and nothing is sent anywhere. Two shapes: the card itself (1080 x 1350),
 * and the 9:16 picture for a WhatsApp Status, with the line to book and where to find the salon.
 */
import type { ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { design, TINTS, type Design, type Spot } from './designs'
import { salonCardWords } from './newPeople'
import { loadCardFonts } from './fonts'
import { canvasMeasure, fontCss, layout, type Laid, type TextBox } from './layout'
import logo from './logo-on-dark.svg?inline'
import { fill, forDesign, loadPhoto, photoFor, type CardPhoto } from './photo'
import { cardLine, designName, drawnDesign, WITH_PHOTO } from './rules'
import type { CardInput, DrawnName } from './types'
import { CARD_WORDS } from './words'

export type PictureShape = 'card' | 'status'

const canvasSized = (width: number, height: number) => {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width)
  canvas.height = Math.round(height)
  return canvas
}

const image = (src: string) =>
  new Promise<HTMLImageElement>((ok, fail) => {
    const el = new Image()
    el.onload = () => ok(el)
    el.onerror = () => fail(new Error('picture'))
    el.src = src
  })

/** One of a design's drawings, as an image of the given size */
function drawingImage(defs: ReactNode, content: ReactNode, width: number, height: number) {
  const host = document.createElement('div')
  const root = createRoot(host)
  flushSync(() =>
    root.render(
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500" width={width} height={height}>
        {defs && <defs>{defs}</defs>}
        {content}
      </svg>,
    ),
  )
  const markup = new XMLSerializer().serializeToString(host.firstChild!)
  root.unmount()
  return image(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`)
}

function drawWords(pen: CanvasRenderingContext2D, laid: Laid) {
  pen.save()
  pen.font = fontCss(laid.font)
  pen.textBaseline = 'alphabetic'
  const spaced = 'letterSpacing' in pen
  if (spaced) pen.letterSpacing = `${laid.spacing}px`
  pen.textAlign = laid.anchor === 'start' ? 'left' : laid.anchor === 'end' ? 'right' : 'center'
  for (const [colour, dy] of [...(laid.shadow ? [[laid.shadow.color, laid.shadow.dy] as const] : []), [laid.color, 0] as const]) {
    pen.fillStyle = colour
    for (const l of laid.lines) pen.fillText(l.text, l.x, l.y + dy)
  }
  pen.restore()
}

function drawPhoto(pen: CanvasRenderingContext2D, spot: Spot, photo: CardPhoto, name: DrawnName) {
  pen.save()
  if (spot.dy) pen.translate(0, spot.dy)
  if (spot.clip.kind === 'path') pen.clip(new Path2D(spot.clip.d))
  else {
    const r = spot.clip.r
    const clip = new Path2D()
    clip.moveTo(spot.x + r, spot.y)
    clip.arcTo(spot.x + spot.w, spot.y, spot.x + spot.w, spot.y + spot.h, r)
    clip.arcTo(spot.x + spot.w, spot.y + spot.h, spot.x, spot.y + spot.h, r)
    clip.arcTo(spot.x, spot.y + spot.h, spot.x, spot.y, r)
    clip.arcTo(spot.x, spot.y, spot.x + spot.w, spot.y, r)
    pen.clip(clip)
  }
  const at = fill(spot, photo.width, photo.height)
  pen.drawImage(photoFor(photo, TINTS[name]), at.x, at.y, at.width, at.height)
  pen.restore()
}

/** A line as part of the picture, under it: "Made with AI", or the day of the prices */
function drawBand(pen: CanvasRenderingContext2D, text: string, y: number, width: number) {
  const height = Math.round(width * 0.096)
  pen.fillStyle = '#0a1f44'
  pen.fillRect(0, y, width, height)
  const laid = layout({ text, x: width * 0.03, y, w: width * 0.94, h: height, size: width * 0.048, weight: 700 }, canvasMeasure)
  if (laid) drawWords(pen, laid)
}
const bandHeight = (card: CardInput, photo: CardPhoto | null, width: number) => (card.ai && photo ? Math.round(width * 0.096) : 0)

/** The card alone, `width` pixels wide */
async function cardCanvas(card: CardInput, photo: CardPhoto | null, width: number, limit = Infinity) {
  const name = drawnDesign(card, photo !== null)
  const words = CARD_WORDS[card.lang] ?? CARD_WORDS.en
  const band = bandHeight(card, photo, width)
  const note = card.note ? Math.round(width * 0.096) : 0

  if (name === 'own') {
    // Whole, never cut: the picture's own shape, made narrower when it is very tall
    let w = width
    let h = (width * photo!.height) / photo!.width
    if (h + band > limit) {
      w = (w * (limit - band)) / h
      h = limit - band
    }
    const scaled = bandHeight(card, photo, w)
    const canvas = canvasSized(w, h + scaled)
    const pen = canvas.getContext('2d')!
    pen.drawImage(photo!.image, 0, 0, canvas.width, h)
    if (scaled) drawBand(pen, words.ai, h, canvas.width)
    return canvas
  }

  const happy = name === 'marigold' || name === 'vanity' || name === 'poles' || name === 'gold' ? words.happy : ''
  const content = { salon: card.salon, area: card.area, words: name === 'salon' && !salonCardWords(card.salonKind) ? '' : cardLine(card, name), happy, kind: card.salonKind, title: words.prices, prices: card.prices, bare: photo === null }
  await loadCardFonts(design(name, content, 'p').boxes)
  // Laid out after the letters are in: the men's card sizes the name's place by measuring it
  const drawing: Design = design(name, content, 'p')
  const height = (width * 5) / 4
  const canvas = canvasSized(width, height + band + note)
  const pen = canvas.getContext('2d')!
  const whole = (img: HTMLImageElement) => pen.drawImage(img, 0, 0, width, height)
  whole(await drawingImage(drawing.defs, drawing.under, width, height))
  pen.save()
  pen.scale(width / 400, width / 400)
  if (drawing.photo && photo) drawPhoto(pen, drawing.photo, photo, name)
  pen.restore()
  if (drawing.over) whole(await drawingImage(drawing.defs, drawing.over, width, height))
  pen.save()
  pen.scale(width / 400, width / 400)
  for (const box of drawing.boxes) {
    const laid = layout(box, canvasMeasure)
    if (laid) drawWords(pen, laid)
  }
  pen.restore()
  if (band) drawBand(pen, words.ai, height, width)
  if (card.note) drawBand(pen, card.note, height + band, width)
  return canvas
}

/** The 9:16 picture for a Status. The middle 1420 of 1920 is clear of WhatsApp's own top and bottom bars. */
async function statusCanvas(card: CardInput, photo: CardPhoto | null) {
  const W = 1080
  const H = 1920
  const own = drawnDesign(card, photo !== null) === 'own'
  const words = CARD_WORDS[card.lang] ?? CARD_WORDS.en
  const gap = 72
  const line = (text: string, size: number, color: string, weight = 700): TextBox => ({ text, x: 72, y: 0, w: W - 144, h: size * 3, size, weight, color, v: 'start', lh: 1.25 })
  const boxes = [...(own ? [line(card.salon, 60, '#eef3ff')] : []), line(words.before, 54, '#eef3ff'), line(words.find, 42, '#a9b9da', 500)]
  await loadCardFonts(boxes)
  const laid = boxes.map((b) => layout(b, canvasMeasure)!)
  const tall = (l: Laid) => l.lines.reduce((sum, x) => sum + x.height, 0)
  const find = laid[laid.length - 1]
  const mark = await image(logo)
  const markHeight = 42
  const markWidth = (markHeight * mark.naturalWidth) / mark.naturalHeight
  const name = own ? tall(laid[0]) + gap : 0
  const lines = tall(laid[laid.length - 2]) + 24 + tall(find) + 18 + markHeight
  const picture = await cardCanvas(card, photo, own ? 778 : 907, 1420 - name - lines - gap)

  const canvas = canvasSized(W, H)
  const pen = canvas.getContext('2d')!
  pen.save()
  pen.translate(W / 2, H * 0.42)
  pen.scale(1, 2.06)
  const sky = pen.createRadialGradient(0, 0, 0, 0, 0, 764)
  sky.addColorStop(0, '#2a5596')
  sky.addColorStop(0.46, '#0f2752')
  sky.addColorStop(1, '#071733')
  pen.fillStyle = sky
  pen.fillRect(-W, -H, 2 * W, 2 * H)
  pen.restore()

  let y = (H - (picture.height + gap + name + lines)) / 2
  const x = (W - picture.width) / 2
  const corners = () => {
    pen.beginPath()
    const r = 66
    pen.moveTo(x + r, y)
    pen.arcTo(x + picture.width, y, x + picture.width, y + picture.height, r)
    pen.arcTo(x + picture.width, y + picture.height, x, y + picture.height, r)
    pen.arcTo(x, y + picture.height, x, y, r)
    pen.arcTo(x, y, x + picture.width, y, r)
    pen.closePath()
  }
  pen.save()
  pen.shadowColor = 'rgba(2,8,24,0.8)'
  pen.shadowBlur = 130
  pen.shadowOffsetY = 54
  pen.fillStyle = '#0a1f44'
  corners()
  pen.fill()
  pen.restore()
  pen.save()
  corners()
  pen.clip()
  pen.drawImage(picture, x, y)
  pen.restore()
  y += picture.height + gap

  const put = (l: Laid) => {
    pen.save()
    pen.translate(0, y - l.lines[0].top)
    drawWords(pen, l)
    pen.restore()
    y += tall(l)
  }
  if (own) {
    put(laid[0])
    y += gap
  }
  put(laid[laid.length - 2])
  y += 24
  put(find)
  y += 18
  pen.drawImage(mark, (W - markWidth) / 2, y, markWidth, markHeight)
  return canvas
}

/**
 * The card as a PNG, 1080 pixels wide. Throws when the salon has a photo that can be shown but not read (its store
 * gives no permission): better said than a different card shared without a word.
 */
export async function cardPicture(card: CardInput, shape: PictureShape = 'card'): Promise<Blob> {
  const wanted = designName(card.design)
  const photo = WITH_PHOTO.has(wanted) && card.photo ? forDesign(await loadPhoto(card.photo), wanted) : null
  if (photo && !photo.readable) throw new Error('PHOTO_NOT_READABLE')
  const canvas = shape === 'status' ? await statusCanvas(card, photo) : await cardCanvas(card, photo, 1080)
  return new Promise((ok, fail) => canvas.toBlob((blob) => (blob ? ok(blob) : fail(new Error('picture'))), 'image/png'))
}
