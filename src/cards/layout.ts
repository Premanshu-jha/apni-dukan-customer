/*
 * Where each line of a card's words goes. One working-out for the screen and for the picture that is shared: lines
 * are broken and sized here by measuring, so words are never cut, whatever the script, the name's length or the
 * phone's text size.
 */
export type Face = 'strong' | 'soft' | 'fine' | 'plain'
export type Script = 'latin' | 'telugu' | 'other'

/** A box of words on the 400 x 500 card. */
export interface TextBox {
  text: string
  x: number
  y: number
  w: number
  h: number
  size: number
  face?: Face
  weight?: number
  color?: string
  align?: 'left' | 'center' | 'right'
  v?: 'start' | 'center' | 'end'
  lh?: number
  caps?: boolean
  /** Letter spacing in ems, for Latin capitals only */
  track?: number
  italic?: boolean
  shadow?: { dy: number; color: string }
}

export interface Font {
  family: string
  weight: number
  italic: boolean
  size: number
}
export interface Metrics {
  width: number
  ascent: number
  descent: number
}
export type Measure = (text: string, font: Font) => Metrics

export interface Line {
  text: string
  /** Where the text is anchored (left edge, middle or right edge, by `anchor`) and its baseline */
  x: number
  y: number
  width: number
  top: number
  height: number
}
export interface Laid {
  lines: Line[]
  font: Font
  color: string
  anchor: 'start' | 'middle' | 'end'
  spacing: number
  shadow?: { dy: number; color: string }
}

export function scriptOf(text: string): Script {
  if (/[\u0C00-\u0C7F]/.test(text)) return 'telugu'
  return /[\u0900-\u0D7F]/.test(text) ? 'other' : 'latin'
}

const PLAIN = "'Poppins', 'Noto Sans Telugu', 'CardStrongTe', Roboto, sans-serif"
const FAMILIES: Record<Face, Record<Script, string>> = {
  strong: { latin: `'CardStrong', ${PLAIN}`, telugu: `'CardStrongTe', 'CardStrong', ${PLAIN}`, other: PLAIN },
  soft: { latin: `'CardSoft', ${PLAIN}`, telugu: `'CardSoftTe', 'CardSoft', ${PLAIN}`, other: PLAIN },
  fine: { latin: `'CardFine', ${PLAIN}`, telugu: `'CardFineTe', 'CardFine', ${PLAIN}`, other: PLAIN },
  plain: { latin: PLAIN, telugu: PLAIN, other: PLAIN },
}

export function fontFor(box: Pick<TextBox, 'face' | 'weight' | 'italic'>, script: Script, size: number): Font {
  const face = box.face ?? 'plain'
  // The other Indian scripts use the phone's own letters: bold where the Latin display letters are heavy by design
  const weight = script === 'other' && face !== 'plain' ? 700 : (box.weight ?? 700)
  return { family: FAMILIES[face][script], weight, italic: Boolean(box.italic) && script === 'latin', size }
}

/** Words break at ordinary spaces only: a no-break space keeps "hair spa" together. */
const wordsOf = (text: string) => text.split(/[ \t\r\n]+/).filter(Boolean)

function graphemes(word: string): string[] {
  const Segmenter = (Intl as { Segmenter?: typeof Intl.Segmenter }).Segmenter
  if (Segmenter) return Array.from(new Segmenter().segment(word), (s) => s.segment)
  return word.match(/\P{M}\p{M}*/gu) ?? [word]
}

function greedy(words: string[], max: number, width: (s: string) => number): string[] {
  const lines: string[] = []
  for (const word of words) {
    const last = lines[lines.length - 1]
    if (last !== undefined && width(`${last} ${word}`) <= max) lines[lines.length - 1] = `${last} ${word}`
    else lines.push(word)
  }
  return lines
}

/** Lines of about the same length: the narrowest width that needs no more lines. */
function balanced(words: string[], max: number, width: (s: string) => number): string[] {
  const best = greedy(words, max, width)
  let low = Math.max(...words.map(width))
  let high = max
  if (best.length < 2) return best
  for (let i = 0; i < 12 && high - low > 1; i++) {
    const mid = (low + high) / 2
    if (greedy(words, mid, width).length > best.length) low = mid
    else high = mid
  }
  return greedy(words, high, width)
}

/** Sets one box of words: the largest size, from the design's down, at which every line fits inside the box. */
export function layout(box: TextBox, measure: Measure): Laid | null {
  const script = scriptOf(box.text)
  const latin = script === 'latin'
  const text = box.caps && latin ? box.text.toUpperCase() : box.text
  let words = wordsOf(text)
  if (words.length === 0) return null
  const ratio = latin ? (box.lh ?? 1.14) : 1.32
  let size = box.size
  for (let tries = 0; ; tries++) {
    const font = fontFor(box, script, size)
    const spacing = latin ? (box.track ?? 0) * size : 0
    const width = (s: string) => measure(s, font).width + spacing * s.length
    // A single word as long as a line (a name typed without spaces) is split once the letters get small
    if (size < box.size / 2) words = words.flatMap((w) => (width(w) > box.w ? splitWord(w, box.w, width) : [w]))
    const fits = words.every((w) => width(w) <= box.w)
    const lines = fits ? balanced(words, box.w, width) : null
    if (lines && lines.length * size * ratio <= box.h + 2) return place(box, lines, font, spacing, ratio, measure, width)
    // Never cut: keep getting smaller (the box is always reached well before this many tries)
    if (tries > 200) return place(box, lines ?? words, font, spacing, ratio, measure, width)
    size *= 0.97
  }
}

function splitWord(word: string, max: number, width: (s: string) => number): string[] {
  const parts: string[] = []
  for (const g of graphemes(word)) {
    const last = parts[parts.length - 1]
    if (last !== undefined && width(last + g) <= max) parts[parts.length - 1] = last + g
    else parts.push(g)
  }
  return parts
}

function place(box: TextBox, texts: string[], font: Font, spacing: number, ratio: number, measure: Measure, width: (s: string) => number): Laid {
  const height = font.size * ratio
  const total = height * texts.length
  const v = box.v ?? 'center'
  const top = box.y + (v === 'start' ? 0 : v === 'end' ? box.h - total : (box.h - total) / 2)
  const align = box.align ?? 'center'
  const x = align === 'left' ? box.x : align === 'right' ? box.x + box.w : box.x + box.w / 2
  const lines = texts.map((text, i) => {
    const m = measure(text, font)
    const lineTop = top + i * height
    return { text, x, y: lineTop + (height - m.ascent - m.descent) / 2 + m.ascent, width: width(text), top: lineTop, height }
  })
  return { lines, font, color: box.color ?? '#eef3ff', anchor: align === 'left' ? 'start' : align === 'right' ? 'end' : 'middle', spacing, shadow: box.shadow }
}

/** A guess where there is no canvas to measure with (tests in Node). */
const guess: Measure = (text, font) => ({
  width: Array.from(text).length * font.size * (scriptOf(text) === 'latin' ? 0.55 : 0.7),
  ascent: font.size * 0.8,
  descent: font.size * 0.2,
})

let pen: CanvasRenderingContext2D | null | undefined

export const fontCss = (f: Font) => `${f.italic ? 'italic ' : ''}${f.weight} ${f.size}px ${f.family}`

/** Measured with a canvas, which the phone's text-size setting doesn't touch. */
export const canvasMeasure: Measure = (text, font) => {
  if (pen === undefined) {
    try {
      pen = typeof document === 'undefined' || navigator.userAgent.includes('jsdom') ? null : document.createElement('canvas').getContext('2d')
    } catch {
      pen = null
    }
  }
  if (!pen) return guess(text, font)
  // Measured large and scaled down: small sizes are rounded by some phones
  pen.font = fontCss({ ...font, size: 100 })
  const m = pen.measureText(text)
  const k = font.size / 100
  return { width: m.width * k, ascent: (m.fontBoundingBoxAscent ?? 80) * k, descent: (m.fontBoundingBoxDescent ?? 20) * k }
}
