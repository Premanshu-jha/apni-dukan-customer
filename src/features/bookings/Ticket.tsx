import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { Booking } from '../../api/types'
import { useT } from '../../i18n'
import { dayIst, timeIst } from '../../lib/ist'
import { BarberPhoto } from '../salon/BarberPicker'
import { cameLate, statusShown } from './status'

/**
 * The booking as a ticket, the same on its page and on Home: the time, the salon, who, and past the fold the code. On its blue
 * only white or `ink` is used.
 */
const PAPER =
  'relative overflow-hidden rounded-[1.25rem] border border-link/45 bg-[linear-gradient(165deg,var(--color-brand-deep),var(--color-raised)_62%,var(--color-surface))] text-ink'

/** The edge is cut where the ticket folds: two half circles in the page's own colour. */
const Notch = ({ at }: { at: string }) => <span aria-hidden className={`absolute h-[18px] w-[18px] rounded-full border border-link/45 bg-bg ${at}`} />

type Shown = Pick<Booking, 'salonName' | 'startsAt' | 'startCode' | 'status' | 'cancelReasonCode'>

/** "Cancelled", "Missed" or "Done": one shape, the app's own words. */
function OverPill({ booking }: { booking: Shown }) {
  const t = useT()
  const bad = !cameLate(booking) && (booking.status === 'NO_SHOW' || booking.status === 'CANCELLED_BY_SALON')
  return <span className={`inline-flex shrink-0 rounded-full bg-scrim/85 px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${bad ? 'text-bad' : 'text-ink'}`}>{t(statusShown(booking).key)}</span>
}

/** The code, large, with room between its digits; a screen reader hears them one by one. */
function Code({ code, className }: { code: string; className: string }) {
  const t = useT()
  return (
    <span aria-label={t('bookings.startCode', { code: code.split('').join(' ') })} role="img" className={`font-display font-bold text-white ${className}`}>
      {code}
    </span>
  )
}

/** `foot`: what stands under the code, or without one under the salon. */
export function Ticket({ booking: b, who, foot, pill = true }: { pill?: boolean; booking: Shown; who?: { name: string; photoUrl: string | null } | null; foot?: string }) {
  const t = useT()
  const over = b.status !== 'CONFIRMED' && b.status !== 'IN_SERVICE'
  return (
    <section className={PAPER}>
      <div className="flex items-center gap-3 px-4 pt-3.5 pb-4">
        <div className="min-w-0 flex-1">
          <p className="font-display text-[1.75rem] leading-tight font-bold text-white">{timeIst(b.startsAt)}</p>
          <p className="font-semibold text-white">{dayIst(b.startsAt)}</p>
          <p className="mt-2 text-lg leading-snug font-semibold break-words text-white">{b.salonName}</p>
          {who && <p className="break-words">{t('barber.with', { name: who.name })}</p>}
          {over && pill && (
            <span className="mt-2.5 flex">
              <OverPill booking={b} />
            </span>
          )}
        </div>
        {who && <BarberPhoto name={who.name} url={who.photoUrl} className="h-20 w-20 shrink-0 self-center rounded-2xl" />}
      </div>
      {b.startCode ? (
        <>
          <div className="relative">
            <span aria-hidden className="mx-4 block border-t-2 border-dashed border-ink/45" />
            <Notch at="-top-2 -left-[10px]" />
            <Notch at="-top-2 -right-[10px]" />
          </div>
          <div className="flex flex-col items-center gap-0.5 px-4 pt-3 pb-3.5 text-center">
            <p className="text-sm">{t('bookings.showCode')}</p>
            <Code code={b.startCode} className="pl-[0.22em] text-[3.25rem] leading-[1.15] tracking-[0.22em]" />
            {foot && <p className="text-sm leading-snug text-balance">{foot}</p>}
          </div>
        </>
      ) : (
        foot && <p className="px-4 pb-3.5 text-sm leading-snug">{foot}</p>
      )}
    </section>
  )
}

/** The same ticket, one row high: at the door only the time and the code matter. `day` and `to`: on Home. */
export function SmallTicket({ booking: b, who, day, to }: { booking: Shown; who?: { name: string } | null; day?: string; to?: string }) {
  const t = useT()
  // The name is whole, however long: at the door it is compared with the board. Past two lines beside the code (a long one, or large
  // text) it goes across the ticket, under both
  const name = useRef<HTMLSpanElement>(null)
  const [across, setAcross] = useState(false)
  // Large text on a small phone: the time doesn't fit beside the code, so the code goes under everything
  const time = useRef<HTMLSpanElement>(null)
  const column = useRef<HTMLSpanElement>(null)
  const [under, setUnder] = useState(false)
  // A new width or text size: measured again, also when nothing was moved before
  const [sizes, setSizes] = useState(0)
  useLayoutEffect(() => {
    const look = () => {
      const t = time.current
      const c = column.current
      if (t && c && !under) {
        const s = getComputedStyle(c)
        if (t.getBoundingClientRect().width > c.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) + 0.5) setUnder(true)
      }
      const el = name.current
      if (el && !across && !under && el.getBoundingClientRect().height > 2.5 * parseFloat(getComputedStyle(el).lineHeight)) setAcross(true)
    }
    look()
    const again = () => {
      setAcross(false)
      setUnder(false)
      setSizes((n) => n + 1)
    }
    window.addEventListener('resize', again)
    void document.fonts?.ready.then(look)
    return () => window.removeEventListener('resize', again)
  }, [across, under, sizes, b.salonName, b.startsAt, b.startCode])
  const salon = (
    <span ref={name} className="leading-snug font-semibold break-words text-white">
      {b.salonName}
    </span>
  )
  const row = (
    <>
      <span ref={column} className="flex min-w-0 flex-1 flex-col justify-center py-2.5 pr-3 pl-4">
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span ref={time} className="font-display text-2xl leading-tight font-bold whitespace-nowrap text-white">{timeIst(b.startsAt)}</span>
          {day && <span className="text-sm font-semibold text-white">{day}</span>}
        </span>
        {(!across || under) && salon}
        {(!across || under) && who && <span className="text-sm leading-snug break-words">{t('barber.with', { name: who.name })}</span>}
      </span>
      {b.startCode && (
        <>
          {under ? (
            <span aria-hidden className="relative block">
              <span className="mx-4 block border-t-2 border-dashed border-ink/45" />
              <Notch at="-top-2 -left-[10px]" />
              <Notch at="-top-2 -right-[10px]" />
            </span>
          ) : (
            <span aria-hidden className="relative my-3.5 border-l-2 border-dashed border-ink/45">
              <Notch at="-top-[24px] -left-[10px]" />
              <Notch at="-bottom-[24px] -left-[10px]" />
            </span>
          )}
          <span className="flex shrink-0 flex-col items-center justify-center px-3.5 py-2 text-center">
            <span className="text-sm leading-snug">{t('booking.code')}</span>
            <Code code={b.startCode} className="pl-[0.12em] text-[2.125rem] leading-tight tracking-[0.12em]" />
          </span>
        </>
      )}
    </>
  )
  const inside = under ? (
    <span className="flex w-full flex-col">{row}</span>
  ) : across ? (
    <span className="flex w-full flex-col">
      <span className="flex">{row}</span>
      <span className="flex flex-col border-t border-link/25 px-4 pt-2 pb-2.5">
        {salon}
        {who && <span className="text-sm leading-snug break-words">{t('barber.with', { name: who.name })}</span>}
      </span>
    </span>
  ) : (
    row
  )
  return to ? (
    <Link to={to} className={`${PAPER} flex`}>
      {inside}
    </Link>
  ) : (
    <section className={`${PAPER} flex`}>{inside}</section>
  )
}
