import { useLayoutEffect, useRef } from 'react'
import { fade, move, still } from './move'

/**
 * An amount whose changed digits roll, up when it rose and down when it fell, counted from the units side. The page always has the
 * real amount as one plain text (screen readers, copying, tests); while it rolls, a drawing without any text lies over it.
 * @param turn  a number that grows with the person's own tap. Without a new turn a changed amount is simply there: a price that
 *              moves by itself looks like surge pricing
 */
export function RollingAmount({ value, turn, ms }: { value: string; turn: number; ms: number }) {
  const text = useRef<HTMLSpanElement>(null)
  const layer = useRef<HTMLSpanElement>(null)
  const last = useRef({ value, turn })
  const stop = useRef<() => void>(() => {})
  useLayoutEffect(() => {
    const from = last.current
    last.current = { value, turn }
    if (from.value === value) return
    // A roll still going ends at its total; then once from there to the newest
    stop.current()
    if (from.turn === turn || still() || !text.current || !layer.current) return
    stop.current = roll(text.current, layer.current, from.value, value, ms)
  }, [value, turn, ms])
  useLayoutEffect(() => () => stop.current(), [])
  return (
    <span className="relative inline-block whitespace-nowrap tabular-nums">
      <span ref={text} data-amount>
        {value}
      </span>
      <span ref={layer} aria-hidden data-roll className="pointer-events-none absolute top-0 left-0 whitespace-nowrap" />
    </span>
  )
}

const digit = (c: string | undefined) => c !== undefined && /\d/.test(c)
const worth = (s: string) => Number(s.replace(/[^\d.]/g, ''))

/** "from ₹1,050" as the part before the number, the number, and what comes after it (some languages say "from" after). */
export function partsOf(s: string): [string, string, string] {
  const m = /^(\D*)(\d(?:.*\d)?)(\D*)$/s.exec(s)
  return m ? [m[1], m[2], m[3]] : [s, '', '']
}

/** "from ₹" as the word and the sign that belongs to the number. */
function signOf(before: string): [string, string] {
  const sign = /[^\s\p{L}\p{M}]*$/u.exec(before)![0]
  return [before.slice(0, before.length - sign.length), sign]
}

function glyph(ch: string): HTMLSpanElement {
  const el = document.createElement('span')
  el.className = 'm-glyph'
  el.dataset.ch = ch
  return el
}

/** Draws the change in `layer` over the hidden `text`; answers how to end it at once. */
function roll(text: HTMLElement, layer: HTMLElement, from: string, to: string, ms: number): () => void {
  const up = worth(to) > worth(from)
  const lay = (s: string) => {
    const [before, number, after] = partsOf(s)
    const [word, sign] = signOf(before)
    const line = [word, sign, ...number, after].map(glyph)
    layer.replaceChildren(...line)
    const left = layer.getBoundingClientRect().left
    return { word, sign, number, after, line, at: line.map((g) => g.getBoundingClientRect().left - left) }
  }
  const a = lay(from)
  const b = lay(to)
  const slide = (el: HTMLElement, dx: number) => {
    if (Math.abs(dx) > 0.3) void move(el, { transform: 'none' }, ms, { from: { transform: `translateX(${dx}px)` } })
  }
  const appear = (el: HTMLElement) => void fade(el, 1, ms, 0)
  const leave = (s: string, left: number, into: HTMLElement, inMs = 150) => {
    const el = glyph(s)
    el.style.cssText = `position:absolute;top:0;left:${left}px`
    into.append(el)
    void fade(el, 0, inMs, 1)
  }
  // "from" came or went before it: only that word fades. The sign and its number stay solid and slide to their new place as one, and
  // the digits move inside that: each from its own old place, they would cross one another
  const whole = document.createElement('span')
  whole.className = 'm-glyph'
  whole.append(...b.line.slice(1))
  layer.append(whole)
  const aside = b.at[1] - a.at[1]
  slide(whole, -aside)
  if (b.word !== a.word) {
    // It waits until the number has made room for it, and is gone before the number is there: never one over the other
    if (b.word) void move(b.line[0], { opacity: '1' }, ms * 0.6, { ease: 'linear', delay: ms * 0.4, from: { opacity: '0' } })
    if (a.word) leave(a.word, 0, layer, 60)
  }
  if (b.sign !== a.sign) appear(b.line[1])
  const end = b.line.length - 1
  if (b.after === a.after) slide(b.line[end], a.at[a.at.length - 1] + aside - b.at[end])
  else {
    appear(b.line[end])
    if (a.after) leave(a.after, a.at[a.at.length - 1] - a.at[1], whole)
  }
  for (let i = 0; i < b.number.length; i++) {
    const j = a.number.length - (b.number.length - i)
    const [old, now] = [a.number[j], b.number[i]]
    const el = b.line[i + 2]
    if (old === undefined || (old !== now && !(digit(old) && digit(now)))) {
      appear(el)
      continue
    }
    const dx = a.at[j + 2] + aside - b.at[i + 2]
    if (old === now) {
      slide(el, dx)
      continue
    }
    const [arriving, going] = [glyph(now), glyph(old)]
    const cell = document.createElement('span')
    cell.className = 'm-glyph m-window'
    cell.append(arriving, going)
    el.replaceWith(cell)
    const d = up ? 100 : -100
    void move(arriving, { transform: 'translateY(0%)' }, ms, { from: { transform: `translateY(${d}%)` } })
    void move(going, { transform: `translateY(${-d}%)` }, ms, { from: { transform: 'translateY(0%)' } })
    slide(cell, dx)
  }
  // Digits and commas the new amount no longer has
  for (let j = 0; j < a.number.length - b.number.length; j++) leave(a.number[j], a.at[j + 2] - a.at[1], whole)
  text.style.opacity = '0'
  const done = () => {
    clearTimeout(timer)
    text.style.opacity = ''
    layer.replaceChildren()
  }
  const timer = setTimeout(done, ms + 20)
  return done
}
