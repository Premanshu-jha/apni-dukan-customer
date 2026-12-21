/** The first letter of a name as it is read: "రవి" → "ర", "वेंकट" → "वें" (a vowel sign stays with its letter). */
export function firstLetter(name: string): string {
  const text = name.trim()
  // Missing from an old Android WebView: the first character then
  const first = typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)[Symbol.iterator]().next().value?.segment
    : Array.from(text)[0]
  return (first ?? '').toLocaleUpperCase()
}
