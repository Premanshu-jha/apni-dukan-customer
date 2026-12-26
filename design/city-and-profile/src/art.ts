/** Made-up pictures for the designs, drawn in code: no real salon, no real person. The app shows the owners' photos here. */
const uri = (s: string) => `data:image/svg+xml;utf8,${encodeURIComponent(s)}`
const W = 800, H = 560

export interface StoreArt { sign: string; wall: string; trim: string; glow?: string; sky?: [string, string]; signInk?: string }

const chair = (x: number, y: number, k: number, c: string, dark: string) => `<g transform="translate(${x} ${y}) scale(${k})">
  <ellipse cx="0" cy="112" rx="46" ry="8" fill="#000" opacity=".25"/><rect x="-5" y="66" width="10" height="42" fill="#c9ced8"/><ellipse cx="0" cy="108" rx="34" ry="7" fill="#dfe4ec"/>
  <rect x="-36" y="-34" width="72" height="84" rx="16" fill="${c}"/><rect x="-24" y="-60" width="48" height="26" rx="11" fill="${c}"/><rect x="-28" y="-26" width="56" height="60" rx="11" fill="#fff" opacity=".12"/>
  <rect x="-44" y="42" width="88" height="26" rx="12" fill="${dark}"/><rect x="-54" y="14" width="16" height="42" rx="8" fill="${dark}"/><rect x="38" y="14" width="16" height="42" rx="8" fill="${dark}"/></g>`
const plant = (x: number, y: number, k: number, pot = '#b3552e') => `<g transform="translate(${x} ${y}) scale(${k})"><g fill="#3f8f5b"><ellipse cx="0" cy="-48" rx="11" ry="42"/><ellipse cx="-20" cy="-36" rx="9" ry="36" transform="rotate(-30 -20 -36)"/><ellipse cx="20" cy="-36" rx="9" ry="36" transform="rotate(30 20 -36)"/></g><g fill="#2f7348"><ellipse cx="-32" cy="-20" rx="8" ry="28" transform="rotate(-56 -32 -20)"/><ellipse cx="32" cy="-20" rx="8" ry="28" transform="rotate(56 32 -20)"/></g><path d="M-24 -4h48l-7 42h-34z" fill="${pot}"/><rect x="-28" y="-10" width="56" height="11" rx="3" fill="${pot}"/></g>`

export function store({ sign, wall, trim, glow = '#ffd9a0', sky = ['#1b2c5c', '#e58a5a'], signInk = '#fff7e8' }: StoreArt): string {
  const size = Math.min(58, 760 / Math.max(8, sign.length))
  const leaves = Array.from({ length: 13 }, (_, i) => { const x = 558 + i * 12.4; const y = 246 + Math.sin((i / 12) * Math.PI) * 16; return `<path d="M${x} ${y}q-6 12 0 24q6-12 0-24" fill="${i % 3 ? '#3f8f5b' : '#f2a33a'}"/>` }).join('')
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><defs>
  <linearGradient id="s" x2="0" y2="1"><stop stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient>
  <linearGradient id="i" x2="0" y2="1"><stop stop-color="#fff1d6"/><stop offset="1" stop-color="${glow}"/></linearGradient>
  <linearGradient id="w" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".16"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></linearGradient>
  <radialGradient id="g"><stop stop-color="${glow}" stop-opacity=".75"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#s)"/><rect y="0" x="0" width="60" height="470" fill="#0d1836" opacity=".55"/><rect x="742" y="60" width="58" height="410" fill="#0d1836" opacity=".5"/>
  <rect x="44" y="38" width="712" height="436" fill="${wall}"/><rect x="44" y="38" width="712" height="436" fill="url(#w)"/>
  <rect x="44" y="28" width="712" height="16" fill="${trim}"/>
  <rect x="84" y="84" width="632" height="92" rx="10" fill="#141c33"/><rect x="84" y="84" width="632" height="92" rx="10" fill="none" stroke="${trim}" stroke-width="5"/>
  ${[170, 400, 630].map((x) => `<path d="M${x} 44v18" stroke="#222" stroke-width="4"/><path d="M${x - 16} 66q16-16 32 0z" fill="#222"/><ellipse cx="${x}" cy="124" rx="120" ry="60" fill="url(#g)" opacity=".35"/>`).join('')}
  <text x="400" y="${130 + size * 0.35}" font-family="Poppins, sans-serif" font-weight="700" font-size="${size}" fill="${signInk}" text-anchor="middle">${sign.replace('&', '&amp;')}</text>
  <rect x="84" y="206" width="430" height="238" fill="url(#i)"/><rect x="84" y="396" width="430" height="48" fill="#8a5a3c" opacity=".55"/>
  ${[160, 298, 436].map((x) => `<rect x="${x - 40}" y="232" width="80" height="104" rx="38" fill="#cfe3f5"/><rect x="${x - 40}" y="232" width="80" height="104" rx="38" fill="none" stroke="#fff" stroke-width="5"/><path d="M${x - 24} 320l40-72" stroke="#fff" stroke-width="8" opacity=".55"/>${chair(x, 372, 0.6, trim, '#2a2f45')}`).join('')}
  <rect x="84" y="206" width="430" height="238" fill="none" stroke="#1c2237" stroke-width="9"/><path d="M299 206v238" stroke="#1c2237" stroke-width="6"/><path d="M100 440l120-230h46l-120 230zM330 440l90-170h22l-90 170z" fill="#fff" opacity=".13"/>
  <rect x="548" y="206" width="168" height="264" fill="#1c2237"/><rect x="560" y="218" width="144" height="246" fill="url(#i)"/><path d="M632 218v246" stroke="#1c2237" stroke-width="6"/><rect x="616" y="330" width="7" height="46" rx="3" fill="#e9c98a"/><rect x="641" y="330" width="7" height="46" rx="3" fill="#e9c98a"/>
  ${leaves}
  <path d="M60 190h680l22 34H38z" fill="${trim}"/>${Array.from({ length: 16 }, (_, i) => `<path d="M${38 + i * 45.25} 224h45.25v8a22.6 16 0 0 1-45.25 0z" fill="${i % 2 ? '#fff4e2' : trim}"/>`).join('')}
  <rect y="470" width="${W}" height="90" fill="#4a4f63"/><rect y="470" width="${W}" height="12" fill="#8c91a5"/><ellipse cx="300" cy="500" rx="260" ry="26" fill="url(#g)" opacity=".7"/><ellipse cx="632" cy="500" rx="120" ry="22" fill="url(#g)" opacity=".8"/>
  ${plant(532, 446, 0.85)}${plant(738, 446, 0.85)}</svg>`)
}

export interface RoomArt { wall: string; floor: string; seat: string; glow?: string; round?: boolean }
export function room({ wall, floor, seat, glow = '#ffe3b0', round = false }: RoomArt): string {
  const at = [150, 400, 650]
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><defs><linearGradient id="w" x2="0" y2="1"><stop stop-color="#000" stop-opacity=".3"/><stop offset=".6" stop-color="#fff" stop-opacity=".08"/></linearGradient>
  <linearGradient id="f" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient><radialGradient id="g"><stop stop-color="${glow}" stop-opacity=".9"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>
  <linearGradient id="m" x2="1" y2="1"><stop stop-color="#dcebf7"/><stop offset="1" stop-color="#9fb8d2"/></linearGradient></defs>
  <rect width="${W}" height="${H}" fill="${wall}"/><rect width="${W}" height="400" fill="url(#w)"/><rect y="392" width="${W}" height="168" fill="${floor}"/><rect y="392" width="${W}" height="168" fill="url(#f)"/>
  <rect y="380" width="${W}" height="14" fill="#fff" opacity=".25"/>
  ${at.map((x) => `<ellipse cx="${x}" cy="196" rx="150" ry="150" fill="url(#g)" opacity=".75"/>${round ? `<circle cx="${x}" cy="196" r="88" fill="#fff6e3"/><circle cx="${x}" cy="196" r="79" fill="url(#m)"/>` : `<rect x="${x - 72}" y="92" width="144" height="216" rx="72" fill="#fff6e3"/><rect x="${x - 64}" y="100" width="128" height="200" rx="64" fill="url(#m)"/>`}<path d="M${x - 34} 258l66-118" stroke="#fff" stroke-width="13" opacity=".45" stroke-linecap="round"/>
   <rect x="${x - 94}" y="318" width="188" height="15" rx="4" fill="#6b4630"/><rect x="${x - 84}" y="333" width="168" height="36" rx="3" fill="#553624"/>
   <rect x="${x - 70}" y="288" width="12" height="30" rx="4" fill="${seat}"/><rect x="${x - 52}" y="296" width="10" height="22" rx="4" fill="#f2c879"/><rect x="${x + 50}" y="284" width="14" height="34" rx="5" fill="#e7edf5"/>
   <path d="M${x} 0v34" stroke="#1b1b1b" stroke-width="3"/><path d="M${x - 26} 58q26-46 52 0z" fill="#23283b"/><ellipse cx="${x}" cy="60" rx="17" ry="6" fill="#fff3d0"/>${chair(x, 402, 1.02, seat, '#2a2f45')}`).join('')}
  ${plant(28, 474, 1.35, '#e7e1d6')}${plant(774, 474, 1.35, '#e7e1d6')}</svg>`)
}

export type WorkKind = 'fade' | 'bob' | 'braid' | 'bun' | 'curls' | 'long' | 'mehendi' | 'nails'
export function work(kind: WorkKind, bg = '#6d4a5e'): string {
  const hair = '#22160f', shine = '#6b4327', skin = '#a96c47', cape = '#27365f'
  const back = (h: string, garment = cape) => `<path d="M60 600q10-150 150-176l40-14h100l40 14q140 26 150 176z" fill="${garment}"/><path d="M252 330h96v92q-48 40-96 0z" fill="${skin}"/><path d="M252 372q48 34 96 0v24q-48 34-96 0z" fill="#000" opacity=".14"/>${h}`
  const ears = `<ellipse cx="186" cy="262" rx="17" ry="28" fill="${skin}"/><ellipse cx="414" cy="262" rx="17" ry="28" fill="${skin}"/>`
  const strands = (x0: number, x1: number, y0: number, y1: number, n: number) => Array.from({ length: n }, (_, i) => { const x = x0 + ((x1 - x0) * i) / (n - 1); const m = 300 + (x - 300) * 0.55; return `<path d="M${m} ${y0}Q${x} ${(y0 + y1) / 2} ${x} ${y1}" stroke="${shine}" stroke-width="4" fill="none" opacity="${i % 2 ? 0.55 : 0.3}"/>` }).join('')
  const flower = (x: number, y: number, r = 13) => `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="${-r * 0.8}" rx="${r * 0.55}" ry="${r * 0.8}" fill="#fffdf6" transform="rotate(${a})"/>`).join('')}<circle r="${r * 0.35}" fill="#f4c04d"/></g>`
  const hand = `<g fill="${skin}"><rect x="214" y="136" width="44" height="260" rx="22" transform="rotate(-5 236 390)"/><rect x="266" y="100" width="46" height="290" rx="23"/><rect x="320" y="128" width="44" height="264" rx="22" transform="rotate(5 342 390)"/><rect x="372" y="196" width="38" height="210" rx="19" transform="rotate(13 390 400)"/><rect x="164" y="300" width="42" height="180" rx="21" transform="rotate(-38 190 470)"/><path d="M212 350h186q14 90-22 160q-10 40-8 90h-132q2-60-8-90q-34-70-16-160z"/></g>`
  const body: Record<WorkKind, string> = {
    fade: back(`${ears}<path d="M190 268q-14-170 110-176q124 6 110 176q-8 60-34 84q-76 34-152 0q-26-24-34-84z" fill="${skin}"/><path d="M190 268q-14-170 110-176q124 6 110 176q-4 34-14 54h-192q-10-20-14-54z" fill="${hair}" opacity=".5"/><path d="M186 226q-6-134 114-140q120 6 114 140q-14 34-24 34h-180q-10 0-24-34z" fill="${hair}"/><path d="M214 334q86 34 172 0" stroke="${hair}" stroke-width="5" opacity=".45" fill="none"/>${strands(206, 394, 96, 244, 11)}`),
    bob: back(`<path d="M150 392q-26-60-14-160q14-146 164-150q150 4 164 150q12 100-14 160q-150 44-300 0z" fill="${hair}"/>${strands(158, 442, 90, 396, 15)}<path d="M150 392q150 44 300 0" stroke="#000" opacity=".4" stroke-width="6" fill="none"/>`, '#e9e2d8'),
    long: back(`<path d="M146 548q-30-160-14-306q20-156 168-160q148 4 168 160q16 146-14 306q-40 22-76 4q-40 24-78 4q-40 20-78-4q-40 18-76-4z" fill="#3a2216"/>${strands(154, 446, 90, 548, 17)}<path d="M150 420q60 60 150 20t150 20v90q-40 20-76 2q-40 24-78 4q-40 20-78-4q-40 18-72-4z" fill="#b5702f" opacity=".45"/>`, '#2f6f6a'),
    curls: back(`${Array.from({ length: 46 }, (_, i) => { const a = i * 2.4, r = 20 + i * 3.1; return `<circle cx="${300 + Math.cos(a) * r * 1.02}" cy="${262 + Math.sin(a) * r * 1.12}" r="38" fill="${i % 3 ? hair : '#38241a'}"/>` }).join('')}${Array.from({ length: 34 }, (_, i) => { const a = i * 2.4, r = 24 + i * 3.7; return `<path d="M${300 + Math.cos(a) * r - 16} ${262 + Math.sin(a) * r * 1.1}q16-26 32 0" stroke="${shine}" stroke-width="5" fill="none" opacity=".6"/>` }).join('')}`, '#c5563f'),
    braid: back(`${ears}<path d="M184 270q-10-182 116-186q126 4 116 186q-30 80-116 84q-86-4-116-84z" fill="${hair}"/>${strands(196, 404, 92, 330, 13)}${[0, 1, 2, 3, 4].map((i) => `<path d="M300 ${330 + i * 48}q-52 2-44 46q34 18 60-10zM300 ${330 + i * 48}q52 2 44 46q-34 18-60-10z" fill="${i % 2 ? '#2f1d13' : hair}" stroke="${shine}" stroke-width="3"/>`).join('')}${[0, 1, 2, 3, 4, 5].map((i) => flower(262 + i * 15.5, 336 + Math.sin((i / 5) * 3.14) * 14)).join('')}`, '#a3273f'),
    bun: back(`${ears}<path d="M184 274q-10-186 116-190q126 4 116 190q-30 76-116 80q-86-4-116-80z" fill="${hair}"/>${strands(196, 404, 92, 330, 13)}<circle cx="300" cy="262" r="84" fill="${hair}"/><path d="M236 262a64 64 0 0 1 128 0a48 48 0 0 1-96 0a32 32 0 0 1 60 0" stroke="${shine}" stroke-width="9" fill="none" opacity=".7"/>${Array.from({ length: 15 }, (_, i) => { const a = Math.PI * (0.04 + (i / 14) * 0.92); return flower(300 + Math.cos(a) * 92, 264 + Math.sin(a) * 92, 16) }).join('')}`, '#b8862d'),
    mehendi: `${hand}<g fill="none" stroke="#5a2410" stroke-width="6" stroke-linecap="round"><circle cx="304" cy="430" r="40"/><circle cx="304" cy="430" r="24"/><circle cx="304" cy="430" r="7" fill="#5a2410"/>${Array.from({ length: 12 }, (_, i) => `<path d="M304 384q-9-14 0-24q9 10 0 24" transform="rotate(${i * 30} 304 430)"/>`).join('')}<path d="M226 190l6 60M289 160v70M352 184l-6 60M214 172h18M280 142h18M346 164h18M240 540q64 30 126 0M240 562q64 30 126 0"/></g>`,
    nails: `${hand}<g fill="#d8345f"><rect x="215" y="142" width="26" height="40" rx="13" transform="rotate(-5 236 390)"/><rect x="276" y="106" width="26" height="40" rx="13"/><rect x="331" y="134" width="24" height="40" rx="12" transform="rotate(5 342 390)"/><rect x="380" y="202" width="22" height="34" rx="11" transform="rotate(13 390 400)"/><rect x="173" y="306" width="24" height="36" rx="12" transform="rotate(-38 190 470)"/></g>`,
  }
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><defs><radialGradient id="b" cx=".7" cy=".2" r="1"><stop stop-color="#ffe6c4" stop-opacity=".75"/><stop offset=".6" stop-color="${bg}" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient></defs><rect width="600" height="600" fill="${bg}"/><rect width="600" height="600" fill="url(#b)"/><circle cx="96" cy="130" r="42" fill="#fff" opacity=".12"/><circle cx="520" cy="92" r="60" fill="#fff" opacity=".15"/><circle cx="548" cy="300" r="26" fill="#fff" opacity=".12"/>${body[kind]}</svg>`)
}

export interface FaceArt { woman?: boolean; skin?: string; hair?: string; top?: string; bg?: string; beard?: boolean; style?: 'short' | 'side' | 'bun' | 'long' | 'curl'; bindi?: boolean }
export function face({ woman, skin = '#b97a50', hair = '#1f1510', top = '#2f6f6a', bg = '#e9c9a0', beard, style = 'short', bindi }: FaceArt): string {
  const behind = style === 'long' ? `<path d="M110 420q-30-120-10-230q20-110 100-112q80 2 100 112q20 110-10 230z" fill="${hair}"/>` : style === 'bun' ? `<circle cx="200" cy="74" r="42" fill="${hair}"/><path d="M104 200q0-116 96-118q96 2 96 118v40h-192z" fill="${hair}"/>` : style === 'curl' ? [[118, 150], [130, 110], [165, 84], [205, 76], [245, 88], [276, 118], [286, 158], [112, 190], [290, 196]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="36" fill="${hair}"/>`).join('') : ''
  const front = style === 'short' ? `<path d="M118 186q-10-100 82-106q94 6 82 106q-10-14-14-44q-70 6-104-20q-26 18-32 34q-8 12-14 30z" fill="${hair}"/>` : style === 'side' ? `<path d="M116 190q-16-92 60-112q30-14 70 4q50 22 38 108q-10-14-14-40q-60 6-96-34q-30 24-42 40q-10 14-16 34z" fill="${hair}"/>` : style === 'curl' ? `<path d="M128 160q30-46 72-40q44-6 72 40q-10-60-72-62q-62 2-72 62z" fill="${hair}"/>` : `<path d="M120 200q-6-104 80-112q86 8 80 112q-8-60-80-90q-72 30-80 90z" fill="${hair}"/><path d="M200 88v26" stroke="#5a3a28" stroke-width="3"/>`
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><defs><linearGradient id="b" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#000" stop-opacity=".14"/></linearGradient></defs><rect width="400" height="400" fill="${bg}"/><rect width="400" height="400" fill="url(#b)"/>${behind}
  <path d="M52 400q6-92 100-108h96q94 16 100 108z" fill="${top}"/>${woman ? `<path d="M120 296q80 70 160 0l24 14q-104 96-206 2z" fill="#fff" opacity=".22"/>` : `<path d="M160 292l40 46l40-46l22 8l-36 58l-26-20l-26 20l-36-58z" fill="#fff" opacity=".3"/>`}
  <path d="M166 250h68v46q-34 36-68 0z" fill="${skin}"/><path d="M166 268q34 26 68 0v14q-34 26-68 0z" fill="#000" opacity=".14"/>
  <ellipse cx="118" cy="198" rx="13" ry="21" fill="${skin}"/><ellipse cx="282" cy="198" rx="13" ry="21" fill="${skin}"/><path d="M120 176q0-80 80-82q80 2 80 82q0 62-34 88q-22 18-46 18t-46-18q-34-26-34-88z" fill="${skin}"/>
  ${beard ? `<path d="M121 200q4 62 36 78q20 16 43 16t43-16q32-16 36-78q-10 26-26 30q-24-16-53-14q-29-2-53 14q-16-4-26-30z" fill="${hair}"/>` : ''}
  <path d="M150 170q14-10 28 0M222 170q14-10 28 0" stroke="${hair}" stroke-width="6" fill="none" stroke-linecap="round"/><ellipse cx="165" cy="192" rx="7" ry="8" fill="#1d1310"/><ellipse cx="235" cy="192" rx="7" ry="8" fill="#1d1310"/>
  <path d="M200 196q-8 24 2 28" stroke="#000" opacity=".22" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M178 243q22 20 44 0q-22 6-44 0z" fill="${woman ? '#a8323f' : '#fff'}" stroke="${woman ? '#a8323f' : '#6d3a28'}" stroke-width="4" stroke-linejoin="round"/>
  ${front}${bindi ? '<circle cx="200" cy="158" r="5.500" fill="#b3203a"/>' : ''}${woman ? '<circle cx="117" cy="224" r="6" fill="#f4c04d"/><circle cx="283" cy="224" r="6" fill="#f4c04d"/>' : ''}</svg>`)
}
