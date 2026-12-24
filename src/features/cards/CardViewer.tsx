import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { cardKey, cardsApi, useCard, type CardLink, type ReportReason } from '../../api/cards'
import { messageOf } from '../../api/errors'
import { inboxKeys } from '../../api/notifications'
import { useSalonMessages } from '../../api/saved'
import { LineIcon } from '../../components/LineIcon'
import { Banner, Button, Loading, Sheet } from '../../components/ui'
import { useLanguage, useT } from '../../i18n'
import { Art } from './Picture'
import { cardInput, cardWords, outside, SITE_NAME } from './model'
import { DESIGN } from '../../cards'
import { seen } from './seen'
import { ShareButton } from './ShareButton'

const half = 'flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-line bg-raised px-2 py-1.5 text-sm font-semibold'
const small = 'min-h-12 px-2 text-sm text-link'

export function Watch({ link, onTap }: { link: CardLink; onTap: () => void }) {
  const t = useT()
  return (
    <a href={link.url} {...outside()} onClick={onTap} className={half}>
      <span className="text-link">
        <LineIcon name={link.page === 'PAGE' ? 'people' : 'play'} size={20} />
      </span>
      <span className="text-left leading-tight">
        <span className="block text-link">{t(link.page === 'VIDEO' ? 'cards.watchVideo' : link.page === 'POST' ? 'cards.seePost' : 'cards.seePage')}</span>
        <span className="block text-xs font-normal text-muted">{t('cards.opens', { site: SITE_NAME[link.site] ?? new URL(link.url).hostname })}</span>
      </span>
    </a>
  )
}

/** A letter on a panel: stands in when there is no picture to show. */
function Panel({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex w-[280px] max-w-full flex-col items-center gap-4 rounded-2xl border border-line bg-surface px-6 py-8 text-center">
      <span aria-hidden className="flex h-16 w-16 items-center justify-center rounded-full bg-raised font-display text-4xl font-bold text-link">
        {[...name][0]}
      </span>
      {children}
    </div>
  )
}

/**
 * A salon's card, large, over the salon's page. `salon` and `phone` are the page's own, for when the card itself can't
 * be read. `onBook` goes to the salon's page; `onClose` goes back to where they came from.
 */
export function CardViewer({ id, salonId, salon, phone, stopped, onBook, onSee, onClose }: {
  id: string
  salonId: string
  salon: string
  phone: string | null
  stopped: boolean
  onBook: () => void
  onSee: () => void
  onClose: () => void
}) {
  const t = useT()
  const lang = useLanguage()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const query = useCard(id)
  const messages = useSalonMessages()
  const [telling, setTelling] = useState(false)
  const [sent, setSent] = useState(false)
  const [sending, setSending] = useState(false)
  const [tellError, setTellError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [drawFailed, setDrawFailed] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLHeadingElement>(null)

  const card = query.data
  const input = card ? cardInput(card, lang) : null
  const birthday = card?.kind === 'BIRTHDAY'
  const shownId = input && card ? card.id : null
  useEffect(() => {
    if (shownId) seen(shownId, 'OPENED')
  }, [shownId])

  const latest = useRef({ onClose, telling })
  useEffect(() => {
    latest.current = { onClose, telling }
  })
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    title.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      // The "What is wrong?" sheet on top has its own keys
      if (latest.current.telling) return
      if (e.key === 'Escape') latest.current.onClose()
      else if (e.key === 'Tab') {
        const all = Array.from(box.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]') ?? [])
        const first = all[0]
        const last = all.at(-1)
        if (e.shiftKey && (document.activeElement === first || document.activeElement === title.current)) {
          e.preventDefault()
          last?.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first?.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      before?.focus()
    }
  }, [])

  const name = card?.salon.name ?? salon
  const call = birthday ? null : (card ? card.phone : phone)
  const link = birthday ? null : (card?.link ?? null)
  const failed = (query.isError && !card) || drawFailed
  const gone = card != null && !card.available
  // His own picture carries no words: they stand under it, whole, and the title says what the card is for
  const ownPicture = input?.design === DESIGN.own && Boolean(input.photo)
  const under = ownPicture && card ? cardWords(card, lang) : null
  const heading = sent
    ? t('cards.tellUs')
    : birthday
      ? t('cards.happyBirthday')
      : ((!ownPicture && card && cardWords(card, lang)) || t('cards.comeBackTitle'))
  const again = () => {
    setDrawFailed(false)
    setAttempt((n) => n + 1)
    void query.refetch()
  }

  async function report(reason: ReportReason) {
    if (sending) return
    setSending(true)
    setTellError(null)
    try {
      await cardsApi.report(id, reason)
      // "Isn't right to show": the card is gone for her at once, here and in her messages
      const gone = reason === 'NOT_RIGHT' ? { available: false, design: null, line: null, words: null, photoUrl: null, link: null, phone: null } : {}
      qc.setQueryData(cardKey(id), card ? { ...card, ...gone, reported: true } : card)
      if (reason === 'NOT_RIGHT') {
        void qc.invalidateQueries({ queryKey: inboxKeys.all })
        // Nor does she get that salon's ads any more
        void qc.invalidateQueries({ queryKey: ['featured'] })
      }
      setTelling(false)
      setSent(true)
    } catch (e) {
      setTellError(messageOf(e))
    } finally {
      setSending(false)
    }
  }

  const stop = (on: boolean) => {
    if (!messages.isPending) messages.mutate({ id: salonId, on })
  }
  const stoppedHere = messages.isSuccess && !messages.data.on
  // What was tapped is gone once it is answered: the card's title, which now says what is shown, gets the focus
  const shownState = `${sent}${stoppedHere}`
  const lastState = useRef(shownState)
  useEffect(() => {
    if (lastState.current !== shownState) title.current?.focus()
    lastState.current = shownState
  }, [shownState])
  const quiet = (
    <>
      {messages.isError && <Banner tone="bad">{t(messages.variables?.on ? 'saved.startFailed' : 'saved.stopFailed')}</Banner>}
      {stoppedHere ? (
        <div role="status" className="mb-2 flex flex-wrap items-center justify-end gap-x-3 rounded-2xl border border-line bg-raised py-2 pr-2 pl-4">
          <p className="min-w-[13rem] flex-1 py-1 text-sm">{t('cards.stopped', { salon: name })}</p>
          <button type="button" className={`${small} font-semibold`} onClick={() => stop(true)}>
            {t('cards.undo')}
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-center gap-x-1 text-center">
          {!stopped && (
            <button type="button" className={small} onClick={() => stop(false)}>
              {t('cards.stopMessages')}
            </button>
          )}
          <button type="button" className={small} onClick={() => setTelling(true)}>
            {t(card?.reported ? 'cards.tellUsMore' : 'cards.tellUs')}
          </button>
        </div>
      )}
    </>
  )
  const seeSalon = (
    <button type="button" className={`${small} w-full`} onClick={onSee}>
      {t('cards.seeSalon')}
    </button>
  )

  let art: ReactNode
  let foot: ReactNode
  if (sent) {
    art = (
      <div role="status" className="flex w-[300px] max-w-full flex-col items-center gap-4 rounded-2xl border border-line bg-surface px-6 py-10 text-center">
        <span aria-hidden className="flex h-16 w-16 items-center justify-center rounded-full bg-good/15 text-3xl font-bold text-good">
          ✓
        </span>
        <p className="text-lg font-semibold">{t('cards.thanks')}</p>
        <p className="text-muted">{t('cards.thanksText')}</p>
      </div>
    )
    foot = (
      <div className="flex flex-col gap-1">
        {gone ? (
          <Button variant="secondary" className="w-full" onClick={onSee}>
            {t('cards.seeSalon')}
          </Button>
        ) : (
          <Button variant="secondary" className="w-full" onClick={() => setSent(false)}>
            {t('cards.backToCard')}
          </Button>
        )}
        <button type="button" className="min-h-12 font-semibold text-link" onClick={() => navigate('/help/chat')}>
          {t('cards.writeMore')}
        </button>
      </div>
    )
  } else if (gone) {
    art = (
      <Panel name={name}>
        <p role="status" className="text-lg font-semibold">{t('cards.gone')}</p>
        {birthday && <p className="text-muted">{t('cards.stillWishes')}</p>}
      </Panel>
    )
    foot = (
      <>
        <Button variant="secondary" className="w-full" onClick={onSee}>
          {t('cards.seeSalon')}
        </Button>
        {quiet}
      </>
    )
  } else {
    if (failed)
      art = (
        <Panel name={name}>
          <p className="text-lg font-semibold">{name}</p>
          <p role="status" className="text-sm text-muted">{t('cards.notLoaded')}</p>
          <Button variant="secondary" busy={query.isFetching} onClick={again}>
            {t('common.retry')}
          </Button>
        </Panel>
      )
    else if (!input) art = <Loading />
    else
      art = (
        <div
          // A very tall picture of his own is made smaller, never cut, so the buttons stay on the screen
          className={`overflow-hidden rounded-2xl shadow-[0_18px_50px_rgb(2_8_24/0.9)] ring-1 ring-line/60 ${ownPicture ? '[&_img]:max-h-[calc(100dvh-23rem)] [&_img]:w-full [&_img]:object-contain' : ''}`}
          style={{ width: `max(150px, min(328px, calc((100dvh - ${birthday ? '17.5rem' : link ? '25rem' : '21rem'}) * .8)))` }}
        >
          <Art key={attempt} card={input} quiet={false} instead={<DrawFailed onFailed={() => setDrawFailed(true)} />} />
        </div>
      )
    foot = birthday ? (
      stoppedHere ? (
        quiet
      ) : (
        <>
          {input && !failed && <ShareButton card={input} />}
          {seeSalon}
          {quiet}
        </>
      )
    ) : (
      <>
        <Button className="mb-2 w-full" onClick={onBook}>
          {t('cards.book')}
        </Button>
        {(link || call) && (
          <div className={`mb-1 grid gap-2 ${link && call ? 'grid-cols-2' : ''}`}>
            {link && <Watch link={link} onTap={() => seen(id, 'LINK')} />}
            {call && (
              <a href={`tel:${call}`} onClick={() => seen(id, 'CALL')} className={half}>
                <LineIcon name="phone" />
                {t('cards.call')}
              </a>
            )}
          </div>
        )}
        {quiet}
      </>
    )
  }

  return (
    <div
      ref={box}
      role="dialog"
      aria-modal="true"
      aria-labelledby="card-title"
      className="fixed inset-0 z-30 mx-auto flex max-w-lg flex-col overflow-y-auto bg-scrim text-ink"
      style={{ backgroundImage: `radial-gradient(ellipse at 50% 38%, ${birthday ? '#4a2c12' : '#1c3f7d'} 0%, transparent 68%)` }}
    >
      <div className="flex min-h-14 items-center px-1">
        <button type="button" aria-label={t('common.close')} onClick={onClose} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full">
          <LineIcon name="x" size={26} />
        </button>
        <div className="min-w-0 flex-1 py-2 pr-3 leading-tight">
          <h2 id="card-title" ref={title} tabIndex={-1} className="font-semibold break-words outline-none!">{heading}</h2>
          <p className="text-sm text-muted">{t('cards.fromSalon', { salon: name })}</p>
        </div>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-2">
        {art}
        {under && !sent && !failed && <p className="max-w-full text-center font-display text-lg font-semibold break-words">{under}</p>}
      </div>
      <div className="px-4 pb-[max(0.5rem,env(safe-area-inset-bottom))]">{foot}</div>
      <Sheet open={telling} title={t('cards.whatWrong')} onClose={() => setTelling(false)}>
        <div className="flex flex-col gap-2">
          {birthday && (
            <Reason text={t('cards.notBirthday')} hint={t('cards.notBirthdayHint')} onClick={() => navigate('/profile#birthday')} />
          )}
          <Reason text={t('cards.notRight')} onClick={() => void report('NOT_RIGHT')} />
          <Reason text={t('cards.somethingElse')} onClick={() => void report('SOMETHING_ELSE')} />
          {tellError && <Banner tone="bad">{tellError}</Banner>}
          <button type="button" className="min-h-12 font-semibold text-link" onClick={() => setTelling(false)}>
            {t('common.close')}
          </button>
        </div>
      </Sheet>
    </div>
  )
}

/** Stands where the drawing should be and tells the viewer, which then says the picture didn't load. */
export function DrawFailed({ onFailed }: { onFailed: () => void }) {
  useEffect(() => onFailed(), [onFailed])
  return null
}

export function Reason({ text, hint, onClick }: { text: string; hint?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-line bg-raised px-4 py-2 text-left">
      <span>
        <span className="block font-medium">{text}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
      <span aria-hidden className="text-muted">›</span>
    </button>
  )
}
