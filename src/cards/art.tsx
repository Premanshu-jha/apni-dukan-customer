/*
 * The drawn pieces the cards are made of: the designer's own drawings (flowers, the barber chair and pole, the mirror,
 * the arch). Nothing here is a photograph, a character or anyone's mark.
 */
export function Flower({ x, y, r, c }: { x: number; y: number; r: number; c: [string, string, string] }) {
  const ring = (n: number, R: number, pr: number, fill: string, off = 0) =>
    Array.from({ length: n }, (_, i) => {
      const a = ((i + off) / n) * Math.PI * 2
      return <circle key={`${R}-${i}`} cx={+(x + Math.cos(a) * R).toFixed(1)} cy={+(y + Math.sin(a) * R).toFixed(1)} r={pr} fill={fill} />
    })
  return (
    <g>
      {ring(11, r * 0.74, r * 0.3, c[0])}
      {ring(9, r * 0.48, r * 0.27, c[1], 0.5)}
      {ring(6, r * 0.22, r * 0.22, c[2])}
      <circle cx={x} cy={y} r={r * 0.13} fill={c[0]} />
    </g>
  )
}

/** A classic barber chair, from the front. */
export function Chair({ x, y, s, id }: { x: number; y: number; s: number; id: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <defs>
        <linearGradient id={`${id}r`} x1="0" x2="1"><stop offset="0" stopColor="#8f1420" /><stop offset=".3" stopColor="#d32f3a" /><stop offset=".55" stopColor="#ea5058" /><stop offset="1" stopColor="#8f1420" /></linearGradient>
        <linearGradient id={`${id}c`} x1="0" x2="1"><stop offset="0" stopColor="#7f92b8" /><stop offset=".35" stopColor="#f4f8ff" /><stop offset=".6" stopColor="#b5c4e2" /><stop offset="1" stopColor="#5d7199" /></linearGradient>
      </defs>
      <ellipse cx={0} cy={233} rx={112} ry={15} fill="#04102a" opacity={0.7} />
      {/* base and post */}
      <path d="M-62 226C-62 212 -30 206 0 206 30 206 62 212 62 226 62 234 30 238 0 238 -30 238 -62 234 -62 226Z" fill={`url(#${id}c)`} />
      <rect x={-13} y={150} width={26} height={64} fill={`url(#${id}c)`} />
      <rect x={-19} y={150} width={38} height={12} rx={4} fill={`url(#${id}c)`} />
      {/* headrest */}
      <rect x={-9} y={-122} width={18} height={24} fill={`url(#${id}c)`} />
      <rect x={-36} y={-152} width={72} height={36} rx={15} fill={`url(#${id}r)`} />
      <path d="M-24 -145H24" stroke="#ffb3b0" strokeWidth={4} strokeLinecap="round" opacity={0.6} />
      {/* back */}
      <path d="M-62 -84C-62 -100 -50 -106 -34 -107 -12 -109 12 -109 34 -107 50 -106 62 -100 62 -84L56 66H-56Z" fill={`url(#${id}c)`} />
      <path d="M-53 -80C-53 -92 -44 -97 -32 -98 -11 -100 11 -100 32 -98 44 -97 53 -92 53 -80L48 60H-48Z" fill={`url(#${id}r)`} />
      <g stroke="#7d0f1a" strokeWidth={2.5} fill="none" opacity={0.65}>
        <path d="M-51 -62 0 -22 51 -62M-50 -22 0 18 50 -22M-49 18 0 58 49 18M-49 -2-50 -62M0 -22-28 -98M0 -22 28 -98M-50 -22 0 -62 50 -22M-49 18 0 -22 49 18M-48 58 0 18 48 58M-28 -98 0 -62 28 -98" />
      </g>
      {[[0, -62], [-26, -42], [26, -42], [0, -22], [-26, -2], [26, -2], [0, 18], [-25, 38], [25, 38]].map(([a, b]) => <circle key={`${a}${b}`} cx={a} cy={b} r={3.6} fill="#ffd2cf" />)}
      {/* seat */}
      <path d="M-66 62H66C76 62 80 70 80 78L82 96C82 106 76 112 66 112H-66C-76 112 -82 106 -82 96L-80 78C-80 70 -76 62 -66 62Z" fill={`url(#${id}r)`} />
      <path d="M-60 71H60" stroke="#ffb3b0" strokeWidth={5} strokeLinecap="round" opacity={0.55} />
      <rect x={-78} y={112} width={156} height={12} rx={5} fill={`url(#${id}c)`} />
      <path d="M-46 124H46L34 152H-34Z" fill="#33507f" />
      {/* arms */}
      {[-1, 1].map((k) => (
        <g key={k} transform={`scale(${k} 1)`}>
          <path d="M84 24V100" stroke={`url(#${id}c)`} strokeWidth={11} />
          <path d="M84 26V100" stroke="#e8effd" strokeWidth={6} />
          <rect x={68} y={2} width={32} height={26} rx={12} fill={`url(#${id}r)`} />
          <path d="M76 9H91" stroke="#ffb3b0" strokeWidth={3.5} strokeLinecap="round" opacity={0.7} />
          <circle cx={84} cy={100} r={9} fill="#c4d1ea" />
        </g>
      ))}
      {/* footrest */}
      <path d="M-34 124 -44 186M34 124 44 186" stroke="#c4d1ea" strokeWidth={6} strokeLinecap="round" />
      <rect x={-56} y={182} width={112} height={17} rx={7} fill={`url(#${id}c)`} />
      <path d="M-44 188H44M-44 193H44" stroke="#5d7199" strokeWidth={1.8} />
    </g>
  )
}


export function Mirror({ x, y, r, id }: { x: number; y: number; r: number; id: string }) {
  const n = 16
  return (
    <g>
      <defs>
        <radialGradient id={`${id}m`} cx=".4" cy=".32" r=".85"><stop offset="0" stopColor="#1f5b63" /><stop offset=".6" stopColor="#11424f" /><stop offset="1" stopColor="#0b2b40" /></radialGradient>
        <radialGradient id={`${id}h`}><stop offset=".55" stopColor="#3ddc97" stopOpacity=".34" /><stop offset="1" stopColor="#3ddc97" stopOpacity="0" /></radialGradient>
      </defs>
      <circle cx={x} cy={y} r={r * 1.75} fill={`url(#${id}h)`} />
      <circle cx={x} cy={y} r={r + 27} fill="#0f2752" stroke="#3ddc97" strokeWidth={3} />
      <circle cx={x} cy={y} r={r} fill={`url(#${id}m)`} stroke="#a7f3d0" strokeWidth={3} />
      <path d={`M${x - r * 0.72} ${y + r * 0.1}A${r * 0.74} ${r * 0.74} 0 0 1 ${x - r * 0.1} ${y - r * 0.73}`} stroke="#fff" strokeWidth={7} strokeLinecap="round" fill="none" opacity={0.28} />
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + Math.PI / n
        const bx = x + Math.cos(a) * (r + 13.5), by = y + Math.sin(a) * (r + 13.5)
        return <g key={i}><circle cx={bx} cy={by} r={13} fill="#fff3cf" opacity={0.2} /><circle cx={bx} cy={by} r={7.4} fill="#fff3cf" /></g>
      })}
    </g>
  )
}


/** A string of jasmine buds */
export function Jasmine({ x, y, len, tilt = 0 }: { x: number; y: number; len: number; tilt?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt})`}>
      {Array.from({ length: Math.floor(len / 11) }, (_, i) => (
        <g key={i} transform={`translate(0 ${i * 11})`}>
          <path d="M0 0C-4 -3 -12 -3 -14 3 -11 8 -4 7 0 4Z" fill={i % 2 ? '#fffdf3' : '#f1ecd9'} />
          <path d="M0 0C4 -3 12 -3 14 3 11 8 4 7 0 4Z" fill={i % 2 ? '#f1ecd9' : '#fffdf3'} />
          <ellipse cy={5} rx={4.6} ry={7} fill="#fffdf3" />
          <path d="M-3 -1h6l-3 4z" fill="#7fb98a" />
        </g>
      ))}
    </g>
  )
}
export function Rose({ x, y, r, c = ['#a81f4c', '#d43a6a', '#f2668f', '#ff9db8'] }: { x: number; y: number; r: number; c?: string[] }) {
  const ring = (k: number, R: number, p: number, f: string, o: number) => Array.from({ length: k }, (_, i) => { const a = ((i + o) / k) * Math.PI * 2; return <circle key={`${R}${i}`} cx={+(Math.cos(a) * R).toFixed(1)} cy={+(Math.sin(a) * R).toFixed(1)} r={p} fill={f} /> })
  return (
    <g transform={`translate(${x} ${y}) scale(${r / 30})`}>
      {ring(7, 17, 13, c[0], 0)}{ring(6, 12, 11, c[1], 0.4)}{ring(5, 7, 8.5, c[2], 0.1)}
      <circle r={7} fill={c[1]} />
      <path d="M-5 2C-5 -5 4 -6 5 0 5 5 -1 5 -1 1M-11 4C-9 13 6 14 11 6M-4 -11C4 -14 12 -9 13 -2" fill="none" stroke={c[3]} strokeWidth={2.2} strokeLinecap="round" />
    </g>
  )
}
export const Leaf = ({ x, y, a, s = 1, c = '#2f9e6b' }: { x: number; y: number; a: number; s?: number; c?: string }) => (
  <g transform={`translate(${x} ${y}) rotate(${a}) scale(${s})`}><path d="M0 0C10 -14 34 -14 46 0 34 14 10 14 0 0Z" fill={c} /><path d="M4 0H40" stroke="#8ff0c2" strokeWidth={1.6} opacity={0.7} /></g>
)
/** A barber pole: turning red, white and blue under glass, between chrome caps. */
export function Pole({ x, y, w, h, id }: { x: number; y: number; w: number; h: number; id: string }) {
  const s = w * 0.95
  return (
    <g>
      <defs>
        <pattern id={`${id}s`} width={s * 2} height={s * 2} patternUnits="userSpaceOnUse" patternTransform={`translate(${x} ${y}) rotate(-34)`}>
          <rect width={s * 2} height={s * 2} fill="#f7f9ff" /><rect width={s * 2} height={s * 0.5} fill="#e0313f" /><rect y={s} width={s * 2} height={s * 0.5} fill="#2f7fe6" />
        </pattern>
        <linearGradient id={`${id}g`} x1="0" x2="1"><stop offset="0" stopColor="#04102a" stopOpacity=".62" /><stop offset=".28" stopColor="#fff" stopOpacity=".38" /><stop offset=".45" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#04102a" stopOpacity=".62" /></linearGradient>
        <linearGradient id={`${id}c`} x1="0" x2="1"><stop offset="0" stopColor="#6d80a8" /><stop offset=".3" stopColor="#fff" /><stop offset=".6" stopColor="#b5c4e2" /><stop offset="1" stopColor="#56688f" /></linearGradient>
      </defs>
      <rect x={x} y={y} width={w} height={h} fill={`url(#${id}s)`} /><rect x={x} y={y} width={w} height={h} fill={`url(#${id}g)`} />
      <rect x={x - w * 0.12} y={y - w * 0.2} width={w * 1.24} height={w * 0.34} rx={w * 0.1} fill={`url(#${id}c)`} />
      <rect x={x - w * 0.12} y={y + h - w * 0.14} width={w * 1.24} height={w * 0.34} rx={w * 0.1} fill={`url(#${id}c)`} />
    </g>
  )
}
export const Flame = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M0 0V-10" stroke="#5d7199" strokeWidth={4} strokeLinecap="round" />
    <path d="M0 -62C18 -42 22 -28 17 -17 12 -5 -12 -5 -17 -17 -22 -28 -13 -36 0 -62Z" fill="#f58a07" />
    <path d="M1 -46C12 -33 14 -24 10 -16 6 -9 -7 -9 -10 -16 -13 -24 -6 -30 1 -46Z" fill="#fbbf24" />
    <path d="M1 -30C6 -23 7 -18 5 -14 3 -11 -3 -11 -5 -14 -7 -18 -2 -22 1 -30Z" fill="#fff6d6" />
  </g>
)
