import { Link, NavLink } from 'react-router'
import { TAGLINE } from '../features/auth/Brand'
import { HelpButton } from '../features/help/HelpButton'
import { Bell } from '../features/notifications/Bell'
import { LanguageButton } from '../i18n/LanguageButton'
import { useSession } from '../store/session'
import { Logo } from './Logo'

/**
 * The top bar of the tab screens (Home, My bookings, You): the logo with the tagline under it (tapping it opens Home),
 * and on the right the language, Help, the bell and the person's initial (to You). Inner screens keep Page's own bar.
 */
export function AppHeader() {
  const name = useSession((s) => s.user?.name)
  // The first character as people see it (Array.from keeps an emoji or a surrogate pair whole)
  const initial = Array.from(name?.trim() ?? '')[0]?.toLocaleUpperCase()
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-2 bg-surface px-3 shadow-bar min-[390px]:h-15 min-[390px]:px-4">
      <Link to="/" className="flex min-h-11 min-w-0 shrink-0 flex-col items-start justify-center">
        <Logo name="Clozest" className="h-7 min-[390px]:h-8" />
        <span lang="en" className="mt-0.5 font-display text-[10px] leading-none font-medium tracking-wide text-muted min-[390px]:text-[11px]">
          {TAGLINE}
        </span>
      </Link>
      <div className="flex shrink-0 items-center gap-1">
        <LanguageButton compact />
        <HelpButton compact wordFrom390 />
        <Bell />
        {/* A shortcut to the same place as the last tab, which screen readers already have: hidden from them, out of the
            tab order; ringed while that screen is open */}
        <NavLink to="/profile" aria-hidden="true" tabIndex={-1} className="group flex h-11 w-11 items-center justify-center rounded-full">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand font-semibold text-brand-ink group-aria-[current=page]:ring-2 group-aria-[current=page]:ring-link group-aria-[current=page]:ring-offset-2 group-aria-[current=page]:ring-offset-surface">
            {initial || '◉'}
          </span>
        </NavLink>
      </div>
    </header>
  )
}
