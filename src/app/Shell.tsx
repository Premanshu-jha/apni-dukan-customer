import { useEffect, useLayoutEffect, useState } from 'react'
import { matchPath, NavLink, Outlet, useLocation } from 'react-router'
import { AppHeader } from '../components/AppHeader'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { LineIcon, type LineIconName } from '../components/LineIcon'
import { TabMarker } from '../components/motion/TabMarker'
import { MARKER_MS } from '../components/movements'
import { InTabShell } from '../components/tabShell'
import { useT } from '../i18n'
import { noteScreen, useOpensAtTopUnlessBack } from '../lib/nav'

/** Each tab's label is the key of its words (translated when drawn, so it follows the language). */
const tabs: { to: string; label: string; icon: LineIconName; end: boolean }[] = [
  { to: '/', label: 'app.tabHome', icon: 'home', end: true },
  { to: '/bookings', label: 'app.tabBookings', icon: 'bookings', end: false },
  { to: '/profile', label: 'app.tabProfile', icon: 'you', end: false },
]

/** The signed-in app: the top bar, the screen, and the bottom bar (the active tab underlined). */
export function Shell() {
  const t = useT()
  const { pathname } = useLocation()
  const open = tabs.find((tab) => matchPath({ path: tab.to, end: tab.end }, pathname))?.to ?? null
  return (
    <div data-screen className="mx-auto flex min-h-dvh max-w-lg flex-col">
      <AppHeader />
      <AtTop />
      <div className="flex flex-1 flex-col">
        <InTabShell value={true}>
          <Screen />
        </InTabShell>
      </div>
      <nav
        aria-label={t('app.navMain')}
        data-bar="bottom"
        className="sticky bottom-0 z-20 grid grid-cols-3 bg-surface pb-[env(safe-area-inset-bottom)] shadow-bar-up"
      >
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              `flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs ${isActive ? 'font-semibold text-link' : 'text-muted'}`
            }
          >
            {() => (
              <>
                <LineIcon name={tab.icon} />
                <span className="flex flex-col items-center gap-0.5">
                  {t(tab.label)}
                  {/* The line's place: one line for the whole bar slides to it */}
                  <span aria-hidden data-mark={tab.to} className="h-[3px] w-full" />
                </span>
              </>
            )}
          </NavLink>
        ))}
        <TabMarker at={open} ms={MARKER_MS} className="rounded-full" />
      </nav>
    </div>
  )
}

/** Another tab opens at its top. Before the screen, so that what the screen scrolls to itself (Home's opened card, "#language") comes after. */
function AtTop() {
  useOpensAtTopUnlessBack()
  return null
}

/** Sign-in and full-screen steps: no bottom bar. */
export function Bare() {
  return (
    <div data-screen className="mx-auto flex min-h-dvh max-w-lg flex-col">
      <Screen />
    </div>
  )
}

/** The screen of the route, inside its own error boundary: a new address starts it afresh. */
function Screen() {
  const { pathname, state } = useLocation()
  useLayoutEffect(() => noteScreen(pathname), [pathname, state])
  // Just verified the email on the way here (a booking, Need help, Home): say it worked, on whatever screen this is
  const verified = (state as { emailVerified?: boolean } | null)?.emailVerified === true
  // Checked with Google: "Email checked: asha@…" in place of "Email verified"
  const googleEmail = (state as { googleEmail?: string } | null)?.googleEmail
  const t = useT()
  return (
    <ErrorBoundary key={pathname}>
      {verified && <VerifiedToast text={googleEmail ? t('google.done', { email: googleEmail }) : t('app.emailVerified')} />}
      <Outlet />
    </ErrorBoundary>
  )
}

/**
 * "Email verified": a toast over the screen, above the tabs, that goes after 6 seconds. It never pushes the screen's
 * top bar or content down.
 */
function VerifiedToast({ text }: { text: string }) {
  const [shown, setShown] = useState(true)
  useEffect(() => {
    const timer = window.setTimeout(() => setShown(false), 6000)
    return () => window.clearTimeout(timer)
  }, [])
  if (!shown) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-40 flex justify-center px-4">
      <p role="status" className="max-w-md rounded-xl border border-good/60 bg-surface px-4 py-2 text-sm text-good shadow-lg">
        {text}
      </p>
    </div>
  )
}
