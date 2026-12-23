import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { salonByCode } from '../../api/salons'
import { isApiError } from '../../api/errors'
import { forgetFromSalon, onFromSalon, waitingDay, waitingFromSalon } from '../../lib/fromSalon'
import { Banner } from '../../components/ui'
import { useT } from '../../i18n'

/**
 * Opens the salon a walk-in's link came from (lib/fromSalon.ts), once the person is signed in and set up and has
 * arrived at Home: after the language, sign-in and sign-up, or straight away when already signed in. Anywhere else (a
 * salon's own link they tapped, a screen they were going back to) that screen wins, and the salon opens the next time
 * Home shows, while the code is fresh. Home stays under it, so Back goes Home.
 */
export function FromSalonOpener() {
  const t = useT()
  // A new visit to Home (a link opened in the app goes to Home again: same path, new key)
  const { pathname, key } = useLocation()
  const navigate = useNavigate()
  const asked = useRef<string | null>(null)
  // A code kept while on screen (the install referrer answers a moment after start)
  const [kept, setKept] = useState(0)
  useEffect(() => onFromSalon(() => setKept((n) => n + 1)), [])
  // The link's salon wasn't found: one line on Home until it is closed or Home is left
  const [missing, setMissing] = useState(false)
  useEffect(() => {
    if (pathname !== '/') setMissing(false)
  }, [pathname])
  useEffect(() => {
    if (pathname !== '/') return
    const code = waitingFromSalon()
    if (!code || asked.current === code) return
    asked.current = code
    salonByCode(code).then(
      ({ id }) => {
        const named = waitingDay()
        forgetFromSalon()
        navigate(`/salons/${encodeURIComponent(id)}${named ? `?day=${named.day}` : ''}`, {
          state: { ownLink: true, ...(named?.installed ? { joined: true } : {}) },
        })
      },
      (e) => {
        // No such salon (a mistyped link, a salon that left, one hidden from customers), or any 400 (the backend's
        // VALIDATION_FAILED, or the server's request firewall refusing an odd path with a bare 400): nothing to open.
        // Anything else (offline, busy, 429): kept, asked again the next time Home shows
        if (isApiError(e, 'SALON_NOT_FOUND') || (isApiError(e) && e.status === 400)) {
          forgetFromSalon()
          // Said on Home, once (Ananya's review): never a link that silently does nothing
          setMissing(true)
        } else asked.current = null
      },
    )
  }, [pathname, key, kept, navigate])
  if (!missing || pathname !== '/') return null
  return (
    <div className="mx-auto w-full max-w-xl px-4 pt-3">
      <Banner tone="info">
        <span>{t('salon.linkNotFound')}</span>{' '}
        <button type="button" className="inline-flex min-h-12 items-center text-link underline" onClick={() => setMissing(false)}>
          {t('common.close')}
        </button>
      </Banner>
    </div>
  )
}
