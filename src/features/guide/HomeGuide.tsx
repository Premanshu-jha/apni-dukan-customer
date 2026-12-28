import { useState } from 'react'
import { Link } from 'react-router'
import { useLastVisit, useUpcomingBookings } from '../../api/bookings'
import { usePlaces } from '../../api/places'
import { Button, Card } from '../../components/ui'
import { useT } from '../../i18n'
import { SalonMessageSwitches } from '../profile/SalonMessageSwitches'
import { BOOKING_RULES } from './rules'
import { TipIcon } from './Hint'
import { useOnce } from './once'

/** Home asks for the bookings at most this often: the same as "Your booking" (one request for both). */
const HOME_STALE_MS = 30_000

/**
 * Whether this person has never booked: nothing upcoming and no past booking at all. Read with the same queries as
 * "Your booking" on Home (same keys, so no extra request); unknown (loading, offline) counts as no.
 */
function useBookingHistory() {
  const upcoming = useUpcomingBookings({ staleTime: HOME_STALE_MS })
  const nothingAhead = upcoming.data?.length === 0
  const last = useLastVisit({ enabled: nothingAhead })
  return {
    /** Both read (or something is coming up): whether they booked is known */
    known: upcoming.data !== undefined && (!nothingAhead || last.data !== undefined),
    neverBooked: nothingAhead && last.data === null,
    lastVisit: nothingAhead ? (last.data ?? null) : null,
  }
}

/** Known to have never booked: the list's "Tap a salon" is for them only. */
export const useNeverBooked = (): boolean => useBookingHistory().neverBooked

/** A tip put away takes the button under the finger with it: the focus goes to the page's title, not back to the top of everything. */
function focusTitle() {
  const title = document.querySelector<HTMLElement>('h1')
  if (!title) return
  title.tabIndex = -1
  title.focus({ preventScroll: true })
}

function StepIcon({ kind }: { kind: 'services' | 'time' | 'code' }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {kind === 'services' && (
        <>
          <rect x="3.5" y="4" width="5" height="5" rx="1" />
          <path d="m4.8 6.6 1.1 1.1 1.8-2" />
          <path d="M11.5 6.5h9" />
          <rect x="3.5" y="14" width="5" height="5" rx="1" />
          <path d="M11.5 16.5h9" />
        </>
      )}
      {kind === 'time' && (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7.5V12l3 2" />
        </>
      )}
      {kind === 'code' && (
        <>
          <rect x="3" y="6" width="18" height="12" rx="2" />
          <path d="M7 12h.01M10.3 12h.01M13.6 12h.01M17 12h.01" strokeWidth="2.6" />
        </>
      )}
    </svg>
  )
}

/** Whether Home shows How booking works now: never booked, and not dismissed by this account. */
function useHowItWorksShown(): { known: boolean; shown: boolean; dismiss: () => void } {
  const { known, neverBooked } = useBookingHistory()
  const [notDismissed, dismiss] = useOnce('howItWorks')
  return {
    known,
    shown: neverBooked && notDismissed,
    dismiss: () => {
      dismiss()
      focusTitle()
    },
  }
}

/**
 * On Home for someone who has never booked: one line, "How booking works ›", so the search box and the salons stay
 * on a small phone's first screen. Tapped, it opens: how booking works in three pictures (tick services, pick a time,
 * show your code and pay at the salon) and the one rule worth knowing first. "Got it" (on the line, or opened) hides
 * it for this account; it also goes by itself once they have booked.
 */
export function HowItWorks() {
  const t = useT()
  const { shown, dismiss } = useHowItWorksShown()
  const [open, setOpen] = useState(false)
  if (!shown) return null
  const steps = [
    { kind: 'services' as const, text: t('guide.stepServices') },
    { kind: 'time' as const, text: t('guide.stepTime') },
    { kind: 'code' as const, text: t('guide.stepCode') },
  ]
  return (
    <section aria-labelledby="how-it-works">
      <Card className={`flex flex-col gap-3 ${open ? '' : 'py-0 pr-1'}`}>
        <div className="flex items-center justify-between gap-2">
          <h2 id="how-it-works" className={`min-w-0 font-semibold ${open ? 'font-display text-lg' : ''}`}>
            <button
              type="button"
              aria-expanded={open}
              aria-controls={open ? 'how-it-works-steps' : undefined}
              onClick={() => setOpen(!open)}
              className="flex min-h-12 items-center gap-2 text-left text-link"
            >
              <TipIcon />
              <span>{t('guide.howItWorksTitle')}</span>
              <span aria-hidden className={`transition ${open ? 'rotate-90' : ''}`}>
                ›
              </span>
            </button>
          </h2>
          {!open && (
            <button type="button" onClick={dismiss} className="min-h-12 shrink-0 rounded-lg px-3 text-sm font-semibold text-muted hover:bg-raised hover:text-ink">
              {t('guide.gotIt')}
            </button>
          )}
        </div>
        {open && (
          <div id="how-it-works-steps" className="flex flex-col gap-3">
            <ol className="grid grid-cols-3 gap-2">
              {steps.map((s, i) => (
                <li key={s.kind} className="flex flex-col items-center gap-1.5 rounded-xl bg-raised px-1.5 py-3 text-center text-sm">
                  <span className="text-link">
                    <StepIcon kind={s.kind} />
                  </span>
                  <span>
                    <span className="font-semibold">{i + 1}. </span>
                    {s.text}
                  </span>
                </li>
              ))}
            </ol>
            <p className="text-sm text-muted">
              <RulesText />
            </p>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <Link to="/help" className="inline-flex min-h-12 items-center text-sm text-link underline">
                {t('guide.moreAnswers')}
              </Link>
              <Button variant="secondary" onClick={dismiss}>
                {t('guide.gotIt')}
              </Button>
            </div>
          </div>
        )}
      </Card>
    </section>
  )
}

/** The booking rules in one line, with the backend's real numbers. */
function RulesText() {
  const t = useT()
  return <>{t('guide.rulesLine', BOOKING_RULES)}</>
}

/**
 * After a finished visit, once: one line, "Want a reminder for next time?", so that "Book now" stays on the first screen. Tapped, it
 * opens the two salon messages most people want (time to come back, a salon's offer) with their switches (the same as in Profile, read
 * only then). Both are on unless switched off; "Got it", on the line or opened, puts it away.
 */
export function VisitTip() {
  const t = useT()
  const [shown, putAway] = useOnce('visitTip')
  const dismiss = () => {
    putAway()
    focusTitle()
  }
  const [open, setOpen] = useState(false)
  if (!shown) return null
  return (
    <section aria-labelledby="visit-tip">
      <Card className={`flex flex-col gap-3 ${open ? '' : 'py-0 pr-1 pl-3'}`}>
        <div className="flex items-center justify-between gap-2">
          <h2 id="visit-tip" className="min-w-0 font-semibold">
            <button
              type="button"
              aria-expanded={open}
              aria-controls={open ? 'visit-tip-switches' : undefined}
              onClick={() => setOpen(!open)}
              className={`flex min-h-12 items-center gap-2 py-1 text-left leading-snug text-link ${open ? '' : 'text-sm'}`}
            >
              <TipIcon />
              <span>{t('guide.visitTipTitle')}</span>
              <span aria-hidden className={`transition ${open ? 'rotate-90' : ''}`}>
                ›
              </span>
            </button>
          </h2>
          {!open && (
            <button type="button" onClick={dismiss} className="min-h-12 shrink-0 rounded-lg px-2.5 text-sm font-semibold text-muted hover:bg-raised hover:text-ink">
              {t('guide.gotIt')}
            </button>
          )}
        </div>
        {open && (
          <div id="visit-tip-switches" className="flex flex-col gap-3">
            <p className="text-sm text-muted">{t('guide.visitTipBody')}</p>
            <SalonMessageSwitches />
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <Link to="/profile#messages" className="inline-flex min-h-12 items-center text-sm text-link underline">
                {t('guide.visitTipProfile')}
              </Link>
              <Button variant="secondary" onClick={dismiss}>
                {t('guide.gotIt')}
              </Button>
            </div>
          </div>
        )}
      </Card>
    </section>
  )
}

/** On Home: the visit tip, when the latest booking is a finished visit (and nothing is coming up). */
export function HomeVisitTip() {
  const { lastVisit } = useBookingHistory()
  if (lastVisit?.status !== 'COMPLETED') return null
  return <VisitTip />
}

/**
 * Under Home's location bar, while salons are found near the phone's GPS point and nothing is saved yet: once, "At
 * home right now?" with "Save as Home", which opens a new Home place already taking the phone's location (the
 * address filled from it), so the Home chip is there next time. "Not now" hides it for this account. Uses Home's own
 * list of places (no extra request). Not while How booking works is on Home (one tip at a time, so the search box and
 * the salons stay on a small phone's first screen); nor before it is known whether that shows; nor while a booking is ahead.
 */
export function SaveHomeOffer() {
  const t = useT()
  const places = usePlaces()
  const [shown, dismiss] = useOnce('saveHome')
  const howItWorks = useHowItWorksShown()
  const ahead = useUpcomingBookings({ staleTime: HOME_STALE_MS }).data?.length ?? 0
  // Nothing saved yet (with any place saved, the chips' "＋ Add Home" asks the same: one ask at a time)
  if (!shown || !places.data || places.data.length > 0 || !howItWorks.known || howItWorks.shown || ahead > 0) {
    return null
  }
  return (
    <section aria-labelledby="save-home" className="flex flex-col gap-2 rounded-xl border border-brand/40 bg-brand/10 px-3 py-3">
      <div className="flex items-start gap-2">
        <span className="mt-0.5 text-link">
          <TipIcon />
        </span>
        <div className="min-w-0">
          <h2 id="save-home" className="font-semibold">
            {t('guide.saveHomeTitle')}
          </h2>
          <p className="text-sm text-muted">{t('guide.saveHomeBody')}</p>
        </div>
      </div>
      <div className="flex items-center justify-end gap-2">
        <button type="button" onClick={dismiss} className="min-h-12 rounded-lg px-3 text-sm font-semibold text-muted hover:bg-raised hover:text-ink">
          {t('guide.notNow')}
        </button>
        <Link
          to="/places/new"
          state={{ kind: 'HOME', useGps: true }}
          className="inline-flex min-h-12 items-center rounded-xl border border-edge bg-transparent px-4 text-sm font-semibold text-link hover:bg-raised"
        >
          {t('guide.saveHomeButton')}
        </Link>
      </div>
    </section>
  )
}
