import { useState } from 'react'
import { useT } from '../../i18n'
import { isApp } from '../../lib/platform'

/**
 * How to get to the salon, the same everywhere (its page, a booking, Home's next booking): one big "Get directions"
 * that opens Google Maps with the route to the salon's pin (the backend's map link), then "Share location" (to send
 * it on WhatsApp, to a Rapido or auto driver, a friend) and "Copy location", and the address in words. A salon
 * without a pin has no map link: the address can still be copied.
 */
export function Directions({
  name,
  address,
  mapLink,
  quiet = false,
  compact = false,
}: {
  name: string
  address: string
  mapLink: string | null
  /** An outlined button (the salon's page, where Book is the main thing to do) */
  quiet?: boolean
  /** Only the one button (Home, for a booking on another day) */
  compact?: boolean
}) {
  const t = useT()
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null)
  const text = mapLink ? t('bookings.locationText', { name, address, link: mapLink }) : `${name}, ${address}`
  const share = async () => {
    // The phone's share sheet where the browser has one; elsewhere (the Android app's web view has none) WhatsApp
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: name, text })
        return
      } catch (e) {
        // Closed without sharing: nothing to do. Anything else: WhatsApp below
        if (e instanceof DOMException && e.name === 'AbortError') return
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied('yes')
    } catch {
      // Copying isn't allowed here: say so (the address is on screen to read out or type)
      setCopied('failed')
    }
    window.setTimeout(() => setCopied(null), 3000)
  }
  const small = 'inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm font-semibold'
  const big = quiet
    ? 'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-brand px-5 font-semibold text-link'
    : 'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-action px-5 font-semibold text-action-ink active:bg-action-deep disabled:opacity-100 disabled:bg-raised disabled:text-muted disabled:border disabled:border-line'
  if (compact && mapLink) {
    return (
      <a href={mapLink} {...(isApp() ? {} : { target: '_blank', rel: 'noopener noreferrer' })} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-link underline">
        <PinIcon />
        {t('bookings.getDirections')}
      </a>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted break-words">{address}</p>
      {mapLink && (
        // Google Maps (the app on a phone), in the phone's browser when in our app
        <a
          href={mapLink}
          {...(isApp() ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
          className={big}
        >
          <PinIcon />
          {t('bookings.getDirections')}
        </a>
      )}
      <div className="flex gap-2">
        {mapLink && (
          <button type="button" className={small} onClick={() => void share()}>
            {t('bookings.shareLocation')}
          </button>
        )}
        <button type="button" className={small} onClick={() => void copy()} aria-live="polite">
          {copied === 'yes' ? t('bookings.copied') : copied === 'failed' ? t('bookings.copyFailed') : t(mapLink ? 'bookings.copyLocation' : 'bookings.copyAddress')}
        </button>
      </div>
    </div>
  )
}

function PinIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11z" strokeLinejoin="round" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  )
}
