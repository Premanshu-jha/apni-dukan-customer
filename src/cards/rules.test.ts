import { cardKindFor, cardLine, defaultLine, DESIGNS, drawnDesign, lineText, linesFor, WITH_PHOTO } from './rules'
import { DESIGN, LINE_IDS, type CardInput, type CardSalonKind } from './types'
import { CARD_WORDS } from './words'

const KINDS: CardSalonKind[] = ['men', 'parlour', 'premium', 'unisex', 'spa']

describe('which card fits which salon', () => {
  it('reads the kind from the salon category and level', () => {
    expect(cardKindFor('MENS_SALON')).toBe('men')
    expect(cardKindFor('BEAUTY_PARLOUR', 'NEIGHBOURHOOD')).toBe('parlour')
    expect(cardKindFor('BEAUTY_PARLOUR', 'PREMIUM')).toBe('premium')
    expect(cardKindFor('MENS_SALON', 'BIG_BRAND')).toBe('premium')
    expect(cardKindFor('SPA_WELLNESS', 'PREMIUM')).toBe('spa')
    expect(cardKindFor('UNISEX_SALON')).toBe('unisex')
    expect(cardKindFor('OTHER')).toBe('unisex')
    expect(cardKindFor(null)).toBe('unisex')
  })

  it('starts each kind with its own first cards', () => {
    expect(KINDS.map((k) => [DESIGNS[k].visit[0], DESIGNS[k].birthday[0]])).toEqual([
      ['poster', 'poles'],
      ['arch', 'vanity'],
      ['quiet', 'gold'],
      ['quiet', 'marigold'],
      ['quiet', 'gold'],
    ])
  })

  it('never gives a spa the chair, the barber pole or "Your chair is waiting"', () => {
    expect([...DESIGNS.spa.visit, ...DESIGNS.spa.birthday].filter((d) => d === 'chair' || d === 'poster' || d === 'poles')).toEqual([])
    expect(linesFor('spa', 'visit')).not.toContain('CHAIR')
    for (const d of DESIGNS.spa.visit) expect(defaultLine(d, 'spa')).not.toBe('CHAIR')
  })

  it('offers the services line with two or more services, and the bridal line only to a salon that does bridal', () => {
    expect(linesFor('parlour', 'visit', { services: 3, bridal: true })).toEqual(['SERVICES', 'FRESH', 'APPOINT', 'BRIDAL'])
    expect(linesFor('parlour', 'visit', { services: 1 })).toEqual(['FRESH', 'APPOINT'])
    expect(defaultLine('arch', 'parlour', { services: 1 })).toBe('FRESH')
  })

  it('offers only the two wishes for a birthday', () => {
    for (const kind of KINDS) expect(linesFor(kind, 'birthday')).toEqual(['WARM', 'YEAR'])
    expect(defaultLine('gold', 'premium')).toBe('YEAR')
    expect(defaultLine('vanity', 'parlour')).toBe('WARM')
    expect(defaultLine('quiet', 'premium')).toBeNull()
  })

  it('draws a drawn card when a photo card has no photo', () => {
    const drawn = (design: number, occasion?: 'birthday') => drawnDesign({ design, occasion }, false)
    expect([drawn(DESIGN.poster), drawn(DESIGN.arch), drawn(DESIGN.quiet), drawn(DESIGN.vanity)]).toEqual(['chair', 'mirror', 'mirror', 'marigold'])
    expect([drawn(DESIGN.own), drawn(DESIGN.own, 'birthday')]).toEqual(['mirror', 'marigold'])
    // "My salon" has no other drawing: it keeps its own look, with the salon's first letter where the photo goes
    for (const design of Object.values(DESIGN)) if (design !== DESIGN.salon) expect(WITH_PHOTO.has(drawnDesign({ design }, false))).toBe(false)
    expect([drawnDesign({ design: DESIGN.salon }, false), drawnDesign({ design: DESIGN.own, occasion: 'new' }, false)]).toEqual(['salon', 'salon'])
    expect(drawnDesign({ design: DESIGN.poster }, true)).toBe('poster')
    // A number a newer server might send
    expect(drawnDesign({ design: 22 }, true)).toBe('mirror')
  })

  it('writes the services into the line as a sentence', () => {
    expect(lineText('SERVICES', 'en', ['Facial', 'Haircut', 'Hair spa', 'Waxing'])).toBe('Facial, haircut, hair\u00a0spa. Book your time.')
    expect(lineText('SERVICES', 'en', ['BB Glow', 'Facial'])).toBe('BB\u00a0Glow, facial. Book your time.')
    expect(lineText('SERVICES', 'en', ['Facial'])).toBe('Time for a fresh look?')
    expect(lineText('SERVICES', 'te', ['ఫేషియల్', 'హెయిర్‌కట్'])).toBe('ఫేషియల్, హెయిర్‌కట్. మీ టైమ్ బుక్ చేసుకోండి.')
    // A service name is put in as it is
    expect(lineText('SERVICES', 'en', ['Cut $& style', 'Facial'])).toContain('Cut\u00a0$&\u00a0style')
  })

  it('shows the owner’s own words as typed, and none on the premium card', () => {
    const card: CardInput = { design: DESIGN.poster, lang: 'te', salon: 'A', area: 'B', line: 'CHAIR', text: '  New chairs!  ' }
    expect(cardLine(card, 'poster')).toBe('New chairs!')
    expect(cardLine({ ...card, text: null }, 'poster')).toBe(CARD_WORDS.te.CHAIR)
    expect(cardLine({ ...card, design: DESIGN.quiet }, 'quiet')).toBe('')
    expect(cardLine({ ...card, design: DESIGN.quiet, line: null, text: null }, 'mirror')).toBe(CARD_WORDS.te.SOON)
  })
})

describe('the words', () => {
  const langs = Object.keys(CARD_WORDS) as (keyof typeof CARD_WORDS)[]
  const script = { hi: /[\u0900-\u097F]/, mr: /[\u0900-\u097F]/, te: /[\u0C00-\u0C7F]/, ta: /[\u0B80-\u0BFF]/, kn: /[\u0C80-\u0CFF]/ }

  it('are there in all six languages, each in its own script', () => {
    expect(langs.sort()).toEqual(['en', 'hi', 'kn', 'mr', 'ta', 'te'])
    for (const lang of langs) {
      for (const key of [...LINE_IDS, 'happy', 'before', 'find', 'ai'] as const) {
        const word = CARD_WORDS[lang][key]
        expect(word, `${lang} ${key}`).toBeTruthy()
        expect(word).not.toMatch(/\*|TODO/)
        if (lang !== 'en') expect(word, `${lang} ${key}`).toMatch(script[lang])
      }
      expect(CARD_WORDS[lang].SERVICES).toContain('{services}')
    }
  })
})
