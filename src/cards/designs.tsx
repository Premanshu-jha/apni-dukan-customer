/*
 * The ready-made designs, 400 x 500 (4:5). Each is its drawing below the photo, where the photo goes, its drawing
 * above the photo, and its boxes of words. The screen and the shared picture are both made from this.
 */
import type { ReactNode } from 'react'
import { Chair, Flame, Flower, Jasmine, Leaf, Mirror, Pole, Rose } from './art'
import { ARCH, CONFETTI, ORANGE, YELLOW } from './shapes'
import { mySalon, ourPrices } from './newPeople'
import { canvasMeasure, fontFor, scriptOf, type Measure, type TextBox } from './layout'
import type { CardPrice, CardSalonKind, DrawnName } from './types'

export type Clip = { kind: 'rect'; r: number } | { kind: 'path'; d: string }
export interface Spot {
  x: number
  y: number
  w: number
  h: number
  clip: Clip
  /** The whole spot, clip and all, moved up or down */
  dy?: number
}
export interface Words {
  salon: string
  area: string
  words: string
  happy: string
  /** Designs 20 and 21 */
  kind?: CardSalonKind
  title?: string
  prices?: readonly CardPrice[]
  /** "My salon" with no photo to show: the salon's first letter stands in its place */
  bare?: boolean
}
export interface Design {
  under: ReactNode
  photo?: Spot
  over?: ReactNode
  /** Gradients and the like that both drawings use */
  defs?: ReactNode
  boxes: TextBox[]
  /** The part of the photo the words stay off (faces are up here); none for a drawn card */
  face?: { x: number; y: number; w: number; h: number }
}

/** Photo cards: how an ordinary photo is pulled towards the card's colours (photo.ts) */
export const TINTS: Partial<Record<DrawnName, [dark: string, light: string, amount: number]>> = {
  poster: ['#0a1f44', '#fff3dc', 0.12],
  arch: ['#2a1746', '#ffe9d6', 0.14],
  quiet: ['#071733', '#f8e8c4', 0.18],
  vanity: ['#2a1540', '#ffe6da', 0.14],
  salon: ['#0a1f44', '#fff3dc', 0.12],
}

/** The salon's name and area at the foot of a card */
function foot(d: Words, y: number, size = 27, sub = '#c4d1ea'): TextBox[] {
  const tall = scriptOf(d.salon) !== 'latin'
  return [
    { text: d.salon, x: 24, y, w: 352, h: 34, size },
    { text: d.area, x: 24, y: y + (tall ? 38 : 37), w: 352, h: tall ? 20 : 22, size: 16, weight: 600, color: sub },
  ]
}

const DRAW: Record<DrawnName, (d: Words, u: (s: string) => string, measure: Measure) => Design> = {
  salon: mySalon,
  prices: ourPrices,
  // Men's: his own shop, a barber pole down the side, big painted letters
  poster: (d, u, measure) => {
    const name: TextBox = { text: d.salon, x: 54, y: 0, w: 334, h: 44, size: scriptOf(d.salon) === 'latin' ? 38 : 33, align: 'left', lh: 1.05 }
    const two = measure(d.salon, fontFor(name, scriptOf(d.salon), name.size)).width > name.w
    const top = two ? 380 : 418
    // Tamil's three lines start on the photo's lower edge at full size: a lower box sets them smaller and lower
    const low = /[\u0B80-\u0BFF]/.test(d.words)
    return {
      defs: (
        <linearGradient id={u('a')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0a1f44" stopOpacity="0" />
          <stop offset=".5" stopColor="#0a1f44" stopOpacity=".8" />
          <stop offset="1" stopColor="#0a1f44" />
        </linearGradient>
      ),
      under: <rect width="400" height="500" fill="#0a1f44" />,
      photo: { x: 34, y: 0, w: 366, h: top - 66, clip: { kind: 'rect', r: 0 } },
      over: (
        <>
          <rect x="34" y={top - 246} width="366" height="182" fill={`url(#${u('a')})`} />
          <Pole x={0} y={-20} w={34} h={540} id={u('p')} />
          <rect x="56" y={top - 8} width="58" height="6" rx="3" fill="#f58a07" />
        </>
      ),
      boxes: [
        { text: d.words, x: 54, y: top - (low ? 144 : 172), w: 330, h: low ? 126 : 154, size: 76, face: 'strong', weight: 400, caps: true, color: '#fff8ea', align: 'left', v: 'end', lh: 1.06, shadow: { dy: 3, color: 'rgba(4,16,42,.55)' } },
        { ...name, y: top + 6, h: two ? 82 : 44 },
        { text: d.area, x: 54, y: 471, w: 330, h: 22, size: 17, weight: 600, align: 'left', color: '#c4d1ea' },
      ],
      face: { x: 34, y: 0, w: 366, h: top - 172 },
    }
  },
  // No photo needed: the chair under one lamp
  chair: (d, u) => ({
    under: (
      <>
        <defs>
          <linearGradient id={u('s')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffd9a0" stopOpacity=".5" /><stop offset="1" stopColor="#ffbe7b" stopOpacity=".04" /></linearGradient>
          <radialGradient id={u('f')}><stop offset="0" stopColor="#ffbe7b" stopOpacity=".5" /><stop offset="1" stopColor="#ffbe7b" stopOpacity="0" /></radialGradient>
          <pattern id={u('t')} width="50" height="25" patternUnits="userSpaceOnUse"><path d="M0 12.5 25 0 50 12.5 25 25Z" fill="#12305f" /></pattern>
        </defs>
        <rect width="400" height="500" fill="#0c2148" />
        <rect y="386" width="400" height="114" fill="#091a3a" /><rect y="386" width="400" height="50" fill={`url(#${u('t')})`} opacity=".7" />
        <path d="M190 40H210L384 422H16Z" fill={`url(#${u('s')})`} />
        <ellipse cx="200" cy="414" rx="184" ry="32" fill={`url(#${u('f')})`} />
        <path d="M200 0V20" stroke="#5a7bb5" strokeWidth="4" /><path d="M166 44C168 24 184 17 200 17 216 17 232 24 234 44Z" fill="#f58a07" /><ellipse cx="200" cy="44" rx="34" ry="6" fill="#ffe9c7" />
        <Chair x={200} y={272} s={0.66} id={u('c')} />
      </>
    ),
    boxes: [{ text: d.words, x: 22, y: 58, w: 356, h: 104, size: 50, face: 'strong', weight: 400, caps: true, color: '#fff8ea', lh: 1.08 }, ...foot(d, 438)],
  }),
  // Parlour: a Hyderabad arch, roses and jasmine
  arch: (d, u) => ({
    defs: (
      <>
        <linearGradient id={u('l')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffe9c9" /><stop offset=".5" stopColor="#eea860" /><stop offset="1" stopColor="#ffdcb0" /></linearGradient>
      </>
    ),
    under: (
      <>
        <defs>
          <pattern id={u('j')} width="40" height="40" patternUnits="userSpaceOnUse"><path d="M20 2 38 20 20 38 2 20Z M20 11 29 20 20 29 11 20Z M0 0 7 7M40 0 33 7M0 40 7 33M40 40 33 33" fill="none" stroke="#ff9db8" strokeWidth="1.5" opacity=".3" /></pattern>
          <linearGradient id={u('b')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#33204f" /><stop offset="1" stopColor="#151f49" /></linearGradient>
        </defs>
        <rect width="400" height="500" fill={`url(#${u('b')})`} /><rect width="400" height="400" fill={`url(#${u('j')})`} />
        <g transform="translate(0 -8)">
          <path d={ARCH} fill="none" stroke="#2a2050" strokeWidth="38" /><path d={ARCH} fill="none" stroke={`url(#${u('l')})`} strokeWidth="22" strokeLinejoin="round" /><path d={ARCH} fill="#2a2050" stroke="#2a2050" strokeWidth="15" strokeLinejoin="round" />
        </g>
      </>
    ),
    photo: { x: 62, y: 34, w: 276, h: 345, clip: { kind: 'path', d: ARCH }, dy: -8 },
    over: (
      <>
        <path d={ARCH} transform="translate(0 -8)" fill="none" stroke={`url(#${u('l')})`} strokeWidth="4" strokeLinejoin="round" />
        <Jasmine x={26} y={8} len={190} /><Jasmine x={374} y={8} len={190} /><Jasmine x={50} y={8} len={96} /><Jasmine x={350} y={8} len={96} />
        <rect y="352" width="400" height="148" fill="#14204a" /><rect y="350" width="400" height="4" fill={`url(#${u('l')})`} />
        <Leaf x={74} y={352} a={-24} s={0.8} /><Leaf x={326} y={352} a={204} s={0.8} /><Leaf x={34} y={344} a={-70} s={0.8} /><Leaf x={366} y={344} a={-110} s={0.8} />
        <Rose x={40} y={350} r={28} /><Rose x={360} y={350} r={28} /><Rose x={76} y={358} r={18} c={['#c98a2b', '#f0b445', '#ffd68a', '#fff3d6']} /><Rose x={324} y={358} r={18} c={['#c98a2b', '#f0b445', '#ffd68a', '#fff3d6']} />
      </>
    ),
    boxes: [{ text: d.words, x: 22, y: 376, w: 356, h: 58, size: 25, face: 'soft', weight: 400, color: '#ffd3df', lh: 1.12 }, ...foot(d, 440, 24)],
    face: { x: 62, y: 26, w: 276, h: 318 },
  }),
  // Premium: his photo and his name, nothing else
  quiet: (d, u) => ({
    defs: <linearGradient id={u('l')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f4dcae" /><stop offset=".5" stopColor="#c99a55" /><stop offset="1" stopColor="#f0d29a" /></linearGradient>,
    under: <rect width="400" height="500" fill="#071733" />,
    photo: { x: 28, y: 28, w: 344, h: 318, clip: { kind: 'rect', r: 0 } },
    over: (
      <>
        <rect x="14" y="14" width="372" height="472" fill="none" stroke={`url(#${u('l')})`} strokeWidth="1.6" />
        <rect x="28" y="28" width="344" height="318" fill="none" stroke="#071733" strokeOpacity=".35" strokeWidth="2" />
        <path d="M176 430H224" stroke="#c99a55" strokeWidth="1.6" />
      </>
    ),
    boxes: [
      { text: d.salon, x: 30, y: 356, w: 340, h: 64, size: 50, face: 'fine', weight: 500, color: '#fbf3e2', lh: 1.05 },
      { text: d.area, x: 30, y: 440, w: 340, h: 28, size: 16, weight: 600, color: '#ecd3a2', track: 0.16, caps: true },
    ],
    face: { x: 28, y: 28, w: 344, h: 318 },
  }),
  // No photo needed, any kind of salon: a lit dressing mirror and fresh flowers
  mirror: (d, u) => {
    const gold: [string, string, string, string] = ['#c98a2b', '#f0b445', '#ffd68a', '#fff3d6']
    const bunch = (o = 1) => (
      <g opacity={o}>
        <Leaf x={196} y={276} a={-150} s={1.35} /><Leaf x={204} y={276} a={-30} s={1.35} /><Leaf x={196} y={262} a={-118} s={1.35} c="#268a5b" /><Leaf x={204} y={262} a={-62} s={1.35} c="#268a5b" /><Leaf x={200} y={250} a={-90} s={1.5} />
        <Jasmine x={150} y={262} len={64} tilt={24} /><Jasmine x={250} y={262} len={64} tilt={-24} />
        <Rose x={160} y={250} r={25} c={gold} /><Rose x={240} y={250} r={25} c={gold} /><Rose x={178} y={214} r={22} c={['#e9dcc9', '#fff6e6', '#fffdf6', '#e2c79f']} /><Rose x={223} y={214} r={22} /><Rose x={200} y={252} r={33} />
      </g>
    )
    return {
      under: (
        <>
          <defs>
            <linearGradient id={u('v')} x1="0" x2="1"><stop offset="0" stopColor="#2b8f86" /><stop offset=".35" stopColor="#c8fff0" /><stop offset=".6" stopColor="#57c9b4" /><stop offset="1" stopColor="#1f6f6c" /></linearGradient>
            <linearGradient id={u('d')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1d5560" /><stop offset="1" stopColor="#0d3247" /></linearGradient>
            <clipPath id={u('k')}><circle cx="200" cy="226" r="100" /></clipPath>
          </defs>
          <rect width="400" height="500" fill="#081d3c" />
          <Mirror x={200} y={226} r={100} id={u('m')} />
          <g clipPath={`url(#${u('k')})`}><g transform="translate(236 146) scale(.42)">{bunch(0.42)}</g><path d="M116 250L222 128M138 268L250 140" stroke="#fff" strokeWidth="9" opacity=".08" /></g>
          <rect y="352" width="400" height="148" fill={`url(#${u('d')})`} /><rect y="350" width="400" height="5" fill="#a7f3d0" opacity=".55" />
          <ellipse cx="200" cy="362" rx="62" ry="8" fill="#04102a" opacity=".5" />
          <path d="M172 282H228C232 306 240 318 238 336 237 354 224 360 200 360 176 360 163 354 162 336 160 318 168 306 172 282Z" fill={`url(#${u('v')})`} /><path d="M170 282H230" stroke="#eafff5" strokeWidth="5" strokeLinecap="round" />
          <g transform="translate(0 18)">{bunch()}</g>
        </>
      ),
      boxes: [
        { text: d.words, x: 22, y: 8, w: 356, h: 82, size: 38, face: 'soft', weight: 400, color: '#ffffff', lh: 1.05 },
        { text: d.salon, x: 24, y: 378, w: 352, h: 72, size: 34, lh: 1.05 },
        { text: d.area, x: 24, y: 452, w: 352, h: 24, size: 16, weight: 600, color: '#a7f3d0' },
      ],
    }
  },
  // Birthday, every salon: marigold strings over the door
  marigold: (d, u) => {
    const arc = (x0: number, x1: number, y: number, dip: number, k: number) =>
      Array.from({ length: k + 1 }, (_, i) => {
        const t = i / k
        return [x0 + (x1 - x0) * t, y + Math.sin(Math.PI * t) * dip, i] as const
      })
    return {
      under: (
        <>
          <defs><radialGradient id={u('w')} cx=".5" cy=".5" r=".62"><stop offset="0" stopColor="#6a3c14" stopOpacity=".95" /><stop offset="1" stopColor="#0a1f44" stopOpacity="0" /></radialGradient></defs>
          <rect width="400" height="500" fill="#0b2148" /><rect width="400" height="500" fill={`url(#${u('w')})`} />
          {[34, 100, 167, 233, 300, 366].map((x) => <g key={x}><path d={`M${x} 12C${x + 15} 32 ${x + 13} 56 ${x} 84 ${x - 13} 56 ${x - 15} 32 ${x} 12Z`} fill="#2f9e6b" /><path d={`M${x} 18V76`} stroke="#8ff0c2" strokeWidth="1.8" opacity=".7" /></g>)}
          {[[0, 134], [134, 266], [266, 400]].map(([a, b], k) => arc(a, b, 18, 58, 6).map(([x, y, i]) => <Flower key={`${k}${i}`} x={x} y={y} r={16} c={(i + k) % 2 ? ORANGE : YELLOW} />))}
          {[14, 386].map((x) => Array.from({ length: 12 }, (_, i) => <Flower key={`${x}${i}`} x={x} y={52 + i * 27} r={15.5} c={i % 2 ? YELLOW : ORANGE} />))}
          {[14, 386].map((x) => <path key={x} d={`M${x} 360c10 12 9 24 0 36 -9 -12 -10 -24 0 -36z`} fill="#2f9e6b" />)}
          {[134, 266].map((x) => [0, 1, 2].map((i) => <Flower key={`${x}${i}`} x={x} y={48 + i * 24} r={13 - i} c={i % 2 ? ORANGE : YELLOW} />))}
          <Flower x={200} y={300} r={12} c={ORANGE} /><path d="M100 300H178M222 300H300" stroke="#f0a94e" strokeWidth="3" strokeLinecap="round" />
        </>
      ),
      boxes: [
        { text: d.happy, x: 42, y: 128, w: 316, h: 152, size: 76, face: 'soft', weight: 400, color: '#ffd66b', lh: 0.98 },
        { text: d.words, x: 48, y: 318, w: 304, h: 76, size: 25, weight: 600, color: '#fff1da', lh: 1.2 },
        ...foot(d, 424, 27, '#ffd9a0'),
      ],
    }
  },
  // Birthday, parlour: her photo in a lit dressing mirror, roses at its foot
  vanity: (d, u) => {
    const gold: [string, string, string, string] = ['#c98a2b', '#f0b445', '#ffd68a', '#fff3d6']
    return {
      under: (
        <>
          <defs><radialGradient id={u('g')} cx=".5" cy=".5" r=".6"><stop offset="0" stopColor="#8a2f63" stopOpacity=".95" /><stop offset="1" stopColor="#1b1a45" stopOpacity="0" /></radialGradient></defs>
          <rect width="400" height="500" fill="#1b1a45" /><rect y="0" width="400" height="470" fill={`url(#${u('g')})`} />
          <rect x="62" y="106" width="276" height="268" rx="46" fill="#2b2157" stroke="#eea860" strokeWidth="4" />
        </>
      ),
      photo: { x: 92, y: 132, w: 216, h: 216, clip: { kind: 'rect', r: 28 } },
      over: (
        <>
          <rect x="92" y="132" width="216" height="216" rx="28" fill="none" stroke="#ffe9c9" strokeWidth="3" />
          {[...[108, 145, 182, 218, 255, 292].flatMap((x) => [[x, 119], [x, 361]]), ...[150, 186, 222, 258, 294, 330].flatMap((y) => [[77, y], [323, y]])].map(([x, y]) => <g key={`${x}-${y}`}><circle cx={x} cy={y} r={14} fill="#fff3cf" opacity={0.24} /><circle cx={x} cy={y} r={7} fill="#fff7de" /></g>)}
          <Jasmine x={104} y={376} len={110} tilt={70} /><Jasmine x={296} y={376} len={110} tilt={-70} />
          <Leaf x={52} y={362} a={-120} /><Leaf x={348} y={362} a={-60} /><Leaf x={104} y={384} a={-10} s={0.8} /><Leaf x={296} y={384} a={190} s={0.8} />
          <Rose x={58} y={366} r={36} /><Rose x={342} y={366} r={36} /><Rose x={100} y={384} r={22} c={gold} /><Rose x={300} y={384} r={22} c={gold} />
          <rect y="406" width="400" height="94" fill="#1b1a45" />
        </>
      ),
      boxes: [
        { text: d.happy, x: 16, y: 14, w: 368, h: 90, size: 56, face: 'soft', weight: 400, color: '#ffd3df', lh: 1 },
        { text: d.words, x: 24, y: 400, w: 352, h: 32, size: 21, weight: 600, color: '#ffd3df' },
        ...foot(d, 432, 24),
      ],
      face: { x: 92, y: 132, w: 216, h: 216 },
    }
  },
  // Birthday, men's: barber poles for candles
  poles: (d, u) => ({
    under: (
      <>
        <defs>
          <radialGradient id={u('g')} cx=".5" cy=".52" r=".55"><stop offset="0" stopColor="#ffb648" stopOpacity=".62" /><stop offset=".5" stopColor="#c2571a" stopOpacity=".22" /><stop offset="1" stopColor="#0a1f44" stopOpacity="0" /></radialGradient>
        </defs>
        <rect width="400" height="500" fill="#0a1f44" />
        {CONFETTI.slice(0, 40).map((c, i) => <rect key={i} x={c.x} y={c.y * 0.8} width={i % 2 ? 16 : 10} height={5} rx="1.5" fill={['#e0313f', '#f7f9ff', '#3d9bff', '#fbbf24'][i % 4]} opacity=".8" transform={`rotate(${c.r} ${c.x} ${c.y * 0.8})`} />)}
        <rect width="400" height="500" fill={`url(#${u('g')})`} />
        <Pole x={96} y={258} w={40} h={112} id={u('1')} /><Pole x={178} y={234} w={44} h={136} id={u('2')} /><Pole x={264} y={258} w={40} h={112} id={u('3')} />
        <Flame x={116} y={250} s={0.92} /><Flame x={200} y={225} s={1.05} /><Flame x={284} y={250} s={0.92} />
        <path d="M44 376H356V392C356 398 352 402 346 402H54C48 402 44 398 44 392Z" fill="#fff8ea" /><path d="M44 376H356V384C348 396 340 384 330 384S314 398 304 390 288 384 278 386 262 400 250 390 232 384 222 386 206 398 196 390 178 384 168 386 150 400 140 390 124 384 114 386 98 398 88 390 70 384 60 386 48 392 44 386Z" fill="#e0313f" />
      </>
    ),
    boxes: [
      { text: d.happy, x: 14, y: 16, w: 372, h: 146, size: 90, face: 'strong', weight: 400, caps: true, color: '#fff8ea', lh: 1.04, shadow: { dy: 4, color: '#b3202e' } },
      { text: d.words, x: 24, y: 402, w: 352, h: 30, size: 21, weight: 600, color: '#ffe3bd' },
      ...foot(d, 432, 24),
    ],
  }),
  // Birthday, premium: gold letters on night blue
  gold: (d, u) => ({
    under: (
      <>
        <defs>
          <linearGradient id={u('l')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f7e3b8" /><stop offset=".5" stopColor="#c99a55" /><stop offset="1" stopColor="#f4dcae" /></linearGradient>
          <radialGradient id={u('g')} cx=".5" cy=".3" r=".6"><stop offset="0" stopColor="#1d3b74" /><stop offset="1" stopColor="#071733" stopOpacity="0" /></radialGradient>
        </defs>
        <rect width="400" height="500" fill="#071733" /><rect width="400" height="500" fill={`url(#${u('g')})`} />
        {CONFETTI.map((c, i) => <circle key={i} cx={c.x} cy={c.y * 0.42 + 24} r={(i % 3) * 0.8 + 0.9} fill="#f0d29a" opacity={0.35 + (i % 4) * 0.15} />)}
        <rect x="14" y="14" width="372" height="472" fill="none" stroke={`url(#${u('l')})`} strokeWidth="1.6" />
        {Array.from({ length: 25 }, (_, i) => { const a = Math.PI + (i / 24) * Math.PI, r = i % 2 ? 66 : 82; return <path key={i} d={`M${200 + Math.cos(a) * 44} ${128 + Math.sin(a) * 44}L${200 + Math.cos(a) * r} ${128 + Math.sin(a) * r}`} stroke="#e3c07f" strokeWidth="1.6" strokeLinecap="round" /> })}
        <path d="M200 80C214 98 217 109 212 118 208 126 192 126 188 118 183 109 190 101 200 80Z" fill="none" stroke="#f4dcae" strokeWidth="2.2" /><path d="M200 126V136" stroke="#f4dcae" strokeWidth="2" /><rect x="191" y="136" width="18" height="70" fill="none" stroke="#f4dcae" strokeWidth="2.2" />
        <path d="M191 154 209 144M191 174 209 164M191 194 209 184" stroke="#c99a55" strokeWidth="1.8" /><path d="M132 206H268" stroke="#c99a55" strokeWidth="2" strokeLinecap="round" />
      </>
    ),
    boxes: [
      { text: d.happy, x: 30, y: 218, w: 340, h: 132, size: 68, face: 'fine', weight: 500, color: '#f3d9a4', lh: 1, italic: true },
      { text: d.words, x: 44, y: 354, w: 312, h: 56, size: 20, weight: 500, color: '#e9eefb', lh: 1.25 },
      { text: d.salon, x: 30, y: 412, w: 340, h: 36, size: 32, face: 'fine', weight: 500, color: '#fbf3e2' },
      { text: d.area, x: 30, y: 452, w: 340, h: 22, size: 14.5, weight: 600, color: '#ecd3a2', track: 0.14, caps: true },
    ],
  }),
}

/** One design with these words. `id` keeps one card's gradients apart from another's on the same page. */
export function design(kind: DrawnName, words: Words, id: string, measure: Measure = canvasMeasure): Design {
  return DRAW[kind](words, (s) => id + s, measure)
}
