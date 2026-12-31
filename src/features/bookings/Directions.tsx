import { useState } from 'react'
import { Link } from 'react-router'
import { LineIcon } from '../../components/LineIcon'
import { CopyBoth, PhoneText, QUIET } from '../../components/look'
import { STEP_BACK } from '../../components/movements'
import { Button, Card, Sheet } from '../../components/ui'
import { useT } from '../../i18n'

/** "Get directions": the way on a map inside the app. `quiet`: outlined, when something else is the next thing to do. */
export function DirectionsButton({ to, quiet = false }: { to: string; quiet?: boolean }) {
  const t = useT()
  return (
    <Link to={to} className={quiet ? QUIET : 'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-action px-5 py-1.5 font-semibold text-action-ink active:bg-action-deep'}>
      <LineIcon name="pin" size={20} />
      {t('bookings.getDirections')}
    </Link>
  )
}

/** What is near the door, in the salon's own words. */
export function Landmark({ children }: { children: string }) {
  return (
    <p className="flex items-start gap-2 text-[0.9375rem] leading-snug">
      <span className="shrink-0 text-link">
        <LineIcon name="pin" size={18} />
      </span>
      <span className="min-w-0 text-balance break-words">{children}</span>
    </p>
  )
}

/**
 * How to get to the salon, on a booking: the address (a tap shows it in large letters, for an auto driver) and what is near the door,
 * "Get directions", the
 * salon's number to read, and both to copy. All of it is there without internet.
 */
export function WayThere({ name, address, landmark, to, phone, quiet = false }: { name: string; address: string; landmark?: string | null; /** The way on the map */ to: string; phone: string | null | undefined; quiet?: boolean }) {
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
      {landmark && <Landmark>{landmark}</Landmark>}
      <DirectionsButton to={to} quiet={quiet} />
      {phone && <div className="border-t border-line pt-3">{number('text-lg')}</div>}
      {copies}
      <Sheet stepBack={STEP_BACK} open={large} title={name} onClose={() => setLarge(false)}>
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
