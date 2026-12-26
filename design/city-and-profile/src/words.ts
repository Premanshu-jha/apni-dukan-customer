import { useLanguage, type Lang } from '../../../src/i18n'
import en from '../words/en.json'
import hi from '../words/hi.json'
import te from '../words/te.json'
type Tree = Record<string, Record<string, string | { one?: string; other: string }>>
const all: Partial<Record<Lang, Tree>> = { en: en as Tree, hi: hi as unknown as Tree, te: te as unknown as Tree }
/** The new words (words/<lang>.json), asked for like the app's own t(). A missing Telugu or Hindi draft shows in English. */
export function useW() {
  const lang = useLanguage()
  return (key: string, vars: Record<string, string | number> = {}): string => {
    const [file, k] = key.split('.')
    const v = all[lang]?.[file]?.[k] ?? (en as Tree)[file]?.[k]
    if (v === undefined) throw new Error(`No words for ${key}`)
    const text = typeof v === 'string' ? v : ((vars.count === 1 ? v.one : undefined) ?? v.other)
    return text.replace(/\{(\w+)\}/g, (_, n: string) => { if (vars[n] === undefined) throw new Error(`${key} needs ${n}`); return String(vars[n]) })
  }
}
