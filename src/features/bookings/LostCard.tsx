import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { Booking } from '../../api/types'
import { LineIcon, type LineIconName } from '../../components/LineIcon'
import { CopyBoth, CopyButton, PhoneText, phoneText, TEXT_LINK } from '../../components/look'
import { LOADER } from '../../components/movements'
import { Button } from '../../components/ui'
import { useT } from '../../i18n'
import { dateTimeIst, timeIst } from '../../lib/ist'
import { chatLink } from '../help/helpLink'
import { Landmark } from './Directions'
import type { Lost, LostView } from './lost'

/** After an answer, this long without anybody: the number stands there to call. */
const NOBODY_YET_MS = 3 * 60_000
/** The server says "no answer"; when it can't be reached for this long after that moment, the number is shown all the same. */
const UNHEARD_MS = 20_000

const LOOK: Partial<Record<LostView, { icon: LineIconName; round: string; box: string; title: string; act?: string }>> = {
  comingOut: { icon: 'you', round: 'bg-good text-brand-ink', box: 'border-good/50 bg-good/10', title: 'lost.comingOut', act: 'lost.comingOutDo' },
  willCall: { icon: 'phone', round: 'bg-good text-brand-ink', box: 'border-good/50 bg-good/10', title: 'lost.willCall', act: 'lost.willCallDo' },
  noAnswer: { icon: 'clock', round: 'bg-warn text-brand-ink', box: 'border-warn/45 bg-surface', title: 'lost.noAnswer' },
}

const ORANGE = 'inline-flex min-h-12 items-center justify-center rounded-xl bg-action px-5 py-1.5 text-center font-semibold text-action-ink active:bg-action-deep'

/** A time never breaks after its number. */
const whole = (iso: string) => timeIst(iso).replaceAll(' ', '\u00a0')

/**
 * C9. "I can't find the salon": one box, always in the same place, that holds the button and then what came of it. Its least height is
 * the same in every state, so an answer never moves what stands under it.
 */
export function LostCard({ booking: b, lost, now, landmark, phone }: { booking: Booking; lost: Lost; now: number; landmark: string | null | undefined; phone: string | null | undefined }) {
  const t = useT()
  const box = useRef<HTMLElement>(null)
  // What was tapped is gone from the box: the focus stays with it, where the answer comes
  const tapped = useRef(false)
  const { view, busy } = lost
  useEffect(() => {
    if (!tapped.current || busy) return
    tapped.current = false
    box.current?.focus({ preventScroll: true })
  }, [busy, view])
  const c = b.cantFind
  if (!view || !c) return null
  const send = () => {
    tapped.current = true
    lost.send()
  }
  const until = whole(c.sendUntil)
  // "Won't count" is also true where our team took a "missed" away: the salon's silence is said only where there was one
  const silent = !b.salonSaysYes && c.sentAt !== null && c.answeredAt === null
  const kept = <p className="text-sm leading-snug text-muted">{t('lost.keptUntil', { time: until })}</p>
  const number = phone && (
    <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-muted">
      {t('page.phone')} <PhoneText phone={phone} className="text-lg text-ink" />
    </p>
  )
  const call = (words: string) =>
    phone && (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line pt-2.5">
        <p className="min-w-0 flex-1 basis-40 text-sm leading-snug">
          {words} <PhoneText phone={phone} className="block text-lg" />
        </p>
        <CopyButton small text={phoneText(phone).replace(/ /g, '')}>{t('page.copyNumber')}</CopyButton>
      </div>
    )

  let look = 'border-edge/60 bg-surface'
  let inside: ReactNode
  if (view === 'ready') {
    look = 'border-transparent px-0!'
    inside = (
      <>
        <button type="button" onClick={send} aria-busy={busy || undefined} aria-disabled={busy || undefined} className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-brand bg-raised px-3 py-1.5 text-left active:bg-line aria-disabled:opacity-60">
          <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand text-brand-ink">
            <LineIcon name="help" size={24} />
          </span>
          <span className="min-w-0 flex-1 text-[1.0625rem] leading-snug font-semibold break-words">{t('lost.button')}</span>
          <span aria-hidden className="text-xl text-link">
            ›
          </span>
        </button>
        <p className="text-sm leading-snug text-pretty text-muted">{t('lost.under', { time: until })}</p>
      </>
    )
  } else if (view === 'notSent') {
    look = 'border-bad/45 bg-surface'
    inside = (
      <>
        <p role="alert" className="flex items-center gap-2.5 leading-snug font-semibold text-bad">
          <span className="shrink-0">
            <LineIcon name="wifi" />
          </span>
          {lost.problem}
        </p>
        <Button className="w-full" progress={LOADER} busy={busy} onClick={send}>
          {t('lost.sendAgain')}
        </Button>
        {number}
      </>
    )
  } else if (view === 'overWontCount' || view === 'overCounts') {
    inside = (
      <>
        <p role="status" className="leading-snug font-semibold">
          {t(view === 'overCounts' ? 'lost.overCounts' : silent ? 'lost.overProtected' : 'lost.notCounted')}
        </p>
        {view === 'overCounts' && (
          <p className="-my-2 text-sm text-muted">
            {t('lost.somethingWrong')}{' '}
            <Link to={chatLink({ topic: 'BOOKING', booking: b.id, text: t('bookings.missedText', { no: b.bookingNo ?? '', when: dateTimeIst(b.startsAt), salon: b.salonName }) })} className={TEXT_LINK}>
              {t('page.tellUsChat')}
            </Link>
          </p>
        )}
        <Link to={`/salons/${b.salonId}`} className={ORANGE}>
          {t('bookings.bookAnotherTime')}
        </Link>
      </>
    )
  } else if (view === 'waiting') {
    const step = c.state === 'SEEN' ? 2 : 1
    inside = (
      <>
        <div role="status" className="flex items-center gap-3">
          <Round icon={step === 2 ? 'checks' : 'send'} look="bg-raised text-link" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="leading-snug font-semibold">{t(step === 2 ? 'lost.seen' : 'lost.sent')}</p>
            {kept}
          </div>
        </div>
        <span aria-hidden className="grid grid-cols-3 gap-1.5">
          {[1, 2, 3].map((i) => (
            <span key={i} className={`h-1.5 rounded-full ${i <= step ? 'bg-brand' : i === step + 1 ? 'animate-pulse bg-line motion-reduce:animate-none' : 'bg-raised'}`} />
          ))}
        </span>
        {c.noAnswerAt && now > Date.parse(c.noAnswerAt) + UNHEARD_MS
          ? call(t('lost.nobodyYet'))
          : c.noAnswerAt && <p className="text-sm leading-snug text-balance">{t('lost.noAnswerBy', { time: whole(c.noAnswerAt) })}</p>}
        {/* Sent a second time: the way out they were shown stays */}
        {c.canMoveLater && (
          <Link to={`/bookings/${b.id}/move`} className={`${TEXT_LINK} -my-1.5 self-center`}>
            {t('lost.moveLater')}
          </Link>
        )}
      </>
    )
  } else {
    const l = LOOK[view]!
    look = l.box
    const nobody = view !== 'noAnswer' && c.answeredAt !== null && now - Date.parse(c.answeredAt) >= NOBODY_YET_MS
    inside = (
      <>
        <div role="status" className="flex items-center gap-3">
          <Round icon={l.icon} look={l.round} />
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className={`leading-snug font-semibold ${l.act ? 'font-display text-lg' : ''}`}>{t(l.title)}</p>
            {l.act && <p className="leading-snug font-medium">{t(l.act)}</p>}
            {kept}
          </div>
        </div>
        {nobody && call(t(view === 'willCall' ? 'lost.noCallYet' : 'lost.nobodyYet'))}
        {view === 'noAnswer' && (
          <>
            {landmark && <Landmark>{landmark}</Landmark>}
            {number}
            <CopyBoth address={`${b.salonName}, ${b.salonAddress}`} phone={phone} />
            {(c.canMoveLater || b.canMove) && (
              <Link to={`/bookings/${b.id}/move`} className={ORANGE}>
                {t('lost.moveLater')}
              </Link>
            )}
            <p className="-mt-1 text-center text-sm leading-snug text-balance text-muted">{t(c.wontCount ? 'lost.wontCount' : 'lost.willCount')}</p>
            {lost.problem && (
              <p role="alert" className="text-center text-sm font-semibold text-bad">
                {lost.problem}
              </p>
            )}
            {c.canSendAgain && (
              <button type="button" onClick={send} aria-busy={busy || undefined} aria-disabled={busy || undefined} className={`${TEXT_LINK} -my-1.5 self-center aria-disabled:opacity-60`}>
                {t('lost.sendAgain')}
              </button>
            )}
          </>
        )}
      </>
    )
  }
  return (
    <section ref={box} tabIndex={-1} aria-label={t('lost.button')} data-lost={view} className={`flex min-h-36 flex-col justify-center gap-2.5 rounded-2xl border p-3.5 outline-none ${look}`}>
      {inside}
    </section>
  )
}

function Round({ icon, look }: { icon: LineIconName; look: string }) {
  return (
    <span aria-hidden className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${look}`}>
      <LineIcon name={icon} size={26} />
    </span>
  )
}
