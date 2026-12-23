/*
 * "To new people nearby": designs 20 ("My salon", with the salon's photo) and 21 ("Our prices"), each in the look of
 * the salon's kind: an awning or a barber pole (men's and unisex), a garland (parlour), a plain gilt frame (premium
 * and spa). 400 x 500, like the other designs (designs.tsx).
 */
import { Jasmine, Leaf, Pole, Rose } from './art'
import { scriptOf, type TextBox } from './layout'
import { ICON_DRAWINGS, type ServiceIconName } from '../lib/serviceIcons'
import { createElement } from 'react'
import type { Design, Words } from './designs'
import type { CardPrice, CardSalonKind } from './types'

type Look = 'men' | 'parlour' | 'fine'
export const lookOf = (kind: CardSalonKind | undefined): Look => (kind === 'parlour' ? 'parlour' : kind === 'premium' || kind === 'spa' ? 'fine' : 'men')

/** The premium look shows only the photo and the name: the line stands beside the picture, not on it. */
export const salonCardWords = (kind: CardSalonKind | undefined) => lookOf(kind) !== 'fine'

const GOLD = ['#c98a2b', '#f0b445', '#ffd68a', '#fff3d6']
const firstOf = (s: string) => [...s.trim()][0] ?? ''

/** The salon's first letter, where the photo would be when there is none to show. */
const letter = (salon: string, x: number, y: number, size: number, color: string) => (
  <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fill={color} opacity=".75" style={{ fontFamily: 'sans-serif', fontWeight: 700, fontSize: size }}>
    {firstOf(salon)}
  </text>
)

const Awning = () => (
  <g>
    {Array.from({ length: 10 }, (_, i) => (
      <path key={i} d={`M${i * 40} 0h40v62a20 20 0 0 1 -40 0z`} fill={['#e0313f', '#f7f9ff', '#2f7fe6', '#f7f9ff'][i % 4]} />
    ))}
    {Array.from({ length: 10 }, (_, i) => (
      <path key={i} d={`M${i * 40} 62a20 20 0 0 0 40 0v-10h-40z`} fill="#04102a" opacity=".14" />
    ))}
    <rect width="400" height="12" fill="#04102a" opacity=".25" />
  </g>
)

const fineDefs = (u: (s: string) => string) => (
  <>
    <linearGradient id={u('l')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f4dcae" /><stop offset=".5" stopColor="#c99a55" /><stop offset="1" stopColor="#f0d29a" /></linearGradient>
    <linearGradient id={u('a')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#071733" stopOpacity="0" /><stop offset=".6" stopColor="#071733" stopOpacity=".9" /><stop offset="1" stopColor="#071733" /></linearGradient>
  </>
)
const frame = (u: (s: string) => string) => <rect x="14" y="14" width="372" height="472" fill="none" stroke={`url(#${u('l')})`} strokeWidth="1.6" />
const fineName = (d: Words, y: number, size: number): TextBox[] => [
  { text: d.salon, x: 30, y, w: 340, h: 58, size, face: 'fine', weight: 500, color: '#fbf3e2', lh: 1.05 },
  { text: d.area, x: 30, y: y + 72, w: 340, h: 26, size: 16, weight: 600, color: '#ecd3a2', track: 0.16, caps: true },
]

const parlourDefs = (u: (s: string) => string) => (
  <>
    <radialGradient id={u('g')} cx=".5" cy=".4" r=".75"><stop offset="0" stopColor="#6d2a63" /><stop offset="1" stopColor="#1d1742" /></radialGradient>
    <linearGradient id={u('l')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffe9c9" /><stop offset=".5" stopColor="#eea860" /><stop offset="1" stopColor="#ffdcb0" /></linearGradient>
  </>
)

export function mySalon(d: Words, u: (s: string) => string): Design {
  const look = lookOf(d.kind)
  if (look === 'parlour') {
    const oval = 'M74 170a126 142 0 1 0 252 0a126 142 0 1 0 -252 0Z'
    return {
      defs: parlourDefs(u),
      under: (
        <>
          <rect width="400" height="500" fill={`url(#${u('g')})`} />
          {Array.from({ length: 28 }, (_, i) => {
            const t = (i / 28) * Math.PI * 2
            return <circle key={i} cx={200 + Math.cos(t) * 141} cy={170 + Math.sin(t) * 157} r="13" fill={`url(#${u('l')})`} />
          })}
          <ellipse cx="200" cy="170" rx="138" ry="154" fill="#2a1746" />
          {d.bare && letter(d.salon, 200, 170, 130, '#ffd3df')}
        </>
      ),
      photo: { x: 74, y: 28, w: 252, h: 300, clip: { kind: 'path', d: oval } },
      over: (
        <>
          <ellipse cx="200" cy="170" rx="126" ry="142" fill="none" stroke={`url(#${u('l')})`} strokeWidth="4" />
          <Jasmine x={24} y={6} len={230} /><Jasmine x={376} y={6} len={230} />
          <Leaf x={92} y={300} a={150} /><Leaf x={308} y={300} a={30} /><Leaf x={120} y={318} a={196} s={0.9} /><Leaf x={280} y={318} a={-16} s={0.9} />
          <Rose x={92} y={296} r={34} /><Rose x={308} y={296} r={34} /><Rose x={136} y={320} r={21} c={GOLD} /><Rose x={264} y={320} r={21} c={GOLD} />
        </>
      ),
      boxes: [
        { text: d.words, x: 20, y: 346, w: 360, h: 76, size: 32, face: 'soft', weight: 400, color: '#ffd3df', lh: 1.1 },
        { text: d.salon, x: 24, y: 430, w: 352, h: 34, size: 27 },
        { text: d.area, x: 24, y: scriptOf(d.salon) === 'latin' ? 467 : 468, w: 352, h: 20, size: 16, weight: 600, color: '#c4d1ea' },
      ],
      face: { x: 74, y: 28, w: 252, h: 300 },
    }
  }
  if (look === 'fine') {
    return {
      defs: fineDefs(u),
      under: (
        <>
          <rect width="400" height="500" fill="#071733" />
          {d.bare && letter(d.salon, 200, 190, 170, '#f3d9a4')}
        </>
      ),
      photo: { x: 0, y: 0, w: 400, h: 430, clip: { kind: 'rect', r: 0 } },
      over: (
        <>
          <rect y="230" width="400" height="201" fill={`url(#${u('a')})`} />
          <rect y="429" width="400" height="71" fill="#071733" />
          {frame(u)}
          <path d="M176 432H224" stroke={`url(#${u('l')})`} strokeWidth="1.6" />
        </>
      ),
      boxes: fineName(d, 368, 52),
      face: { x: 0, y: 0, w: 400, h: 368 },
    }
  }
  return {
    defs: (
      <linearGradient id={u('a')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0a1f44" stopOpacity="0" /><stop offset=".62" stopColor="#0a1f44" stopOpacity=".88" /><stop offset="1" stopColor="#0a1f44" /></linearGradient>
    ),
    under: (
      <>
        <rect width="400" height="500" fill="#0a1f44" />
        {d.bare && letter(d.salon, 200, 165, 170, '#6fb2ff')}
      </>
    ),
    photo: { x: 0, y: 0, w: 400, h: 400, clip: { kind: 'rect', r: 0 } },
    over: (
      <>
        <rect y="170" width="400" height="171" fill={`url(#${u('a')})`} />
        <rect y="340" width="400" height="160" fill="#0a1f44" />
        <Awning />
        <rect x="28" y="380" width="58" height="6" rx="3" fill="#f58a07" />
      </>
    ),
    boxes: [
      { text: d.words, x: 26, y: 238, w: 348, h: 132, size: 62, face: 'strong', weight: 400, caps: true, color: '#fff8ea', align: 'left', v: 'end', lh: 1.06, shadow: { dy: 3, color: 'rgba(4,16,42,.55)' } },
      { text: d.salon, x: 26, y: 394, w: 348, h: 72, size: 34, align: 'left', lh: 1.05 },
      { text: d.area, x: 26, y: 468, w: 348, h: 22, size: 17, weight: 600, align: 'left', color: '#c4d1ea' },
    ],
    face: { x: 0, y: 74, w: 400, h: 164 },
  }
}

interface Rows {
  y: number
  gap: number
  x: number
  w: number
  name: string
  amount: string
  face: 'soft' | 'fine' | 'plain'
  size: number
  priceSize: number
  line: string
  icon?: string
  nameWeight?: number
  dotted?: boolean
}

const Icon = ({ name, x, y, color }: { name: string; x: number; y: number; color: string }) => (
  <svg x={x} y={y} width="34" height="34" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {(ICON_DRAWINGS[name as ServiceIconName] ?? ICON_DRAWINGS.OTHER).map(([tag, attrs], i) => createElement(tag, { key: i, ...attrs }))}
  </svg>
)

/** Up to three services, each with its price at the right: the usual price, never a crossed-out one. */
function rows(prices: readonly CardPrice[], o: Rows) {
  const marks: React.ReactNode[] = []
  const boxes: TextBox[] = []
  const shown = prices.slice(0, 3)
  shown.forEach((p, i) => {
    const y = o.y + i * o.gap
    const pw = p.from ? 158 : 110
    const start = o.x + (o.icon ? 48 : 0)
    if (o.icon) marks.push(<Icon key={`i${i}`} name={p.icon} x={o.x} y={y + 9} color={o.icon} />)
    if (i < shown.length - 1)
      marks.push(<path key={`l${i}`} d={`M${o.x} ${y + (o.gap + 52) / 2}H${o.x + o.w}`} stroke={o.line} strokeWidth="1.6" strokeDasharray={o.dotted ? '2 7' : undefined} strokeLinecap="round" />)
    boxes.push(
      { text: p.name, x: start, y, w: o.x + o.w - pw - start - 8, h: 52, size: o.size, face: o.face, weight: o.nameWeight ?? 600, align: 'left', color: o.name },
      { text: p.price, x: o.x + o.w - pw, y, w: pw, h: 52, size: o.priceSize, face: o.face === 'plain' ? 'strong' : o.face, weight: 400, align: 'right', color: o.amount },
    )
  })
  return { marks, boxes }
}

export function ourPrices(d: Words, u: (s: string) => string): Design {
  const look = lookOf(d.kind)
  const prices = d.prices ?? []
  if (look === 'parlour') {
    const r = rows(prices, { y: 146, gap: 72, x: 62, w: 276, name: '#3a1a45', amount: '#8a1f55', face: 'soft', size: 30, priceSize: 34, line: '#e6cba6', icon: '#a8437a', nameWeight: 400 })
    return {
      defs: parlourDefs(u),
      under: (
        <>
          <rect width="400" height="500" fill={`url(#${u('g')})`} />
          <rect x="30" y="26" width="340" height="356" rx="22" fill="#04102a" opacity=".4" transform="translate(4 8)" />
          <rect x="30" y="26" width="340" height="356" rx="22" fill="#fff6e9" />
          <rect x="40" y="36" width="320" height="336" rx="15" fill="none" stroke="#d99a4e" strokeWidth="2" />
          <path d="M120 122H184M216 122H280" stroke="#d99a4e" strokeWidth="2" strokeLinecap="round" />
          <Rose x={200} y={122} r={11} />
          {r.marks}
          <Leaf x={52} y={44} a={-10} s={0.8} /><Leaf x={44} y={52} a={100} s={0.8} /><Leaf x={348} y={44} a={190} s={0.8} /><Leaf x={356} y={52} a={80} s={0.8} />
          <Rose x={42} y={40} r={27} /><Rose x={358} y={40} r={27} />
        </>
      ),
      boxes: [
        { text: d.title ?? '', x: 70, y: 46, w: 260, h: 70, size: 46, face: 'soft', weight: 400, color: '#8a1f55' },
        ...r.boxes,
        { text: d.salon, x: 20, y: 396, w: 360, h: 52, size: 31, lh: 1.05 },
        { text: d.area, x: 24, y: 454, w: 352, h: 22, size: 16, weight: 600, color: '#e7d3e6' },
      ],
    }
  }
  if (look === 'fine') {
    const r = rows(prices, { y: 134, gap: 70, x: 48, w: 304, name: '#fbf3e2', amount: '#f3d9a4', face: 'fine', size: 27, priceSize: 28, line: '#54627f', nameWeight: 500 })
    return {
      defs: fineDefs(u),
      under: (
        <>
          <rect width="400" height="500" fill="#071733" />
          {frame(u)}
          <path d="M176 112H224" stroke={`url(#${u('l')})`} strokeWidth="1.6" />
          <path d="M176 430H224" stroke={`url(#${u('l')})`} strokeWidth="1.6" />
          {r.marks}
        </>
      ),
      boxes: [{ text: d.title ?? '', x: 40, y: 34, w: 320, h: 70, size: 46, face: 'fine', weight: 500, italic: true, color: '#f3d9a4' }, ...r.boxes, ...fineName(d, 366, 46)],
    }
  }
  const r = rows(prices, { y: 138, gap: 76, x: 60, w: 312, name: '#eef3ff', amount: '#ffbe7b', face: 'plain', size: 25, priceSize: 42, line: '#5a7bb5', icon: '#6fb2ff', dotted: true })
  return {
    under: (
      <>
        <rect width="400" height="500" fill="#0a1f44" />
        <rect x="34" width="366" height="500" fill="#0d2652" />
        <Pole x={0} y={-20} w={34} h={540} id={u('p')} />
        <rect x="60" y="110" width="58" height="6" rx="3" fill="#f58a07" />
        {r.marks}
      </>
    ),
    boxes: [
      { text: d.title ?? '', x: 58, y: 24, w: 318, h: 82, size: 64, face: 'strong', weight: 400, caps: true, align: 'left', color: '#fff8ea' },
      ...r.boxes,
      { text: d.salon, x: 58, y: 386, w: 318, h: 74, size: 32, align: 'left', lh: 1.05 },
      { text: d.area, x: 58, y: 464, w: 318, h: 22, size: 17, weight: 600, align: 'left', color: '#c4d1ea' },
    ],
  }
}
