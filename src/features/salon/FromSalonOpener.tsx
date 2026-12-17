import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { salonByCode } from '../../api/salons'
import { isApiError } from '../../api/errors'
import { forgetFromSalon, onFromSalon, waitingFromSalon } from '../../lib/fromSalon'

/**
 * Opens the salon a walk-in's link came from (lib/fromSalon.ts), once the person is signed in and set up and has
 * arrived at Home: after the language, sign-in and sign-up, or straight away when already signed in. Anywhere else (a
 * salon's own link they tapped, a screen they were going back to) that screen wins, and the salon opens the next time
 * Home shows, while the code is fresh. Home stays under it, so Back goes Home.
 */
export function FromSalonOpener() {
  // A new visit to Home (a link opened in the app goes to Home again: same path, new key)
  const { pathname, key } = useLocation()
  const navigate = useNavigate()
  const asked = useRef<string | null>(null)
  // A code kept while on screen (the install referrer answers a moment after start)
  const [kept, setKept] = useState(0)
  useEffect(() => onFromSalon(() => setKept((n) => n + 1)), [])
  useEffect(() => {
    if (pathname !== '/') return
    const code = waitingFromSalon()
    if (!code || asked.current === code) return
    asked.current = code
    salonByCode(code).then(
      ({ id }) => {
        forgetFromSalon()
        navigate(`/salons/${encodeURIComponent(id)}`)
      },
      (e) => {
        // No such salon (a mistyped link, a salon that left): nothing to open. Anything else (offline, busy): kept,
        // asked again the next time Home shows
        if (isApiError(e, 'SALON_NOT_FOUND') || isApiError(e, 'VALIDATION_FAILED')) forgetFromSalon()
        else asked.current = null
      },
    )
  }, [pathname, key, kept, navigate])
  return null
}
