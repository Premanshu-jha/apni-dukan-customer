import { App as CapApp } from '@capacitor/app'
import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { isSalonLink, noteOpenedLink, rememberReturn } from '../features/auth/flow'
import { onOpenRequest, takePendingOpen } from '../lib/appEvents'
import { codeFromLink, dayFromLink, FROM_LINK_FOR_MS, keepFromSalon } from '../lib/fromSalon'
import { startInLanguage } from '../i18n'
import { isApp } from '../lib/platform'
import { useSession } from '../store/session'

/**
 * The Play Store app's parts that need the router (nothing on the website): the screen a tapped notification or an
 * opened link asks for, and the phone's Back button, which does what Back does in the app: closes an open sheet
 * first, else goes back a screen, else (the first screen) puts the app in the background as Android apps do.
 */
export function NativeBridge() {
  const navigate = useNavigate()

  useEffect(() => {
    if (!isApp()) return
    const open = () => {
      let path = takePendingOpen()
      if (!path) return
      const signedIn = useSession.getState().status === 'signedIn'
      // A walk-in's link (clozest.in/?from=<salon code>): the code is kept and the app goes to Home, which opens that
      // salon once they are signed in and set up (FromSalonOpener). The code never stays in an address
      // A link naming a language (clozest.in/privacy?lang=te#walk-in): the starting language when none was chosen yet
      void startInLanguage(languageOf(path))
      const code = codeFromLink(path)
      if (code) {
        keepFromSalon(code, FROM_LINK_FOR_MS, dayFromLink(path))
        path = '/'
      }
      // A salon's link tapped is what this person wants: sign-in comes back to it, even when the last session ended
      // on this phone, or ends right after (a session that had expired while the app was in the background). The app
      // always starts at /, so the guard can't tell a fresh link by itself.
      // Without its ?day= or other parts: the address's path says which screen it is
      const screen = path.split(/[?#]/)[0]
      if (isSalonLink(screen)) {
        noteOpenedLink(screen)
        if (!signedIn) rememberReturn(path)
      }
      // Signed out, the screen is about to become sign-in (or the language): no extra screens for Back to show again
      navigate(path, { replace: !signedIn })
    }
    open()
    return onOpenRequest(open)
  }, [navigate])

  useEffect(() => {
    if (!isApp()) return
    const handle = CapApp.addListener('backButton', ({ canGoBack }) => {
      // An open sheet (ui.tsx Sheet) closes on Escape: Back does the same
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        return
      }
      if (canGoBack) window.history.back()
      else void CapApp.minimizeApp()
    })
    return () => {
      void handle.then((h) => h.remove())
    }
  }, [])

  return null
}

/** The `lang` a link names (?lang=te), or null. */
function languageOf(path: string): string | null {
  try {
    return new URL(path, 'https://app.invalid').searchParams.get('lang')
  } catch {
    return null
  }
}
