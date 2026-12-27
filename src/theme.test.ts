/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs'

// Read from disk: Vitest hands CSS imports (even ?raw) to tests as empty strings.
const css = readFileSync(`${process.cwd()}/src/index.css`, 'utf8')
const offline = readFileSync(`${process.cwd()}/public/offline.css`, 'utf8')

/** The theme's colours (src/index.css) must keep text and buttons readable: WCAG AA, 4.5:1 for text, 3:1 for borders. */
const vars = Object.fromEntries([...css.matchAll(/--color-([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]))

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** `fg` at `alpha` over `bg`, as Tailwind's `bg-brand/15` paints it. */
function tint(fg: string, bg: string, alpha: number) {
  const ch = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16)
  return `#${[1, 3, 5].map((i) => Math.round(ch(fg, i) * alpha + ch(bg, i) * (1 - alpha)).toString(16).padStart(2, '0')).join('')}`
}

const SURFACES = ['bg', 'surface', 'raised'] as const

test('the theme defines every role colour', () => {
  for (const name of ['bg', 'surface', 'raised', 'line', 'edge', 'ink', 'muted', 'brand', 'brand-ink', 'brand-deep', 'brand-deep-ink', 'action', 'action-ink', 'action-deep', 'link', 'accent', 'good', 'warn', 'bad', 'scrim'])
    expect(vars[name], name).toMatch(/^#[0-9a-f]{6}$/i)
})

test.each(['ink', 'muted', 'link', 'accent', 'good', 'warn', 'bad'])('%s text is AA (4.5:1) on every surface and on its own 15% pill', (text) => {
  for (const s of SURFACES) {
    expect(contrast(vars[text], vars[s]), `${text} on ${s}`).toBeGreaterThanOrEqual(4.5)
    // The link's pill is tinted from brand; the light orange's (offers) is no tint at all, the card with a ring
    const pill = text === 'accent' ? vars[s] : tint(text === 'link' ? vars.brand : vars[text], vars[s], 0.15)
    expect(contrast(vars[text], pill), `${text} on its pill over ${s}`).toBeGreaterThanOrEqual(4.5)
  }
})

test('buttons: the main button (navy on orange) is AA, pressed too; selected chips (navy on blue) are AA; the brand blue (focus ring, borders) shows 3:1 on every surface', () => {
  expect(contrast(vars['action-ink'], vars.action)).toBeGreaterThanOrEqual(4.5)
  expect(contrast(vars['action-ink'], vars['action-deep'])).toBeGreaterThanOrEqual(4.5)
  expect(contrast(vars['brand-ink'], vars.brand)).toBeGreaterThanOrEqual(4.5)
  for (const s of SURFACES) expect(contrast(vars.brand, vars[s]), `brand on ${s}`).toBeGreaterThanOrEqual(3)
})

test('input borders (edge) show 3:1 on every surface, and a switch knob 3:1 on its track (ink off, brand-ink on)', () => {
  for (const s of SURFACES) expect(contrast(vars.edge, vars[s]), `edge on ${s}`).toBeGreaterThanOrEqual(3)
  expect(contrast(vars.ink, vars.line)).toBeGreaterThanOrEqual(3)
  expect(contrast(vars['brand-ink'], vars.brand)).toBeGreaterThanOrEqual(3)
})

test('placeholders (muted at 75%) are AA on an input (surface), and the empty rating stars (text-edge) 3:1 on every surface', () => {
  expect(contrast(tint(vars.muted, vars.surface, 0.75), vars.surface)).toBeGreaterThanOrEqual(4.5)
  for (const s of SURFACES) expect(contrast(vars.edge, vars[s]), `edge on ${s}`).toBeGreaterThanOrEqual(3)
})

test('placeholders are never faded below 75% of the muted colour (muted/60 was 3.6:1), and empty stars never use line (1.6:1)', () => {
  const offenders: string[] = []
  for (const file of readdirSync(`${process.cwd()}/src`, { recursive: true, encoding: 'utf8' }))
    if (/\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file)) {
      const source = readFileSync(`${process.cwd()}/src/${file}`, 'utf8')
      const faded = [...source.matchAll(/placeholder:text-muted\/(\d+)/g)].some((m) => Number(m[1]) < 75)
      if (faded || /'text-line'/.test(source)) offenders.push(file)
    }
  expect(offenders).toEqual([])
})

test('a switch that is off shows its track: the edge border is 3:1 on a surface, its knob on the track too', () => {
  expect(contrast(vars.edge, vars.surface)).toBeGreaterThanOrEqual(3)
  expect(contrast(vars.ink, vars.raised)).toBeGreaterThanOrEqual(3)
})

test('a selected chip (deep blue) has white text at AA; navy is never put on it', () => {
  expect(contrast(vars['brand-deep-ink'], vars['brand-deep'])).toBeGreaterThanOrEqual(4.5)
  // Why it is white: navy on the deep blue would be under AA
  expect(contrast(vars['brand-ink'], vars['brand-deep'])).toBeLessThan(4.5)
})

test('the deep blue only fills a selected item: never text, an icon, a line or a bar, and always with white text and a brand edge', () => {
  const offenders: string[] = []
  // The band in place of a missing photo starts from it, as the booking's ticket does: large, with ink on it
  expect(contrast(vars.ink, vars['brand-deep'])).toBeGreaterThanOrEqual(4.5)
  for (const file of readdirSync(`${process.cwd()}/src`, { recursive: true, encoding: 'utf8' }))
    if (/\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file) && file !== 'components/look.tsx') {
      const source = readFileSync(`${process.cwd()}/src/${file}`, 'utf8')
      if (/\b(text|border|fill|stroke|ring|from|to|divide|outline)-brand-deep\b(?!-ink)/.test(source)) offenders.push(`${file}: deep blue not as a fill`)
      for (const m of source.matchAll(/'[^']*\bbg-brand-deep\b[^']*'/g))
        if (!/\btext-brand-deep-ink\b/.test(m[0]) || !/\bborder-brand\b/.test(m[0])) offenders.push(`${file}: ${m[0]}`)
    }
  expect(offenders).toEqual([])
})

test('light orange (accent) highlights: the unread badge (navy on it) is AA; an offer pill\'s ring (accent/55) and an offer or unread card\'s strip (solid accent) show 3:1 on the card', () => {
  expect(contrast(vars.bg, vars.accent)).toBeGreaterThanOrEqual(4.5)
  for (const under of SURFACES) {
    expect(contrast(tint(vars.accent, vars[under], 0.55), vars[under]), `ring on ${under}`).toBeGreaterThanOrEqual(3)
    expect(contrast(vars.accent, vars[under]), `strip on ${under}`).toBeGreaterThanOrEqual(3)
  }
})

test('two oranges that look different, as the two blues do: the light orange (accent) is clearly lighter than the main button (action), and pressed (action-deep) darker', () => {
  // accent #ffbe7b vs action #f58a07 is 1.51:1; the old #ff9a1a was 1.16:1 and looked the same
  expect(contrast(vars.accent, vars.action)).toBeGreaterThanOrEqual(1.4)
  expect(luminance(vars['action-deep'])).toBeLessThan(luminance(vars.action))
})

/** Every class string in the app's own source (tests left out), with the file it is in. */
function classStrings() {
  const out: { file: string; cls: string }[] = []
  for (const file of readdirSync(`${process.cwd()}/src`, { recursive: true, encoding: 'utf8' }))
    if (/\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file)) {
      const source = readFileSync(`${process.cwd()}/src/${file}`, 'utf8')
      for (const m of source.matchAll(/(['"`])((?:(?!\1)[^\n])*(?:\b(?:accent|action)\b|--color-(?:accent|action))(?:(?!\1)[^\n])*)\1/g)) out.push({ file, cls: m[2] })
    }
  return out
}

/** The orange token in any Tailwind form: bg-accent, bg-(--color-accent), bg-[var(--color-accent)], and action/action-deep. */
const ORANGE = String.raw`(?:accent|action(?:-deep)?|\(--color-(?:accent|action)[\w-]*\)|\[var\(--color-(?:accent|action)[\w-]*\)\])`

test('no raw orange hex in a utility (bg-[#ffbe7b], bg-[#ffbe7b80], text-[#f58a07], border-[#e36a00]…): the tokens only, so the rules here cannot be bypassed', () => {
  const offenders: string[] = []
  const raw = /\b[a-z][\w-]*-\[(?:[^\]]*?)#(ffbe7b|f58a07|e36a00|ff9a1a)(?:[0-9a-f]{2})?\b[^\]]*\]/i
  for (const file of readdirSync(`${process.cwd()}/src`, { recursive: true, encoding: 'utf8' }))
    if (/\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file)) {
      const source = readFileSync(`${process.cwd()}/src/${file}`, 'utf8')
      for (const m of source.matchAll(new RegExp(raw.source, 'gi'))) offenders.push(`${file}: ${m[0]}`)
    }
  expect(offenders).toEqual([])
})

test('no orange in an inline style={{…}} (a hex, with or without alpha, or its rgb()/rgba()): the tokens only, so the rules here cannot be bypassed', () => {
  const offenders: string[] = []
  const orange = /#(ffbe7b|f58a07|e36a00|ff9a1a)(?:[0-9a-f]{2})?\b|rgba?\(\s*(255[\s,]+190[\s,]+123|245[\s,]+138[\s,]+7|227[\s,]+106[\s,]+0|255[\s,]+154[\s,]+26)\b/i
  for (const file of readdirSync(`${process.cwd()}/src`, { recursive: true, encoding: 'utf8' }))
    if (/\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file)) {
      const source = readFileSync(`${process.cwd()}/src/${file}`, 'utf8')
      for (const m of source.matchAll(/style=\{\{[\s\S]*?\}\}/g)) if (orange.test(m[0])) offenders.push(`${file}: ${m[0].replace(/\s+/g, ' ').slice(0, 80)}`)
    }
  expect(offenders).toEqual([])
})

test('no orange alpha tints on navy (they mix to a muddy grey): no orange at an opacity in any utility, and none mixed in the CSS', () => {
  const tinted = new RegExp(String.raw`\b(bg|from|via|to|shadow|fill|stroke|text|decoration|outline|caret)-${ORANGE}\/(\d+|\[)`)
  const offenders = classStrings().filter(({ cls }) => tinted.test(cls)).map(({ file, cls }) => `${file}: ${cls}`)
  // The style sheets: no color-mix() or rgba() of an orange
  for (const file of readdirSync(`${process.cwd()}/src`, { recursive: true, encoding: 'utf8' }))
    if (/\.css$/.test(file)) {
      const source = readFileSync(`${process.cwd()}/src/${file}`, 'utf8')
      if (/color-mix\([^)]*var\(--color-(accent|action)|rgba?\(\s*(255[\s,]+190[\s,]+123|245[\s,]+138[\s,]+7|227[\s,]+106[\s,]+0)\s*[,/]/i.test(source)) offenders.push(file)
    }
  expect(offenders).toEqual([])
})

/** Drawn guides: pictures, never tapped (see design-spec "Where each orange goes"). */
const ILLUSTRATIONS = ['features/kirana/Guides.tsx']

test('where each orange goes: action fills only a main button (navy text, pressed action-deep), never text, a line, an icon or decoration', () => {
  const offenders = classStrings().filter(({ file, cls }) => {
    // Exception: drawn guides (illustrations, never interactive) may use the main orange as a drawing colour
    if (ILLUSTRATIONS.includes(file) && /^fill-action$/.test(cls.trim())) return false
    if (/\b(text|border|ring|outline|fill|stroke|decoration|divide|from|via|to|shadow|caret)-action(-deep)?\b(?!-ink)/.test(cls)) return true
    if (/(^|\s)bg-action-deep\b/.test(cls)) return true   // only as active:bg-action-deep (pressed)
    return /(^|\s)bg-action\b(?!-)/.test(cls) && !/\btext-action-ink\b/.test(cls)
  })
  expect(offenders).toEqual([])
})

test('where each orange goes: the light orange is never a button or a large fill (only an unread dot or a badge of 18 px or less), never behind white or light text, and never decoration', () => {
  const offenders = classStrings().filter(({ cls }) => {
    if (/\b(fill|stroke|from|via|to|shadow|decoration)-accent\b/.test(cls)) return true
    if (/(^|[\s:])bg-accent\b(?!\/)/.test(cls)) {
      // Never behind white or light text: any text on it is navy (text-bg, text-brand-ink or text-action-ink)
      if (/\btext-(white|ink|muted|link|good|warn|bad|brand-deep-ink|brand|accent|action|\[#)/.test(cls.replace(/\btext-(brand|action)-ink\b/g, ''))) return true
      return !(/\brounded-full\b/.test(cls) && /\bh-(2|2\.5|3|\[1[0-8]px\])(\s|$)/.test(cls))
    }
    return false
  })
  expect(offenders).toEqual([])
})


test('brand blue is never used as text (it is under 4.5:1 on the navy surfaces; text uses link)', () => {
  const offenders: string[] = []
  for (const file of readdirSync(`${process.cwd()}/src`, { recursive: true, encoding: 'utf8' }))
    if (/\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file)) {
      const source = readFileSync(`${process.cwd()}/src/${file}`, 'utf8')
      if (/\btext-brand(?![-\w])/.test(source)) offenders.push(file)
    }
  expect(offenders).toEqual([])
})

test('a danger button (bad on bad/15, bad/20 on hover) is AA on the page and on a surface', () => {
  for (const under of ['bg', 'surface'] as const)
    for (const alpha of [0.15, 0.2]) expect(contrast(vars.bad, tint(vars.bad, vars[under], alpha)), `bad on bad/${alpha * 100} over ${under}`).toBeGreaterThanOrEqual(4.5)
})

test('a tick box: its empty edge shows 3:1 on a row and on its own navy, the navy tick 3:1 on the brand blue, and forced colours keep the phone\'s own', () => {
  for (const under of ['bg', 'surface'] as const) expect(contrast(vars.muted, vars[under])).toBeGreaterThanOrEqual(3)
  expect(contrast(vars['brand-ink'], vars.brand)).toBeGreaterThanOrEqual(3)
  expect(css).toMatch(/@media \(forced-colors: active\) \{\s*\.tick \{\s*appearance: auto/)
})

test('every tick box has the one look (.tick), never the phone\'s own coloured one', () => {
  const others: string[] = []
  for (const file of readdirSync(`${process.cwd()}/src`, { recursive: true, encoding: 'utf8' }))
    if (/\.tsx$/.test(file) && !/\.test\.tsx$/.test(file)) {
      const source = readFileSync(`${process.cwd()}/src/${file}`, 'utf8')
      for (const m of source.matchAll(/<input\b[\s\S]*?\/>/g)) if (/type="checkbox"/.test(m[0]) && !/className="tick"/.test(m[0])) others.push(file)
      if (/\baccent-(brand|\[)/.test(source)) others.push(`${file}: accent-`)
    }
  expect(others).toEqual([])
})

test("a service's picture (navy on cream) is AA, also quiet (muted on raised); the cream is used only by components/ServiceRow", () => {
  expect(contrast(vars['service-ink'], vars.service)).toBeGreaterThanOrEqual(4.5)
  expect(contrast(vars.muted, vars.raised)).toBeGreaterThanOrEqual(4.5)
  // Names, minutes and an offer's price on a picked row (brand/20 over the page), and a row that is off (muted on the page)
  const picked = tint(vars.brand, vars.bg, 0.2)
  expect(contrast(vars.brand, picked)).toBeGreaterThanOrEqual(3)
  expect(contrast(vars.muted, vars.bg)).toBeGreaterThanOrEqual(4.5)
  for (const c of ['ink', 'muted', 'accent']) expect(contrast(vars[c], picked), c).toBeGreaterThanOrEqual(4.5)
  const users: string[] = []
  for (const file of readdirSync(`${process.cwd()}/src`, { recursive: true, encoding: 'utf8' }))
    if (/\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file)) {
      const source = readFileSync(`${process.cwd()}/src/${file}`, 'utf8')
      if (/\b(bg|text|border|ring|fill|stroke)-service(-ink)?['"` ]|-\[#ffe2c2/i.test(source)) users.push(file)
    }
  expect(users).toEqual(['components/ServiceRow.tsx'])
})

test('banners with navy text on a status colour are AA', () => {
  for (const c of ['good', 'warn', 'bad']) expect(contrast(vars.bg, vars[c]), c).toBeGreaterThanOrEqual(4.5)
})

test('the offline page uses the same colours', () => {
  for (const name of ['bg', 'ink', 'muted', 'action', 'action-ink']) expect(offline.toLowerCase()).toContain(vars[name].toLowerCase())
})

test('a disabled button (60% opacity, grey) keeps its label at 3:1 or more on every surface', () => {
  for (const s of SURFACES) {
    // The main button off: muted on raised; a secondary off: ink on raised; both at 60% over the surface
    for (const text of ['muted', 'ink'] as const) {
      const label = tint(vars[text], vars[s], 0.6)
      const fill = tint(vars.raised, vars[s], 0.6)
      expect(contrast(label, fill), `${text} on a disabled button over ${s}`).toBeGreaterThanOrEqual(3)
    }
  }
})
