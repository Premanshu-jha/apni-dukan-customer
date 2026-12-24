/*
 * The cards' own letters, all free (SIL Open Font License, fonts/LICENSE.txt), shipped with the app: downloaded only
 * when a card is drawn, and only the ones its words need. Devanagari, Tamil and Kannada use the phone's letters.
 */
import anton from './fonts/anton-latin-400-normal.woff2?url'
import serif from './fonts/dm-serif-display-latin-400-normal.woff2?url'
import playfairItalic from './fonts/playfair-display-latin-500-italic.woff2?url'
import playfair from './fonts/playfair-display-latin-500-normal.woff2?url'
import ramabhadra from './fonts/ramabhadra-telugu-400-normal.woff?url'
import ramaraja from './fonts/ramaraja-telugu-400-normal.woff?url'
import suranna from './fonts/suranna-telugu-400-normal.woff?url'
import { fontCss, fontFor, scriptOf, type TextBox } from './layout'

const TELUGU = 'U+0964-0965, U+0C00-0C7F, U+200C-200D, U+25CC'
/* One weight each: asked for bolder, the phone uses the same letters (no made-up bold) */
const FILES: [family: string, url: string, descriptors: FontFaceDescriptors][] = [
  ['CardStrong', anton, { weight: '100 900' }],
  ['CardSoft', serif, { weight: '100 900' }],
  ['CardFine', playfair, { weight: '100 900' }],
  ['CardFine', playfairItalic, { weight: '100 900', style: 'italic' }],
  ['CardStrongTe', ramabhadra, { weight: '100 900', unicodeRange: TELUGU }],
  ['CardSoftTe', ramaraja, { weight: '100 900', unicodeRange: TELUGU }],
  ['CardFineTe', suranna, { weight: '100 900', unicodeRange: TELUGU }],
]

let declared = false
function declare() {
  if (declared || typeof FontFace === 'undefined' || !document.fonts) return
  declared = true
  for (const [family, url, descriptors] of FILES) document.fonts.add(new FontFace(family, `url(${url})`, descriptors))
}

/** True when this phone's browser can say when letters are ready. */
export const canLoadFonts = () => typeof document !== 'undefined' && typeof FontFace !== 'undefined' && Boolean(document.fonts)

/**
 * Loads the letters these words need. Never fails: a letter file that can't be read leaves the phone's own letters,
 * and the words are sized for whatever is there.
 */
export async function loadCardFonts(boxes: readonly TextBox[]): Promise<void> {
  if (!canLoadFonts()) return
  declare()
  const wanted = new Map<string, string>()
  for (const box of boxes) {
    const font = fontCss(fontFor(box, scriptOf(box.text), 40))
    wanted.set(font, (wanted.get(font) ?? '') + (box.caps ? box.text.toUpperCase() : box.text))
  }
  await Promise.all([...wanted].map(([font, text]) => document.fonts.load(font, text).catch(() => [])))
}
