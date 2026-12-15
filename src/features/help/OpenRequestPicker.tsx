import { useEffect, useRef, useState } from 'react'
import type { MyRequest } from '../../api/types'
import { Banner } from '../../components/ui'
import { dateTimeIst } from '../../lib/ist'
import { useT } from '../../i18n'
import { StatusPill } from './MyRequests'
import { OPEN_SHOWN, openRequests, type Mode, type Target } from './openRequests'

/** Where a request came from, when it isn't this app: a small label on its card (it is never chosen for them). */
const SOURCE_KEYS: Record<NonNullable<MyRequest['source']>, string> = {
  CUSTOMER: 'help.sourceCustomer',
  PARTNER: 'help.sourcePartner',
  WHATSAPP: 'help.sourceWhatsApp',
  EMAIL: 'help.sourceEmail',
  EMAIL_MANUAL: 'help.sourceByHand',
}

/**
 * Above "Write to us" while requests are open: each open request as a big card (number, status, subject, when it was
 * sent; where it came from when not this app) and "It's about something else" as one more card of the same size. One
 * open request of this app, recent and not linked to another screen, is chosen already; otherwise the person taps one.
 * Radio buttons inside the cards: one choice, read out as such, Tab/arrow keys work.
 */
export function OpenRequestPicker({
  list,
  mode,
  app,
  onChoose,
  onDiscard,
}: {
  list: MyRequest[]
  mode: Mode
  app: 'CUSTOMER' | 'PARTNER'
  onChoose: (to: Target) => void
  /**
   * The request closed (or went) while they wrote: "Not needed? Discard" clears what they typed here (words, subject
   * and files of this unsent draft) after one confirm. Shown only when there is something to discard; it never
   * touches a message already sent.
   */
  onDiscard?: () => void
}) {
  const t = useT()
  const open = openRequests(list)
  const chosenId = mode.kind === 'add' ? mode.request.id : null
  const chosenNew = mode.kind === 'new'
  // A chosen one further down is never hidden behind "Show more"
  const [all, setAll] = useState(() => open.findIndex((r) => r.id === chosenId) >= OPEN_SHOWN)
  const shown = all ? open : open.slice(0, OPEN_SHOWN)
  const more = open.length - shown.length
  /** "Discard what you wrote?" is showing (one confirm before anything is cleared). */
  const [asking, setAsking] = useState(false)
  /** Discarded: the warning no longer says what they wrote is kept. */
  const [discarded, setDiscarded] = useState(false)
  const question = useRef<HTMLParagraphElement>(null)
  const discardLink = useRef<HTMLButtonElement>(null)
  /** Closing the confirm without discarding gives the focus back to "Not needed? Discard". */
  const backToLink = useRef(false)
  useEffect(() => {
    if (asking) question.current?.focus()   // read out at once; Keep it / Discard are next with Tab
    else if (backToLink.current) {
      backToLink.current = false
      discardLink.current?.focus()
    }
  }, [asking])
  const keepIt = () => {
    backToLink.current = true
    setAsking(false)
  }
  if (open.length === 0 && mode.kind !== 'new') return null

  return (
    <div className="flex flex-col gap-3">
      {mode.kind === 'new' && mode.fellBack && (
        // Brought into view and focused when it appears (NeedHelp): it explains why the form changed
        <div id="help-fellback" tabIndex={-1} className="outline-none">
          <Banner tone="warn">
            {t(
              `${mode.fellBack.why === 'closed' ? 'help.openClosedNow' : 'help.openGone'}${discarded ? 'Discarded' : ''}`,
              { number: mode.fellBack.number },
            )}
          </Banner>
        </div>
      )}
      {mode.kind === 'new' && mode.fellBack && onDiscard && (
        // Just after the warning (not inside it, so the warning alone is read out): the next stop with Tab
        <div className="-mt-2">
          {!asking && (
            <button ref={discardLink} type="button" onClick={() => setAsking(true)} className="inline-flex min-h-11 items-center text-sm text-link underline">
              {t('help.discardDraft')}
            </button>
          )}
          {asking && (
            <div
              className="mt-2 flex flex-col gap-2 rounded-xl border border-line bg-surface p-3"
              role="group"
              aria-labelledby="help-discard-q"
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault()
                  keepIt()
                }
              }}
            >
              <p id="help-discard-q" ref={question} tabIndex={-1} className="text-sm outline-none">
                {t('help.discardConfirm')}
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={keepIt} className="min-h-11 rounded-xl border border-line px-4 text-sm font-medium">
                  {t('help.discardKeep')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAsking(false)
                    setDiscarded(true)
                    onDiscard()
                  }}
                  className="min-h-11 rounded-xl border border-bad px-4 text-sm font-medium text-bad"
                >
                  {t('help.discardYes')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {open.length > 0 && (
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 font-display text-lg font-semibold">
            {t('help.openTitle', { count: open.length })}
          </legend>
          <p className="-mt-1 text-sm text-muted">{t(mode.kind === 'add' && open.length === 1 ? 'help.openAddHint' : 'help.openPickHint')}</p>
          {shown.map((r) => (
            <Choice key={r.id} checked={chosenId === r.id} onChange={() => onChoose({ id: r.id, number: r.number, subject: r.subject })}>
              <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <span className="text-sm font-semibold">{r.number}</span>
                <StatusPill status={r.status} />
              </span>
              <span className="font-medium [overflow-wrap:anywhere]">{r.subject || t('help.yourQuestion')}</span>
              {r.source && r.source !== app && <span className="text-sm text-link">{t(SOURCE_KEYS[r.source])}</span>}
              <span className="text-sm text-muted">{t('help.openSent', { when: dateTimeIst(r.createdAt) })}</span>
            </Choice>
          ))}
          {more > 0 && (
            <button
              type="button"
              className="min-h-11 self-start text-sm text-link underline"
              onClick={() => {
                setAll(true)
                // The first card that wasn't there gets the focus (keyboard and screen readers go on from it)
                requestAnimationFrame(() => document.querySelectorAll<HTMLInputElement>('input[name="help-to"]')[OPEN_SHOWN]?.focus())
              }}
            >
              {t('help.openShowMore', { count: more })}
            </button>
          )}
          <Choice checked={chosenNew} onChange={() => onChoose('new')}>
            <span className="font-semibold">{t('help.somethingElse')}</span>
            <span className="text-sm text-muted">{t('help.somethingElseHint')}</span>
          </Choice>
        </fieldset>
      )}
    </div>
  )
}

function Choice({ checked, onChange, children }: { checked: boolean; onChange: () => void; children: React.ReactNode }) {
  return (
    <label
      className={`relative flex min-h-16 cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand ${
        checked ? 'border-brand bg-brand/10' : 'border-line bg-surface hover:bg-raised'
      }`}
    >
      {/* Invisible over the whole card: a tap anywhere on it is a tap on the choice itself */}
      <input type="radio" name="help-to" checked={checked} onChange={onChange} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      <span
        aria-hidden
        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${checked ? 'border-brand' : 'border-muted'}`}
      >
        {checked && <span className="h-3 w-3 rounded-full bg-brand" />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">{children}</span>
    </label>
  )
}
