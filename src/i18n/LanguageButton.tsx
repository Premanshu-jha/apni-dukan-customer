import { useState } from 'react'
import { createPortal } from 'react-dom'
import { STEP_BACK } from '../components/movements'
import { Sheet } from '../components/ui'
import { LANGUAGES, useLanguage, useT } from './index'
import { GlobeIcon, LanguagePicker } from './LanguagePicker'

/** The short name in the top bar: a letter or two in the language's own script */
const SHORT: Record<string, string> = { en: 'EN', hi: 'हि', te: 'తె', mr: 'म', ta: 'த', kn: 'ಕ' }

/**
 * "🌐 हिन्दी": the languages one tap away from where people start (not only in Profile). One more tap changes the app,
 * and for a signed-in account its messages too. `compact` for the top bar: a round button with the globe and a short
 * name (the full name is in its label).
 */
export function LanguageButton({ compact = false }: { compact?: boolean }) {
  const t = useT()
  const lang = useLanguage()
  const [open, setOpen] = useState(false)
  const name = LANGUAGES.find((l) => l.code === lang)?.name ?? lang
  return (
    <>
      <button
        type="button"
        aria-label={t('language.button', { name })}
        onClick={() => setOpen(true)}
        className={
          compact
            ? 'inline-flex h-[48px] min-w-[48px] shrink-0 items-center justify-center gap-[4px] rounded-full border border-line px-[10px] text-link hover:bg-raised'
            : 'inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-full border border-line px-3 text-sm text-link hover:bg-raised'
        }
      >
        <GlobeIcon size={compact ? 14 : 16} />
        <span lang={lang} className={compact ? 'text-xs font-semibold' : undefined}>
          {compact ? (SHORT[lang] ?? lang) : name}
        </span>
      </button>
      {open &&
        createPortal(
          <Sheet stepBack={STEP_BACK} open title={t('language.title')} onClose={() => setOpen(false)}>
            <LanguagePicker onChosen={() => setOpen(false)} />
          </Sheet>,
          document.body,
        )}
    </>
  )
}
