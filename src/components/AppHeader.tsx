import { Link, NavLink } from 'react-router'
import { TAGLINE } from '../features/auth/Brand'
import { HelpButton } from '../features/help/HelpButton'
import { Bell } from '../features/notifications/Bell'
import { LanguageButton } from '../i18n/LanguageButton'
import { useSession } from '../store/session'
import { LineIcon } from './LineIcon'
import { Logo } from './Logo'

/**
 * The top bar of the tab screens (Home, My bookings, You): the logo with the tagline under it (tapping it opens Home),
 * and on the right the language, Help, the bell and the person's initial (to You). Inner screens keep Page's own bar.
 * Its sizes are in px, not rem: with the phone's text at 130% the bar's controls stay full 48 px tap targets instead
 * of growing past a 360 px screen (they did, by 50-60 px); the words in them still follow the phone's text size.
 */
export function AppHeader() {
  const name = useSession((s) => s.user?.name)
  // The first character as people see it (Array.from keeps an emoji or a surrogate pair whole)
  const initial = Array.from(name?.trim() ?? '')[0]?.toLocaleUpperCase()
  return (
    <header data-bar="top" className="@container sticky top-0 z-20 flex h-[56px] items-center justify-between gap-[8px] bg-surface px-[12px] shadow-bar min-[390px]:h-[60px] min-[390px]:px-[16px]">
      <Link to="/" className="flex min-h-[48px] min-w-0 shrink-0 flex-col items-start justify-center">
        <Logo name="Clozest" className="h-[28px] min-[390px]:h-[32px]" />
        <span lang="en" className="mt-[2px] font-display text-[10px] leading-none font-medium tracking-wide text-muted min-[390px]:text-[11px]">
          {TAGLINE}
        </span>
      </Link>
      <div className="flex shrink-0 items-center">
        <LanguageButton compact />
        {/* Its word shows when the bar has room for it: 390 px with the usual text size, more with larger text */}
        <HelpButton compact wordFrom390 />
        <Bell />
        {/* A shortcut to the same place as the last tab, which screen readers already have: hidden from them, out of the
            tab order; ringed while that screen is open */}
        <NavLink to="/profile" aria-hidden="true" tabIndex={-1} className="group flex h-[48px] w-[48px] items-center justify-center rounded-full">
          <span className="flex h-[36px] w-[36px] items-center justify-center rounded-full bg-brand font-semibold text-brand-ink group-aria-[current=page]:ring-2 group-aria-[current=page]:ring-link group-aria-[current=page]:ring-offset-2 group-aria-[current=page]:ring-offset-surface">
            {initial || <LineIcon name="you" />}
          </span>
        </NavLink>
      </div>
    </header>
  )
}
