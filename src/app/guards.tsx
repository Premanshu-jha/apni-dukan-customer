import { languageChosen } from '../i18n'
import { useEffect } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { Loading } from '../components/ui'
import { isApp } from '../lib/platform'
import { forgetReturn, isFreshSalonLink, nextAfterSignIn, rememberAfterEmail, rememberReturn } from '../features/auth/flow'
import { needsEmail, signedInHereBefore, signUpSteps, useSession } from '../store/session'
import { NumberSeen } from '../features/profile/NumberSeen'
import { FromSalonOpener } from '../features/salon/FromSalonOpener'

/** Screens for signed-out people only (sign-in); a signed-in person goes on to the app. */
export function SignedOutOnly() {
  const status = useSession((s) => s.status)
  const user = useSession((s) => s.user)
  if (status === 'starting') return <Loading />
  // Same target as the sign-in step's own navigate, so the two never disagree.
  if (status === 'signedIn' && user) return <Navigate to={nextAfterSignIn(user)} replace />
  return <Outlet />
}

/**
 * The sign-up steps after the phone code: signed in, profile not finished yet. One step at a time, in order: the
 * privacy policy is agreed to before anything else (a typed /welcome/name goes back to it).
 */
export function FinishingProfile() {
  const status = useSession((s) => s.status)
  const user = useSession((s) => s.user)
  const { pathname } = useLocation()
  if (status === 'starting') return <Loading />
  if (status !== 'signedIn' || !user) return <Navigate to="/signin" replace />
  const missing = signUpSteps(user)
  if (missing.length === 0) return <Navigate to={nextAfterSignIn(user)} replace />
  if (pathname !== `/welcome/${missing[0]}`) return <Navigate to={`/welcome/${missing[0]}`} replace />
  return <Outlet />
}

/**
 * Where a first-time visitor goes after the language: About on the website (what Clozest is, with Sign in on it); Sign
 * in in the Play Store app, which they already chose to install (helpers and barbers there never see the salon's
 * price page first).
 */
export function firstVisitNext(): '/about' | '/signin' {
  return isApp() ? '/signin' : '/about'
}

/**
 * Everything else: signed in, name given. The email may still be pending: Home says so, and the screens that do
 * something sit behind EmailVerifiedOnly (the backend also refuses a booking without it: 403 PROFILE_INCOMPLETE).
 */
export function SignedIn() {
  const status = useSession((s) => s.status)
  const user = useSession((s) => s.user)
  const endedHere = useSession((s) => s.endedHere)
  const location = useLocation()
  const ready = status === 'signedIn' && user !== null && signUpSteps(user).length === 0
  useEffect(() => {
    if (ready) forgetReturn()
  }, [ready])
  if (status === 'starting') return <Loading />
  if (status !== 'signedIn' || !user) {
    // A first-time visitor opening the site's address (clozest.in) sees what Clozest is first, with Sign in on it.
    // Anyone who has signed in on this browser before (signed out, session ended, the installed app) goes straight to
    // sign-in, as before. A path saved by an earlier visit is dropped, so sign-in from About ends at Home.
    if (location.pathname === '/' && !endedHere && !signedInHereBefore()) {
      forgetReturn()
      // A new phone: the language first (LanguageFirst), then About in it (the website) or Sign in (the app)
      const next = firstVisitNext()
      if (!languageChosen()) return <Navigate to="/language" replace state={{ next }} />
      return <Navigate to={next} replace />
    }
    // Coming from a link: come back here after sign-in. The session ended in this tab: the next person starts at
    // Home (the screen the last person was on isn't theirs, a salon's page included), except a salon's link this tab
    // was just opened with, nobody signed in on it yet (a saved session refused at start-up): that is where they go
    if (!endedHere || isFreshSalonLink(location.pathname)) rememberReturn(location.pathname + location.search)
    return <Navigate to="/signin" replace />
  }
  const missing = signUpSteps(user)
  if (missing.length) {
    rememberReturn(location.pathname + location.search)
    return <Navigate to={`/welcome/${missing[0]}`} replace />
  }
  return (
    <>
      {/* A walk-in's link (clozest.in/?from=<salon code>): that salon, once they reach Home */}
      <FromSalonOpener />
      <Outlet />
      <NumberSeen />
    </>
  )
}

/**
 * The screens that do something (book, save a place, change the profile, ask for help): only with a verified email.
 * While it's pending, the person goes to the email screen first and, once it's verified, straight back here (the
 * address they were going to, kept with rememberAfterEmail). Works for typed addresses and links too.
 */
export function EmailVerifiedOnly() {
  const user = useSession((s) => s.user)
  const location = useLocation()
  // A "free times" link's screen only reads times: the email is asked at Confirm, with what was picked kept
  if (needsEmail(user) && !(location.state as { linkDay?: unknown } | null)?.linkDay) {
    rememberAfterEmail(location.pathname + location.search, user?.id)
    return <Navigate to="/verify-email" replace />
  }
  return <Outlet />
}
