import { useState } from 'react'
import { LineIcon } from '../../components/LineIcon'
import { CopyBoth, PhoneText, QUIET } from '../../components/look'
import { Button, Card, Sheet } from '../../components/ui'
import { useT } from '../../i18n'
import { isApp } from '../../lib/platform'

/**
 * "Get directions": until our own map, Google's with the route to the salon's pin (the backend's map link), in its app or the
 * phone's browser. `quiet`: outlined, when something else is the next thing to do. Nothing for a salon without a pin.
 */
export function DirectionsButton({ mapLink, quiet = false }: { mapLink: string | null; quiet?: boolean }) {
  const t = useT()
  if (!mapLink) return null
  return (
    <a
      href={mapLink}
      {...(isApp() ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
      className={quiet ? QUIET : 'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-action px-5 py-1.5 font-semibold text-action-ink active:bg-action-deep'}
    >
      <LineIcon name="pin" size={20} />
      {t('bookings.getDirections')}
    </a>
  )
}

/**
 * How to get to the salon, on a booking: the address (a tap shows it in large letters, for an auto driver) and what is near the door,
 * "Get directions", the
 * salon's number to read, and both to copy. All of it is there without internet.
 */
export function WayThere({ name, address, landmark, mapLink, phone, quiet = false }: { name: string; address: string; landmark?: string | null; mapLink: string | null; phone: string | null | undefined; quiet?: boolean }) {
  const t = useT()
  const [large, setLarge] = useState(false)
  const number = (size: string) =>
    phone && (
      <div>
        <p className="text-sm text-muted">{t('page.phone')}</p>
        <PhoneText phone={phone} className={size} />
      </div>
    )
  const copies = <CopyBoth address={`${name}, ${address}`} phone={phone} />
  return (
    <Card className="flex flex-col gap-3">
      <button type="button" aria-haspopup="dialog" aria-label={`${address}. ${t('way.showLarge')}`} onClick={() => setLarge(true)} className="-m-1 flex min-h-12 items-center gap-3 rounded-xl p-1 text-left active:bg-raised">
        <span className="min-w-0 flex-1 break-words">{address}</span>
        <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-edge bg-raised font-display text-link">
          <LargeLetters />
        </span>
      </button>
      {landmark && (
        <p className="-mt-1.5 flex items-start gap-2 text-sm text-muted">
          <span className="shrink-0 text-link">
            <LineIcon name="pin" size={18} />
          </span>
          <span className="min-w-0 break-words">{landmark}</span>
        </p>
      )}
      <DirectionsButton mapLink={mapLink} quiet={quiet} />
      {phone && <div className="border-t border-line pt-3">{number('text-lg')}</div>}
      {copies}
      <Sheet open={large} title={name} onClose={() => setLarge(false)}>
        <div className="flex flex-col gap-5">
          <p className="font-display text-[1.75rem] leading-snug font-semibold break-words">{address}</p>
          {landmark && <p className="text-xl leading-snug break-words">{landmark}</p>}
          {number('text-2xl')}
          <div className="flex flex-col gap-2">
            {copies}
            <Button variant="secondary" onClick={() => setLarge(false)}>
              {t('common.close')}
            </Button>
          </div>
        </div>
      </Sheet>
    </Card>
  )
}

/** Two letters A, small and large: "in large letters". */
function LargeLetters() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width={22} height={22} fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.5 18 5.5 10.5 8.5 18M3.6 15.5h3.8M10.5 18 16 5l5.5 13M12.4 13.7h7.2" />
    </svg>
  )
}
