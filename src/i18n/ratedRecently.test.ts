import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (lang: string, area: string) => JSON.parse(readFileSync(join(__dirname, lang, `${area}.json`), 'utf8')) as Record<string, string>
const SENTENCE = 'You rated this salon in the last 30 days. You can rate it again later.'

/** Round 2026-12, batch B: the backend's RATED_RECENTLY sentence is translated, and two policy lines say what the code does. */
describe('last texts of the round', () => {
  it.each(['en', 'hi', 'te', 'kn', 'mr', 'ta'])('%s: the 30-day rating refusal has its own words', (lang) => {
    const words = read(lang, 'server')[SENTENCE]
    expect(words).toBeTruthy()
    if (lang !== 'en') expect(words).not.toBe(SENTENCE)
    expect(words).toMatch(/30/)
  })
  it('en: STOP is not "confirmed in one reply", and the visit "may also show" in the account', () => {
    expect(read('en', 'privacy').walkIn3).not.toMatch(/confirm/)
    expect(read('en', 'privacy').walkInAccount).toContain('the visit may also show in that account')
  })
})
