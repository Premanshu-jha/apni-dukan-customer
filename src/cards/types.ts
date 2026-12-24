/*
 * What a ready-made salon card is. The server keeps only the design's number, the words (a ready line's code, or the
 * owner's own words), a photo, a link and the "made with AI" tick; the salon's name, area and service names are read
 * from the salon. Each app draws the card from that, in the reader's own language.
 */

export type CardLang = 'en' | 'hi' | 'te' | 'mr' | 'ta' | 'kn'

/**
 * The designs, by the number the server keeps. A number is never given to another drawing. 0 is the owner's own
 * picture. 20 and 21 are the ads to new people nearby (newPeople.tsx); 22 and up are kept for later designs.
 */
export const DESIGN = {
  own: 0,
  poster: 1,
  chair: 2,
  arch: 3,
  quiet: 4,
  mirror: 5,
  marigold: 6,
  vanity: 7,
  poles: 8,
  gold: 9,
  salon: 20,
  prices: 21,
} as const
export type DesignName = keyof typeof DESIGN
export type DrawnName = Exclude<DesignName, 'own'>

/** A ready line's code, as the server keeps it. */
export const LINE_IDS = ['CHAIR', 'SOON', 'FRESH', 'SERVICES', 'APPOINT', 'BRIDAL', 'RELAX', 'WARM', 'YEAR', 'NEW_HERE', 'BOOK_FIRST'] as const
export type LineId = (typeof LINE_IDS)[number]

export type Occasion = 'visit' | 'birthday' | 'new'

/** One service on the "Our prices" card, ready to write: the price already in the reader's words ("from ₹800"). */
export interface CardPrice {
  name: string
  price: string
  /** A "from" price, which needs a wider place */
  from: boolean
  icon: string
}

/** The kind of salon, as far as cards care. */
export type CardSalonKind = 'men' | 'parlour' | 'premium' | 'unisex' | 'spa'

export interface CardInput {
  /** The design's number (DESIGN). A number this app doesn't know yet draws the mirror card. */
  design: number
  /** The reader's language: the ready words and "Happy birthday" come in it. */
  lang: CardLang
  salon: string
  area: string
  /** A ready line. Ignored when `text` is given. */
  line?: LineId | null
  /** The owner's own words, shown as typed. */
  text?: string | null
  /** The photo: an address or the file itself. None (or one that can't be shown) gives the drawn card. */
  photo?: string | Blob | null
  /** For the SERVICES line: the salon's top services, in the owner's order, already in the reader's language. */
  services?: readonly string[]
  /** The owner ticked "made with AI": the band goes under the picture. */
  ai?: boolean
  /** Only the owner's own picture (design 0) needs this, for the card drawn when the picture can't be shown. */
  occasion?: Occasion
  /** Designs 20 and 21 are drawn in the look of the salon's kind */
  salonKind?: CardSalonKind
  /** Design 21: one to three services at their usual prices */
  prices?: readonly CardPrice[]
  /** A line under the picture file only ("Prices on ..."), never on the screen */
  note?: string
}
