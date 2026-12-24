/*
 * Salon cards: the ready-made cards both apps draw the same way. These files are the same, byte for byte, in the
 * partner and customer apps (copies.test.ts keeps them so). The drawing and the letters are a separate download:
 * import `SalonCard` and `cardPicture` with a lazy import, so they load only when a card is shown.
 */
export { BIRTHDAY, cardKindFor, defaultLine, designName, DESIGNS, lineText, linesFor, WITH_PHOTO } from './rules'
export { DESIGN, LINE_IDS } from './types'
export type { CardPrice } from './types'
export { salonCardWords } from './newPeople'
export type { CardInput, CardLang, CardSalonKind, DesignName, DrawnName, LineId, Occasion } from './types'
