import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useT } from '../i18n'
import { LineIcon, type LineIconName } from './LineIcon'
import { Button } from './ui'

/**
 * The parts the customer screens share since the city list (design/city-and-profile, December 2026): the band in place of a
 * missing photo, one-line notes, facts with dots between, and "Copy" buttons. Sizes in rem, so they follow the phone's text.
 */

/** The first letters of the first two words ("Peacock Hair Studio" is PH), whole letters in every script. */
export function initials(name: string): string {
  return name
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => firstLetterOf(word).toLocaleUpperCase())
    .join('')
}
const letters = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null
/** A letter with its vowel sign ("శ్రీ" stays one), where the phone can tell; else its first character. */
function firstLetterOf(word: string): string {
  return letters ? ([...letters.segment(word)][0]?.segment ?? '') : ([...word][0] ?? '')
}

/**
 * The front photo's place when there is none: the brand's blue and the salon's first letters. Never a typed symbol.
 * `beside`: a 3rem button stands in its top right corner (0.5rem in), so the letters end 12 px left of it (the card's edge is 1), on its height.
 */
export function NoPhoto({ name, beside = false }: { name: string; beside?: boolean }) {
  return (
    <span aria-hidden data-no-photo className={`flex h-24 w-full justify-end bg-linear-165 from-brand-deep to-raised font-display text-[3rem] leading-none font-bold text-ink ${beside ? 'items-start pt-2 pr-[calc(3.5rem+11px)]' : 'items-center pr-4'}`}>
      <span>{initials(name)}</span>
    </span>
  )
}

/** The same in one tile of a block of photos, filling it. In px: a tile doesn't grow with the text. */
export function NoPhotoTile({ name }: { name: string }) {
  return (
    <span aria-hidden data-no-photo className="absolute inset-0 flex items-center justify-center bg-linear-165 from-brand-deep to-raised font-display text-[48px] leading-none font-bold text-ink">
      {initials(name)}
    </span>
  )
}

/** A salon's small square picture (Saved salons, Pick a time from a link), its first letters when it has none. */
export function SmallPhoto({ url, name }: { url: string | null; name: string }) {
  return (
    <Photo
      urls={[url]}
      className="h-20 w-20 shrink-0 rounded-xl bg-raised object-cover"
      instead={
        <span aria-hidden data-no-photo className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-linear-165 from-brand-deep to-raised font-display text-2xl font-bold text-ink">
          {initials(name)}
        </span>
      }
    />
  )
}

/** A photo that tries each address in turn, then stands aside for `instead` (a small copy, the whole photo, none). */
export function Photo({ urls, alt = '', className, instead }: { urls: (string | null | undefined)[]; alt?: string; className: string; instead: ReactNode }) {
  const [failed, setFailed] = useState<string[]>([])
  const url = urls.find((u): u is string => Boolean(u) && !failed.includes(u!))
  if (!url) return instead
  // Near the screen only: a city's list holds hundreds
  return <img key={url} src={url} alt={alt} loading="lazy" decoding="async" onError={() => setFailed((f) => [...f, url])} className={className} />
}

/** One line in words for a screen's own message, above what it is about. `act`: its one link. */
export function Note({ icon, children, tone = 'info', act }: { icon?: LineIconName; children: ReactNode; tone?: 'info' | 'warn'; act?: ReactNode }) {
  return (
    <div role="status" className={`fade-in flex min-h-12 items-center gap-3 rounded-xl border px-3 py-1.5 text-sm ${tone === 'warn' ? 'border-warn/40 bg-warn/10 text-warn' : 'border-line bg-raised text-ink'}`}>
      {icon && (
        <span className="shrink-0">
          <LineIcon name={icon} size={20} />
        </span>
      )}
      <p className="min-w-0 flex-1 break-words">{children}</p>
      {act}
    </div>
  )
}

/** Facts on one line with dots between; when they need a second line, no dot is left hanging at either end. */
export function Facts({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <p className={`overflow-hidden ${className}`}>
      <span className="-ml-3.5 flex flex-wrap *:relative *:pl-3.5 *:before:absolute *:before:left-[0.3rem] *:before:font-normal *:before:text-muted *:before:content-['·']">{children}</span>
    </p>
  )
}

/**
 * Google's rule for an address looked up with it and shown without its map: its name right under the words, white, at least 12 px, on
 * one line, never translated. Only there: a saved place's own words are the person's.
 */
export function GoogleMapsName() {
  return (
    <span translate="no" lang="en" className="block font-sans text-[max(12px,0.75rem)] leading-tight whitespace-nowrap text-white">
      Google Maps
    </span>
  )
}

/** The look of a link in words. */
export const TEXT_LINK = 'inline-flex min-h-12 items-center font-semibold text-link underline underline-offset-4'

/** The outlined button in the brand's blue (a quiet "Get directions"). */
export const QUIET = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-brand px-4 py-1.5 font-semibold text-link active:bg-raised'

/** How long "Copied" stays. */
const COPIED_MS = 3000

/** Copying a text, and what came of it: said on the button for a few seconds. */
export function useCopy(text: string): { copied: 'yes' | 'failed' | null; copy: () => void } {
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const copy = () => {
    void (async () => {
      try {
        await navigator.clipboard.writeText(text)
        setCopied('yes')
      } catch {
        // Copying isn't allowed here: said (the text is on the screen to read out or type)
        setCopied('failed')
      }
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setCopied(null), COPIED_MS)
    })()
  }
  return { copied, copy }
}

/** "Copy address" and the like: "Copied" for a moment, read out. `small`: only its words, to stand beside what it copies. */
export function CopyButton({ text, children, wide = false, small = false }: { text: string; children: ReactNode; wide?: boolean; small?: boolean }) {
  const t = useT()
  const { copied, copy } = useCopy(text)
  return (
    <Button variant="secondary" onClick={copy} className={`text-sm! font-semibold ${small ? 'px-3.5!' : wide ? 'w-full px-2!' : 'grow basis-[8.75rem] px-2!'}`}>
      {!small && <LineIcon name={copied === 'yes' ? 'check' : 'copy'} size={20} />}
      <span aria-live="polite">{copied === 'yes' ? t('bookings.copied') : copied === 'failed' ? t('bookings.copyFailed') : children}</span>
    </Button>
  )
}

/** "Copy address" and, when the salon shows a number, "Copy number": side by side, or one under the other when the words need it. */
export function CopyBoth({ address, phone }: { address: string; phone: string | null | undefined }) {
  const t = useT()
  if (!phone) return <CopyButton wide text={address}>{t('bookings.copyAddress')}</CopyButton>
  return (
    <div className="flex flex-wrap gap-2">
      <CopyButton text={address}>{t('bookings.copyAddress')}</CopyButton>
      <CopyButton text={phoneText(phone).replace(/ /g, '')}>{t('page.copyNumber')}</CopyButton>
    </div>
  )
}

/** A phone number to read or copy: never a link (nothing in the app calls). */
export function PhoneText({ phone, className = '' }: { phone: string; className?: string }) {
  return <span className={`font-semibold tracking-wide whitespace-nowrap select-all ${className}`}>{phoneText(phone)}</span>
}
/** "9848012345" as the backend sends it, or with +91, as "+91 98480 12345"; any other number (a landline, "04027891234") as it came. */
export function phoneText(phone: string): string {
  const m = /^(?:\+91)?([6-9]\d{4})(\d{5})$/.exec(phone.replace(/\s/g, ''))
  return m ? `+91 ${m[1]} ${m[2]}` : phone
}
