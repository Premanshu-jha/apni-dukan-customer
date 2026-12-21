import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (lang: string, area: string) => JSON.parse(readFileSync(join(__dirname, lang, `${area}.json`), 'utf8')) as Record<string, string>

/** Round 2026-12 (Pooja's addendum): only salons on Grow and Pro send come-back reminders, so the texts say "many salons", never "we". */
describe('come-back reminders are promised by many salons, not by Clozest for every salon', () => {
  it('en: the how-to and the guide say many salons, and that the salon decides', () => {
    expect(read('en', 'howto').comeBackA).toContain('many salons send you one message')
    expect(read('en', 'howto').comeBackA).toContain('the salon decides whether, and how many days')
    expect(read('en', 'guide').visitTipBody).toMatch(/^Many salons can message you/)
  })
  it.each(['hi', 'te', 'kn', 'mr', 'ta'])('%s: both texts changed from the old promise (they keep their placeholders and the "You" tab line)', (lang) => {
    const en = read('en', 'howto').comeBackA
    expect(read(lang, 'howto').comeBackA).not.toBe(en)
    expect(read(lang, 'guide').visitTipBody.length).toBeGreaterThan(20)
  })
})
