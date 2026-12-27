import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { LANGUAGES, provideForTests, resetLanguageForTests, setLanguage, t, type Messages } from './index'

const root = join(process.cwd(), 'src/i18n')
function read(lang: string): Messages {
  const out: Messages = {}
  for (const f of readdirSync(join(root, lang)).filter((f) => f.endsWith('.json'))) {
    out[f.slice(0, -5)] = JSON.parse(readFileSync(join(root, lang, f), 'utf8')) as Messages[string]
  }
  return out
}
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',')
const texts = (e: unknown): string[] => (typeof e === 'string' ? [e] : Object.values(e as Record<string, string>))

/**
 * Texts that are rightly the same as English in every language: an example email, the company number's name (CIN),
 * file sizes (KB, MB) and AM/PM after a time. Anything else the same as English is an
 * English text left untranslated (Deepak's review).
 */
const SAME_AS_ENGLISH = new Set([
  'auth.emailPlaceholder', // an example to type
  'legal.contactCin', // "CIN"
  'help.sizeKb', 'help.sizeMb', // file sizes
  'misc.clockAm', 'misc.clockPm', // AM and PM after a time
  'way.km', 'way.metres', // "{km} km", "{metres} m"
  'list.km', // "{km} km": the unit is written so in every language
  'page.ac', // "AC": written so in every language (Lakshmi's words)
])

/**
 * Untranslated now, sent to Lakshmi in one batch (18 Dec): each comes out of this list with her words. A new English
 * text left in another language is never added here; it fails.
 */
const PENDING_LAKSHMI = new Set<string>([])

/**
 * English changed and its translations not yet (sent to Lakshmi, 18 Dec: Pooja's round 8b, the offer sentence): the
 * other languages keep their earlier words meanwhile. Out of this list with her words.
 */
const ENGLISH_CHANGED = new Set<string>([])

/** Words to translate in a text: what is left once the blanks ({x}) and everything but letters are taken out. */
const words = (s: string) => s.replace(/\{\w+\}/g, '').replace(/[^\p{L}]/gu, '')

describe('languages', () => {
  const en = read('en')
  const others = LANGUAGES.map((l) => l.code).filter((c) => c !== 'en')

  it.each(others)('%s translates every text with words in it (none left as the English, names and terms aside)', (lang) => {
    const mine = read(lang)
    const same: string[] = []
    for (const [area, entries] of Object.entries(en)) {
      for (const [key, value] of Object.entries(entries)) {
        const id = `${area}.${key}`
        if (SAME_AS_ENGLISH.has(id) || PENDING_LAKSHMI.has(id)) continue
        const theirs = mine[area]?.[key]
        if (theirs === undefined) continue // the test below says it is missing
        const pairs: Array<[string, string | undefined]> = typeof value === 'string'
          ? [[value, typeof theirs === 'string' ? theirs : undefined]]
          : Object.entries(value as Record<string, string>).map(([form, v]) => [v, typeof theirs === 'string' ? undefined : (theirs as Record<string, string>)[form]])
        if (pairs.some(([e, x]) => x !== undefined && x === e && words(e) !== '')) same.push(id)
      }
    }
    expect(same).toEqual([])
  })

  it('the English-changed list names texts English has', () => {
    for (const id of ENGLISH_CHANGED) {
      const [area, key] = id.split('.')
      expect(en[area]?.[key]).toBeDefined()
    }
  })

  it('the pending list holds only texts still the same as English somewhere (out once translated everywhere)', () => {
    const done = [...PENDING_LAKSHMI].filter((id) => {
      const [area, key] = id.split('.')
      return others.every((lang) => JSON.stringify(read(lang)[area]?.[key]) !== JSON.stringify(en[area]?.[key]))
    })
    expect(done).toEqual([])
  })

  it.each(others)('%s has every text English has, with the same blanks to fill', (lang) => {
    const mine = read(lang)
    const problems: string[] = []
    for (const [area, entries] of Object.entries(en)) {
      for (const [key, value] of Object.entries(entries)) {
        const theirs = mine[area]?.[key]
        if (theirs === undefined) {
          problems.push(`${lang}/${area}.json lacks "${key}"`)
          continue
        }
        if (typeof theirs !== 'string' && !('other' in theirs)) problems.push(`${lang}/${area}.${key} lacks "other"`)
        const want = placeholders(texts(value).join(' ')).split(',').filter(Boolean)
        for (const text of texts(theirs)) {
          if (!text.trim()) problems.push(`${lang}/${area}.${key} is empty`)
          for (const p of placeholders(text).split(',').filter(Boolean)) {
            if (!want.includes(p)) problems.push(`${lang}/${area}.${key} has an unknown blank {${p}}`)
          }
        }
        const other = typeof theirs === 'string' ? theirs : theirs.other
        const enOther = typeof value === 'string' ? value : value.other
        if (placeholders(other) !== placeholders(enOther)) {
          problems.push(`${lang}/${area}.${key} blanks differ: {${placeholders(other)}} vs {${placeholders(enOther)}}`)
        }
      }
    }
    for (const [area, entries] of Object.entries(mine)) {
      for (const key of Object.keys(entries)) {
        if (en[area]?.[key] === undefined) problems.push(`${lang}/${area}.json has "${key}" that English doesn't`)
      }
    }
    expect(problems).toEqual([])
  })

  it.each(others)('%s: a time ("4:30 PM") is never glued to the word after it', (lang) => {
    const glued: string[] = []
    for (const [area, entries] of Object.entries(read(lang))) {
      for (const [key, value] of Object.entries(entries)) {
        for (const text of texts(value)) if (/\{time\}[\p{L}\p{M}]/u.test(text)) glued.push(`${lang}/${area}.${key}`)
      }
    }
    expect(glued).toEqual([])
  })

  it('a filled-in value ("Ravi", "4:30 PM", +91 …) is never glued to a Hindi, Marathi, Telugu, Tamil or Kannada word after it', () => {
    // Names, numbers and times are often Latin: "Raviతో" reads as one broken word, "Ravi తో" doesn't
    const glued: string[] = []
    for (const lang of readdirSync(root).filter((d) => !d.includes('.'))) {
      for (const f of readdirSync(join(root, lang)).filter((f) => f.endsWith('.json'))) {
        const text = readFileSync(join(root, lang, f), 'utf8')
        // {at}: the place of a photo in a row (3వది, 3ನೇದು): a number with its ordinal ending, never a Latin name
        for (const m of text.matchAll(/\{\w+\}\u200c?(?=[\p{L}\p{M}])(?=[\u0900-\u0cff])/gu)) if (m[0] !== '{at}') glued.push(`${lang}/${f}: ${m[0]}`)
      }
    }
    expect(glued).toEqual([])
  })

  it('fills blanks, picks plurals, and falls back to English, then to the given text', async () => {
    resetLanguageForTests()
    provideForTests('hi', { language: { title: 'भाषा' }, demo: { left: { one: '{count} बचा', other: '{count} बचे' } } })
    provideForTests('en', { ...en, demo: { left: { one: '{count} left', other: '{count} left' }, only: 'Only {name}' } })
    expect(t('demo.left', { count: 1200 })).toBe('1200 left')
    await setLanguage('hi')
    expect(t('language.title')).toBe('भाषा')
    expect(t('demo.left', { count: 1 })).toBe('1 बचा')
    expect(t('demo.left', { count: 5 })).toBe('5 बचे')
    expect(t('demo.only', { name: 'Asha' })).toBe('Only Asha') // English when Hindi lacks it
    expect(t('error.NEW_CODE', {}, 'From the server')).toBe('From the server')
    expect(t('nothing.here')).toBe('nothing.here')
    expect(document.documentElement.lang).toBe('hi')
    resetLanguageForTests()
  })
})

describe('a time is one piece', () => {
  it('has no place to break, in the app’s words, in a filled blank and in words from the server; other words are left alone', async () => {
    const { plainSpaces, t, wholeTimes } = await import('./index')
    expect(wholeTimes('Opens 6:00 PM, closes 10 PM')).toBe('Opens 6:00\u00a0PM, closes 10\u00a0PM')
    expect(wholeTimes('మా టీమ్ ఉదయం 10 నుంచి సాయంత్రం 7 వరకు')).toBe('మా టీమ్ ఉదయం\u00a010 నుంచి సాయంత్రం\u00a07 వరకు')
    expect(wholeTimes('10 AMul, 2 pm, सुबह जल्दी')).toBe('10 AMul, 2 pm, सुबह जल्दी')
    expect(t('chat.hours')).toContain('10\u00a0AM–7\u00a0PM')
    expect(t('bookings.moveTo', { time: '6:30 PM' })).toContain('6:30\u00a0PM')
    expect(t('server.no such key', undefined, 'Try after 9:00 AM')).toBe('Try after 9:00\u00a0AM')
    expect(plainSpaces(t('bookings.moveTo', { time: '6:30 PM' }))).not.toContain('\u00a0')
  })
})
