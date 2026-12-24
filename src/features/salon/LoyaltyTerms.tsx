import { useEffect, useId, useState } from 'react'
import type { SlotsLoyalty } from '../../api/types'
import { useLanguage, useT, type Lang } from '../../i18n'
import { shortDate } from '../../lib/salonCard'

/**
 * "6th": the ordinal for {nth}, in the form each language's salon.rewardTerms needs (Lakshmi): hi feminine, for
 * विज़िट (हर 6वीं विज़िट; 1–4 in words: पहली, दूसरी, तीसरी, चौथी); mr before भेटीला (दर 6व्या भेटीला; 1–4 in words);
 * te 6వ, ta 6-வது, kn 6ನೇ for every number. English by its rules.
 */
const WORDS: Partial<Record<Lang, string[]>> = {
  hi: ['पहली', 'दूसरी', 'तीसरी', 'चौथी'],
  mr: ['पहिल्या', 'दुसऱ्या', 'तिसऱ्या', 'चौथ्या'],
}
const AFTER: Partial<Record<Lang, string>> = { hi: 'वीं', mr: 'व्या', te: 'వ', ta: '-வது', kn: 'ನೇ' }
export function ordinal(n: number, lang: Lang): string {
  if (lang !== 'en') return WORDS[lang]?.[n - 1] ?? `${n}${AFTER[lang] ?? ''}`
  const suffix = { one: 'st', two: 'nd', few: 'rd', other: 'th' } as Record<string, string>
  return `${n}${suffix[new Intl.PluralRules('en', { type: 'ordinal' }).select(n)] ?? 'th'}`
}

const SEEN = (salonId: string) => `loyaltyTermsSeen:${salonId}`
/**
 * Salons whose terms first showed in this visit to the app: still open when the times are drawn again (another day
 * picked, a refresh), so "the first time" isn't over before it was read
 */
const firstThisVisit = new Set<string>()

function seen(salonId: string): boolean {
  try {
    return localStorage.getItem(SEEN(salonId)) === '1'
  } catch {
    return false
  }
}

/**
 * A salon's loyalty (Pooja's H2 (a)): the customer's count toward the reward, and the rule's terms. The terms show
 * open the first time a count or reward shows for this salon; after that they stay one tap away ("How it works").
 */
export function LoyaltyTerms({ salonId, salonName, loyalty }: { salonId: string; salonName: string; loyalty: SlotsLoyalty }) {
  const t = useT()
  const lang = useLanguage()
  const [first] = useState(() => firstThisVisit.has(salonId) || !seen(salonId))
  const [open, setOpen] = useState(first)
  const id = useId()
  useEffect(() => {
    if (!first) return
    firstThisVisit.add(salonId)
    try {
      localStorage.setItem(SEEN(salonId), '1')
    } catch {
      // Private mode: shown again next time, nothing lost
    }
  }, [first, salonId])
  return (
    <div className="flex flex-col gap-1 text-sm">
      <p className="flex flex-wrap items-center gap-x-3">
        <span>
          {loyalty.countedSince
            ? t('salon.loyaltyProgressSince', { count: loyalty.count, every: loyalty.every, day: shortDate(loyalty.countedSince) })
            : t('salon.loyaltyProgress', { count: loyalty.count, every: loyalty.every })}
        </span>
        {/* What the visits are for */}
        <span className="font-semibold text-accent">{t('salon.loyaltyGet', { nth: ordinal(loyalty.every, lang), percent: loyalty.percent })}</span>
        <button type="button" aria-expanded={open} aria-controls={id} className="inline-flex min-h-12 items-center font-medium text-link underline" onClick={() => setOpen((o) => !o)}>
          {t('salon.loyaltyHow')}
        </button>
      </p>
      {open && (
        <p id={id} className="rounded-xl bg-raised p-3">
          {t('salon.rewardTerms', { salon: salonName, nth: ordinal(loyalty.every, lang), percent: loyalty.percent })}
        </p>
      )}
    </div>
  )
}
