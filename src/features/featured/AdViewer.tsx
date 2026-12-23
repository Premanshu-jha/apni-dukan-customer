import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { featuredApi, featuredKeys, useOpenAd, type AdReportReason, type AdView } from '../../api/featured'
import { isApiError, messageOf } from '../../api/errors'
import { LineIcon } from '../../components/LineIcon'
import { Banner, Button, Loading, Sheet } from '../../components/ui'
import { useLanguage, useT } from '../../i18n'
import { fullDate } from '../../lib/ist'
import { DrawFailed, Reason, Watch } from '../cards/CardViewer'
import { Art } from '../cards/Picture'
import { ShareButton } from '../cards/ShareButton'
import { AdPill } from './AdPill'
import { useHiddenAds } from './hidden'
import { adCardInput, adSeen, adWords } from './model'

/** Where a salon's own page is on the web: what "Share" sends with the picture (nothing about her). */
export const salonLink = (salonId: string) => `https://clozest.in/salons/${salonId}`

const half = 'flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-line bg-raised px-2 py-1.5 text-sm font-semibold'
const small = 'min-h-12 px-3 text-sm text-link'

/**
 * The ad is closed: the focus goes to "Undo" if she just hid it, else back to what opened it (also when the list was
 * drawn again meanwhile), else to the "Featured nearby" title.
 */
function focusBack(before: HTMLElement | null, id: string) {
  // Opened again at once (another ad, or React's second mount while developing)
  if (document.querySelector('[aria-labelledby="ad-title"]')) return
  const undo = useHiddenAds.getState().undo ? document.querySelector<HTMLElement>('[data-undo] button') : null
  const back = before && before !== document.body && before.isConnected ? before : null
  ;(undo ?? back ?? document.querySelector<HTMLElement>(`button[data-ad="${CSS.escape(id)}"]`) ?? document.getElementById('featured-title'))?.focus()
}

/**
 * An ad, large, over Home or "See all". `place` is the saved place she is looking near (null: her current location),
 * `from` the ad as the list had it, for the salon's name while it loads or if it can't be read.
 */
export function AdViewer({ id, lat, lng, place, from, onClose }: { id: string; lat: number; lng: number; place: string | null; from?: AdView; onClose: () => void }) {
  const t = useT()
  const lang = useLanguage()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const query = useOpenAd(id, lat, lng)
  const hide = useHiddenAds((s) => s.hide)
  const quieten = useHiddenAds((s) => s.quieten)
  const bookedHere = useHiddenAds((s) => s.booked)
  const [telling, setTelling] = useState(false)
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [tellError, setTellError] = useState<string | null>(null)
  const [drawFailed, setDrawFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLHeadingElement>(null)

  const open = query.data
  const ad = open?.available ? open.ad : null
  const salonId = open?.salon.id ?? from?.salon.id ?? null
  const name = open?.salon.name ?? from?.salon.name ?? ''
  const unknown = query.isError && isApiError(query.error, 'CARD_NOT_FOUND')
  const gone = unknown || open?.available === false
  const failed = (query.isError && !unknown) || drawFailed
  const input = ad ? adCardInput(ad, lang) : null
  // The picture that leaves the app says the day of its prices: it stays in chats after they change
  const shared = input && ad?.pricesOn ? { ...input, note: t('featured.pricesOn', { date: fullDate(ad.pricesOn) }) } : input
  const shown = ad ? ad.id : null
  useEffect(() => {
    if (shown) adSeen(shown, 'OPENED')
  }, [shown])

  const latest = useRef({ onClose, telling })
  useEffect(() => {
    latest.current = { onClose, telling }
  })
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    title.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      // The sheet on top has its own keys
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
      // After the screen under it is drawn again
      window.setTimeout(() => focusBack(before, id))
    }
    // Once for each opened ad (the parent keys it by its id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const again = () => {
    setDrawFailed(false)
    setAttempt((n) => n + 1)
    void query.refetch()
  }
  const see = () => salonId && navigate(`/salons/${salonId}`)
  // "Book" takes her to the services, where booking starts
  const book = () => salonId && navigate(`/salons/${salonId}`, { state: { toServices: true } })

  async function dontShow() {
    if (busy || !salonId) return
    setBusy(true)
    setTellError(null)
    try {
      await featuredApi.hide(salonId)
      hide(salonId, name, id)
      setTelling(false)
      void qc.invalidateQueries({ queryKey: featuredKeys.all })
      onClose()
    } catch (e) {
      setTellError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }

  async function report(reason: AdReportReason) {
    if (busy) return
    setBusy(true)
    setTellError(null)
    try {
      await featuredApi.report(id, reason)
      const goneNow = reason === 'NOT_RIGHT' ? { available: false, ad: null, link: null, phone: null } : {}
      if (open) qc.setQueryData(featuredKeys.one(id), { ...open, ...goneNow, reported: true })
      // Gone for her at once: off Home and "See all" too
      if (reason === 'NOT_RIGHT' && salonId) quieten(salonId)
      if (reason === 'NOT_RIGHT') void qc.invalidateQueries({ queryKey: featuredKeys.all, predicate: (q) => q.queryKey[1] !== 'one' })
      setTelling(false)
      setSent(true)
    } catch (e) {
      setTellError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }

  // What was tapped is gone once it is answered: the heading gets the focus
  useEffect(() => {
    if (sent) title.current?.focus()
  }, [sent])

  const why = place ? t('featured.why', { place }) : t('featured.whyHere')
  const quiet = (
    <div className="flex flex-wrap items-center justify-center gap-x-4">
      {shared && !failed && salonId && <ShareButton card={shared} title={name} text={t('featured.shareText', { salon: name, link: salonLink(salonId) })} quiet />}
      <button type="button" className={small} onClick={() => setTelling(true)}>
        {t('featured.hideOrReport')}
      </button>
    </div>
  )

  let art: ReactNode
  let foot: ReactNode = null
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
          <Button variant="secondary" className="w-full" onClick={see}>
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
      <div className="flex w-[280px] max-w-full flex-col items-center gap-4 rounded-2xl border border-line bg-surface px-6 py-8 text-center">
        {name && (
          <span aria-hidden className="flex h-16 w-16 items-center justify-center rounded-full bg-raised font-display text-4xl font-bold text-link">
            {[...name][0]}
          </span>
        )}
        <p role="status" className="text-lg font-semibold">{t('cards.gone')}</p>
      </div>
    )
    if (salonId && !unknown)
      foot = (
        <Button variant="secondary" className="w-full" onClick={see}>
          {t('cards.seeSalon')}
        </Button>
      )
  } else {
    if (failed)
      art = (
        <div className="flex w-[280px] max-w-full flex-col items-center gap-4 rounded-2xl border border-line bg-surface px-6 py-8 text-center">
          {name && <p className="text-lg font-semibold break-words">{name}</p>}
          <p role="status" className="text-sm text-muted">{t('cards.notLoaded')}</p>
          <Button variant="secondary" busy={query.isFetching} onClick={again}>
            {t('common.retry')}
          </Button>
        </div>
      )
    else if (!input) art = <Loading />
    else
      art = (
        <div
          // Made smaller on a low phone, never cut, so the buttons stay on the screen
          className="overflow-hidden rounded-2xl shadow-[0_18px_50px_rgb(2_8_24/0.9)] ring-1 ring-line/60 [&_[data-card=own]_img]:max-h-[calc(100dvh-24rem)] [&_[data-card=own]_img]:object-contain"
          style={{ width: 'max(150px, min(328px, calc((100dvh - 22rem) * .8)))' }}
        >
          <Art key={attempt} card={input} quiet={false} instead={<DrawFailed onFailed={() => setDrawFailed(true)} />} />
        </div>
      )
    const link = open?.link ?? null
    const call = open?.phone ?? null
    foot = salonId && (
      <>
        <Button className="mb-2 w-full" onClick={book}>
          {t('cards.book')}
        </Button>
        {(link || call) && (
          <div className={`mb-1 grid gap-2 ${link && call ? 'grid-cols-2' : ''}`}>
            {link && <Watch link={link} onTap={() => adSeen(id, 'LINK')} />}
            {call && (
              <a href={`tel:${call}`} onClick={() => adSeen(id, 'CALL')} className={half}>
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
  // His own photo says nothing by itself: his words, or the ready line, under it as on Home
  const under = ad && input && ad.design === 0 ? adWords(ad, lang, t('featured.ourPrices')) : null

  return (
    <div
      ref={box}
      role="dialog"
      aria-modal="true"
      aria-labelledby="ad-title"
      className="fixed inset-0 z-30 mx-auto flex max-w-lg flex-col overflow-y-auto bg-scrim text-ink"
      style={{ backgroundImage: 'radial-gradient(ellipse at 50% 38%, #1c3f7d 0%, transparent 68%)' }}
    >
      <div className="flex items-start px-1">
        <button type="button" aria-label={t('common.close')} onClick={onClose} className="flex h-14 w-12 shrink-0 items-center justify-center rounded-full">
          <LineIcon name="x" size={26} />
        </button>
        <div className="min-w-0 flex-1 py-2 pr-3 leading-tight">
          <h2 id="ad-title" ref={title} tabIndex={-1} className="font-semibold break-words outline-none!">
            <AdPill />
            {name && t('featured.fromSalon', { salon: name })}
          </h2>
          {!gone && !sent && !(salonId && bookedHere.includes(salonId)) && <p className="pt-1 text-sm text-muted">{why}</p>}
        </div>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-2">
        {art}
        {under && !sent && !failed && <p className="max-w-full text-center font-display text-lg font-semibold break-words">{under}</p>}
      </div>
      <div className="px-4 pb-[max(0.5rem,env(safe-area-inset-bottom))]">{foot}</div>
      <Sheet open={telling} title={t('featured.tellTitle')} onClose={() => setTelling(false)}>
        <div className="flex flex-col gap-2">
          <button type="button" disabled={busy} onClick={() => void dontShow()} className="min-h-14 rounded-2xl border border-brand bg-raised px-4 py-2 text-left font-semibold">
            {t('featured.dontShow')}
          </button>
          <p className="pt-2 text-sm text-muted">{t('featured.orWrong')}</p>
          <Reason text={t('cards.notRight')} onClick={() => void report('NOT_RIGHT')} />
          <Reason text={t('featured.notAsShown')} onClick={() => void report('NOT_AS_SHOWN')} />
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
