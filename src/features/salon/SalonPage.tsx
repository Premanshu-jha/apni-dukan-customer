import { useEffect, useRef, useState } from 'react'
import type { Offer, OfferPrice } from '../../api/types'
import { isCut, LowestLine } from './price'
import { AboutSalon } from './AboutSalon'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { messageOf, salonReadMessage } from '../../api/errors'
import { useSalon, useSalonServices, useSetOfferMessages } from '../../api/salons'
import { LineIcon } from '../../components/LineIcon'
import { CopyBoth, Note, PhoneText } from '../../components/look'
import { RollingAmount } from '../../components/motion/RollingAmount'
import { atFullSize } from '../../components/motion/stepBack'
import { ROLL_MS } from '../../components/movements'
import { Banner, Button, Card, ErrorState, Page, Switch } from '../../components/ui'
import { clock12, dateTimeIst, dayLabel, timeIst, weekdayName } from '../../lib/ist'
import { goodOn } from '../../lib/loyaltyDay'
import { offerWhen, wholeDate, weekdayOf } from '../../lib/salonCard'
import { useNow } from '../../lib/useNow'
import { useOnline } from '../../lib/useOnline'
import { duration, rupees } from '../../lib/money'
import { MAX_SERVICES, useDraft } from '../../store/bookingDraft'
import { ServiceCircle, ServicePrice, ServiceText } from '../../components/ServiceRow'
import { useGrowingPhoto } from './growing'
import { OurWork } from './OurWork'
import { SalonActions, SalonFacts } from './SalonFacts'
import { MessageCardTop, PhotoBlock, photosOf } from './PhotoBlock'
import { PhotoViewer } from './PhotoViewer'
import { BarberPhoto } from './BarberPicker'
import { SalonSays } from './SalonSays'
import { WhoWorks } from './WhoWorks'
import { WomenStaff } from './WomenStaff'
import { useT } from '../../i18n'
import { personOf, samePerson } from '../../lib/askedFor'
import { serviceName } from '../../lib/serviceName'
import { serviceRowLook } from '../../lib/serviceRowLook'
import { isApiError } from '../../api/errors'
import { GoneSalon } from '../saved/GoneSalon'
import { SaveFooter, useSalonSave } from '../saved/saving'
import { StopMessages } from '../saved/StopMessages'
import { cameThroughSignIn } from '../auth/flow'
import { useAtBookingLimit, useServicesLastHere } from '../../api/bookings'
import { TwoAlready } from './TwoAlready'
import { daysShown } from '../../api/salons'
import { todayIst, addDays, dateOfIst } from '../../lib/ist'
import { dayParam, type LinkDayState } from '../../lib/linkDay'
import { useCard } from '../../api/cards'
import { CardViewer } from '../cards/CardViewer'
import { Art } from '../cards/Picture'
import { cardInput } from '../cards/model'
import { DESIGN } from '../../cards'
import { useShown } from '../cards/seen'
import { useLanguage } from '../../i18n'
import { onServerClock } from '../../lib/serverClock'

/** "~~₹200~~ ₹160 on 29 Dec, 10 to 12": the crossed-out lowest stands right before the price, wherever the language puts it. */
function DatedPrice({ price, when, quiet }: { price: OfferPrice; when: string; quiet: boolean }) {
  const t = useT()
  const now = rupees(price.offerPricePaise, price.priceIsFrom)
  const [before, after = ''] = t('salon.priceOn', { when, price: '\u0000' }).split('\u0000')
  const was = isCut(price) ? rupees(price.lowestPricePaise, price.lowestPriceIsFrom) : null
  return (
    <span className="block text-sm text-muted">
      {before}
      {was ? (
        <>
          {/* The two prices stay together: the line breaks before them, not between them */}
          <span aria-hidden className="inline-block">
            <s>{was}</s> <span className={`font-bold ${quiet ? '' : 'text-accent'}`}>{now}</span>
          </span>
          <span className="sr-only">{t('salon.wasNow', { was, now })}</span>
        </>
      ) : (
        now
      )}
      {after}
    </span>
  )
}

/** A price list longer than this starts with its first services and "See all 33 services". */
const ONE_LIST = 7
const FIRST_SERVICES = 6

/** Brings the services to the screen, and the focus with them. */
function toServicesNow() {
  const title = document.getElementById('services-title')
  title?.focus({ preventScroll: true })
  // Asked in a sheet that is just closing ("Book with Ravi")
  atFullSize(() => title?.scrollIntoView?.({ block: 'start' }))
}

/** Whether the first prices are on the screen, above the footer. Looked at again when a part above comes later, or the text grows. */
function usePricesInSight(ready: boolean) {
  const list = useRef<HTMLUListElement>(null)
  const [inSight, setInSight] = useState(true)
  useEffect(() => {
    if (!ready) return
    const look = () => {
      const box = list.current?.getBoundingClientRect()
      if (!box) return
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
      setInSight(box.top < window.innerHeight - 7 * rem && box.bottom > 120)
    }
    look()
    window.addEventListener('scroll', look, { passive: true })
    window.addEventListener('resize', look)
    const grown = typeof ResizeObserver === 'function' ? new ResizeObserver(look) : null
    grown?.observe(document.body)
    if (list.current) grown?.observe(list.current)
    return () => {
      grown?.disconnect()
      window.removeEventListener('scroll', look)
      window.removeEventListener('resize', look)
    }
  }, [ready])
  return { list, inSight }
}

export function SalonPage() {
  const t = useT()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const salon = useSalon(id)
  const services = useSalonServices(id)
  const { draft, open, toggleService, pickBarber } = useDraft()
  // The total's digits roll only for a tick or untick made here, never when a price was read again
  const [turn, setTurn] = useState(0)
  const toggleHere = (service: string) => {
    toggleService(service)
    setTurn((n) => n + 1)
  }
  // Open or closed, the pause and today's offers follow the clock while the page is open
  const now = useNow()
  const [params, setParams] = useSearchParams()
  const again = params.get('services')
  const againBarber = params.get('barber')
  const againState = useLocation().state as { barberName?: string; woman?: boolean; person?: number } | null
  const againName = againState?.barberName ?? ''
  const againWoman = againState?.woman === true
  const againPerson = againState?.person
  const arrived = useLocation().state as { fromMessage?: boolean } | null
  const hereState = useRef(arrived)
  useEffect(() => {
    hereState.current = arrived
  }, [arrived])
  const offerLink = params.get('offer')
  const offerMessages = useSetOfferMessages(id)
  // The offer the page was opened for (the link's part goes once used); ended since the message: said, not nothing
  const [linkedOffer] = useState(() => params.get('offer'))

  useEffect(() => {
    open(id)
  }, [id, open])

  // A "free times" link (?day=): straight on to Pick a time, on that day, with what they had here last time (else the
  // first service). The salon's page stays underneath for Back. Not taking bookings, or no services: the page stays
  const asked = dayParam(params.get('day'))
  const lastHere = useServicesLastHere(id, asked !== null)
  const here = useLocation()
  const [joined] = useState(() => (here.state as { joined?: boolean } | null)?.joined === true || cameThroughSignIn(here.pathname + here.search))
  const sent = useRef(false)
  const toTimes = asked !== null && !salon.data?.notTakingBookings && !(services.data && services.data.length === 0)
  useEffect(() => {
    if (sent.current || asked === null || !salon.data || !services.data || lastHere.isPending) return
    sent.current = true
    const bare = { pathname: here.pathname }
    if (!toTimes) {
      navigate(bare, { replace: true })
      return
    }
    const offered = new Set(services.data.map((x) => x.id))
    const last = (lastHere.data ?? []).filter((x) => offered.has(x))
    useDraft.getState().pickOnly(id, last.length ? last : [services.data[0].id])
    const final = addDays(todayIst(), daysShown(salon.data.maxDaysAhead) - 1)
    useDraft.getState().pickDate(asked >= todayIst() && asked <= final ? asked : todayIst())
    navigate(bare, { replace: true })
    navigate(`/salons/${id}/book`, { state: { linkDay: { asked, joined } satisfies LinkDayState } })
  }, [asked, toTimes, salon.data, services.data, lastHere.isPending, lastHere.data, id, here.pathname, joined, navigate])
  // A ?day= that isn't a date is dropped
  useEffect(() => {
    if (params.has('day') && asked === null) navigate({ pathname: here.pathname }, { replace: true })
  }, [params, asked, here.pathname, navigate])

  // "Book again" (the come-back message): those services picked, once the salon's list says which it still offers;
  // then the link's part goes, so a reload or Back doesn't pick them again over the person's own changes
  useEffect(() => {
    if (!again || !services.data) return
    const offered = new Set(services.data.map((x) => x.id))
    const picked = again.split(',').filter((x) => offered.has(x))
    // None still offered: keep whatever the person had picked here. The barber asked for then comes along; Pick a time
    // shows him chosen, or says he can't be booked here any more
    if (picked.length > 0) useDraft.getState().pickOnly(id, picked, againBarber ? { id: againBarber, name: againName, services: picked, ...(againWoman ? { woman: true } : {}), ...personOf({ id: againBarber, person: againPerson }) } : null)
    // The card of the same message stays in the address
    setParams((p) => { p.delete('services'); p.delete('barber'); return p }, { replace: true, state: hereState.current })
  }, [again, againBarber, againName, againWoman, againPerson, id, services.data, setParams])

  // An offer message: the services it covers picked (those still offered; one for every service picks nothing),
  // then the link's part goes, as above
  useEffect(() => {
    if (!offerLink || !services.data || !salon.data) return
    const offer = salon.data.offers?.find((o) => o.id === offerLink)
    const offered = new Set(services.data.map((x) => x.id))
    const picked = offer && !offer.allServices ? offer.serviceIds.filter((x) => offered.has(x)) : []
    if (picked.length > 0) useDraft.getState().pickOnly(id, picked)
    setParams((p) => { p.delete('offer'); return p }, { replace: true, state: hereState.current })
  }, [offerLink, id, salon.data, services.data, setParams])

  // A service the salon has since removed can't be seen or unticked: drop it from the saved draft
  const known = services.data
  useEffect(() => {
    if (known) useDraft.getState().keepOnly(id, known.map((x) => x.id))
  }, [id, known])

  // The photos: front first, then the inside ones. A large one is `?photo=N` (1 based) and pushes a history entry, so
  // Back closes the photo and not the salon; closing with the X goes back that entry
  const photos = salon.data ? photosOf(salon.data) : []
  const photoParam = Number(params.get('photo'))
  const viewing = Number.isInteger(photoParam) && photoParam >= 1 && photoParam <= photos.length ? photoParam - 1 : null
  const location = useLocation()
  // A message's link ends with ?card=: that salon's card, first among the photos; &view=1 shows it large
  const cardId = params.get('card')
  const cardRead = useCard(cardId)
  const card = cardRead.data && cardRead.data.salon.id === id ? cardRead.data : null
  const lang = useLanguage()
  const drawn = card ? cardInput(card, lang) : null
  const slide = useRef<HTMLSpanElement>(null)
  useShown(slide, drawn && salon.data && services.data ? card!.id : null)
  const viewingCard = cardId !== null && params.get('view') === '1' && (cardRead.data === undefined || card !== null)
  const openCard = () =>
    setParams((p) => { p.set('view', '1'); return p }, { state: { ...(location.state as object | null), cardOpened: true } })
  const viewState = location.state as { cardOpened?: boolean; fromMessage?: boolean; wish?: boolean } | null
  const toSalon = () => {
    if (viewState?.cardOpened) navigate(-1)
    else setParams((p) => { p.delete('view'); return p }, { replace: true, state: location.state })
  }
  // A wish, or a card that can't be shown any more, opens large by itself; its Close goes back to the messages
  const opensAlone = card !== null && (card.kind === 'BIRTHDAY' || !card.available)
  const openedAlone = useRef<string | null>(null)
  useEffect(() => {
    if (!opensAlone || again || offerLink || openedAlone.current === card!.id) return
    openedAlone.current = card!.id
    setParams((p) => { p.set('view', '1'); return p }, { replace: true, state: { ...(location.state as object | null), wish: true } })
  }, [opensAlone, again, offerLink, card, setParams, location.state])
  const closeCard = () => {
    if (viewState?.wish && viewState.fromMessage) navigate(-1)
    else toSalon()
  }
  // "Book" on the large card: the card closes and the services, where booking starts, come to the screen
  const [toServices, setToServices] = useState(0)
  useEffect(() => {
    if (!toServices || viewingCard) return
    const wait = window.setTimeout(toServicesNow, 50)
    return () => window.clearTimeout(wait)
  }, [toServices, viewingCard])
  const ready = salon.data !== undefined && services.data !== undefined
  const { list, inSight } = usePricesInSight(ready)
  // Found by a service: that one stands first, not ticked
  const searched = (location.state as { searched?: string } | null)?.searched
  const [allServices, setAllServices] = useState(false)
  // "See all" goes with its tap: the focus is then on the first service it brought
  const firstNew = useRef<string | null>(null)
  useEffect(() => {
    if (!allServices || !firstNew.current) return
    document.getElementById(`service-${firstNew.current}`)?.focus()
    firstNew.current = null
  }, [allServices])
  const online = useOnline()
  const atLimit = useAtBookingLimit()
  const save = useSalonSave(id, salon.data?.saved)
  const waiting = salon.isPending || services.isPending || (toTimes && !salon.isError && !services.isError)
  const unread = (salon.isError && !salon.data) || (services.isError && !services.data)
  const { tooSoon } = useGrowingPhoto(id, { ready: !waiting && !unread, failed: !waiting && unread })
  const openPhoto = (i: number) =>
    !tooSoon() && setParams((p) => { p.set('photo', String(i + 1)); return p }, { state: { ...(location.state as object | null), photoOpened: true } })
  const closePhoto = () => {
    if ((location.state as { photoOpened?: boolean } | null)?.photoOpened) navigate(-1)
    else setParams((p) => { p.delete('photo'); return p }, { replace: true })
  }

  if (salon.isPending || services.isPending || waiting) return <Page back="/" title={t('home.categorySalon')} tight shapes={<GreySalon />}>{null}</Page>
  // Only when there is nothing to show: a failed refresh (a 429 on coming back to the app) keeps the page
  if ((salon.isError && !salon.data) || (services.isError && !services.data)) {
    const failed = (
      <Page back="/" title={salon.data?.name ?? t('home.categorySalon')}>
        <ErrorState
          message={salonReadMessage(salon.error ?? services.error)}
          onRetry={() => {
            void salon.refetch()
            void services.refetch()
          }}
        />
      </Page>
    )
    return isApiError(salon.error, 'SALON_NOT_FOUND') ? <GoneSalon id={id}>{failed}</GoneSalon> : failed
  }

  // While its messages are stopped there is no offer switch: "Start again" stands for it
  // The server says whether to offer the stop; an older one doesn't: then a completed visit (the offer switch) does
  const state = salon.data.salonMessages
  const stopped = state === undefined ? salon.data.messagesStopped : state === 'STOPPED'
  const s = stopped ? { ...salon.data, offerMessages: null } : salon.data
  const picked = draft?.salonId === id ? draft.serviceIds : []
  // Somebody else on that profile by now: not said here under the old name; Pick a time says it
  const chosenBefore = draft?.salonId === id ? (draft.barber ?? null) : null
  const withWhom = chosenBefore && s.people?.some((p) => p.id === chosenBefore.id && !samePerson(p, chosenBefore)) ? null : chosenBefore
  const chosen = services.data.filter((x) => picked.includes(x.id))
  const minutes = chosen.reduce((sum, x) => sum + x.durationMinutes, 0)
  // With the chosen services' offer prices (only one offer's together, so the sum can really be had): "from", as an
  // offer is only for its days and hours
  const offerIds = new Set(chosen.flatMap((x) => (x.offerPrice && x.offerPrice.offerPricePaise < x.pricePaise ? [x.offerPrice.offerId] : [])))
  const offered = offerIds.size === 1
  const paise = chosen.reduce(
    (sum, x) => sum + (offered && x.offerPrice && offerIds.has(x.offerPrice.offerId) ? Math.min(x.pricePaise, x.offerPrice.offerPricePaise) : x.pricePaise),
    0,
  )
  const isFrom = offered || chosen.some((x) => x.priceIsFrom)
  const paused = s.pausedUntil !== null && Date.parse(s.pausedUntil) > now
  const off = s.notTakingBookings === true
  // The one searched for first, then what the salon is known for, then its own order
  const firstIds = (s.knownFor ?? []).map((k) => k.serviceId)
  const place = (x: { id: string; name: string }) => (x.name === searched ? -1 : firstIds.includes(x.id) ? firstIds.indexOf(x.id) : firstIds.length)
  const sorted = [...services.data].sort((x, y) => place(x) - place(y))
  // The first ones, and any ticked further down: a tick is never out of sight
  const shown = allServices || sorted.length <= ONE_LIST ? sorted : sorted.filter((x, i) => i < FIRST_SERVICES || picked.includes(x.id))
  const blocked = off || paused
  const address = [s.addressLine, s.area, `${s.city} ${s.pincode}`].filter(Boolean).join(', ')
  const today = todayIst(new Date(now))
  const rewardDay = s.myReward?.lastDay
  const rewardStuck = Boolean(rewardDay) && (off || (paused && dateOfIst(s.pausedUntil!) > rewardDay!))
  const names = new Map(services.data.map((x) => [x.id, serviceName(x.name)]))
  // An older backend's offers carry no prices: nothing is said about them (never a "% off" the app can't stand behind)
  // "Offers" lists only the services really cheaper; the rest of each offer's prices stand under "Different price"
  const offers = (s.offers ?? []).filter((o) => o.prices?.length)
  const part = (lower: boolean) =>
    offers.map((o) => ({ o, prices: o.prices!.filter((p) => p.lower === lower) })).filter((x) => x.prices.length > 0)
  const cheaper = part(true)
  const other = part(false)
  const offerCard = ({ o, prices }: { o: Offer; prices: OfferPrice[] }, lower: boolean) => {
    const lines = prices.map((p) => `${names.get(p.serviceId) ?? ''} ${rupees(p.offerPricePaise, p.priceIsFrom)}`.trim())
    const more = lines.length - 3
    const words = [...lines.slice(0, 3), ...(more > 0 ? [t('misc.servicesMore', { count: more })] : [])].join(', ')
    const isToday = o.startsOn <= today && today <= o.endsOn
    // One service, running today: one line, as on the card
    if (lower && isToday && prices.length === 1) {
      const said = { service: names.get(prices[0].serviceId) ?? '', price: rupees(prices[0].offerPricePaise, prices[0].priceIsFrom) }
      return (
        <p key={o.id} className="rounded-xl border border-l-4 border-accent/45 border-l-accent bg-surface px-3 py-1.5 text-sm leading-snug font-semibold text-accent">
          {o.from && o.until ? t('list.offerToday', { ...said, from: clock12(o.from), to: clock12(o.until) }) : t('list.offerTodayAll', said)}
        </p>
      )
    }
    return (
      <p key={o.id} className={`rounded-xl border bg-surface px-3 py-1.5 text-sm leading-snug ${lower ? 'border-l-4 border-accent/45 border-l-accent' : 'border-line'}`}>
        {lower && o.percentShown != null && <span className="font-semibold text-accent">{t('salon.percentOff', { percent: o.percentShown })} </span>}
        <span className="font-semibold">{words}</span>
        <span className="block text-muted">{t('salon.offerWhenNote', { when: offerWhen(o) })}</span>
      </p>
    )
  }

  return (
    <Page
      back="/"
      title={s.name}
      help={{ about: t('guide.aboutSalon', { name: s.name }) }}
      tight
      footer={
        atLimit && !blocked ? (
          <TwoAlready />
        ) : (
          <SaveFooter save={save}>
            {chosen.length > 0 && !blocked ? (
              // The words take the row and the button drops under them when both don't fit
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <div className="min-w-0 flex-[999_1_8rem]">
                  <p className="font-semibold">
                    {t('salon.servicesCount', { count: chosen.length })} · <RollingAmount value={rupees(paise, isFrom)} turn={turn} ms={ROLL_MS} />
                  </p>
                  <p className="text-sm text-muted">{t('salon.aboutDurationStart', { duration: duration(minutes) })}</p>
                </div>
                <Button className="max-w-full min-w-0 flex-auto" onClick={() => navigate(`/salons/${id}/book`)}>
                  {t('salon.pickTime')}
                </Button>
              </div>
            ) : blocked || services.data.length === 0 ? (
              <p className="py-0.5 text-center text-sm text-muted">{t(services.data.length === 0 ? 'salon.noServices' : 'salon.notTakingOnline')}</p>
            ) : inSight ? (
              <p className="py-0.5 text-center text-sm font-medium">{t('page.tickHint')}</p>
            ) : (
              <Button className="w-full" onClick={toServicesNow}>
                {t('page.seeServices')}
              </Button>
            )}
          </SaveFooter>
        )
      }
    >
      {!online ? (
        <Note icon="wifi" tone="warn">
          {t('list.offline', { time: timeIst(new Date(onServerClock(salon.dataUpdatedAt)).toISOString()) })}
        </Note>
      ) : (
        (salon.isRefetchError || services.isRefetchError) && (
          <Banner tone="warn">{t('salon.refreshSalonFailed', { message: salonReadMessage(salon.error ?? services.error) })}</Banner>
        )
      )}
      <div data-photo-place className="-mx-4 first:-mt-3">
        {drawn ? (
          <MessageCardTop slide={<span ref={slide} className="block"><Art card={drawn} /></span>} onOpen={openCard} own={drawn.design === DESIGN.own && drawn.photo ? { ai: Boolean(drawn.ai) } : undefined} />
        ) : (
          <PhotoBlock photos={photos} name={s.name} onOpen={openPhoto} />
        )}
      </div>
      {viewing !== null && photos.length > 0 && (
        <PhotoViewer photos={photos} onRetry={() => void salon.refetch()} name={s.name} index={viewing} onIndex={(i) => setParams((p) => { p.set('photo', String(i + 1)); return p }, { replace: true, state: location.state })} onClose={closePhoto} />
      )}
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-[1.375rem] leading-tight font-bold break-words">{s.name}</h2>
        <SalonFacts salon={s} now={now} bookable={!blocked} />
      </div>
      <SalonActions salon={s} save={save} />
      {off && !paused && (
        <Banner tone="warn">
          {t('salon.notTakingBefore')}{' '}
          <Link to="/" className="underline">
            {t('salon.notTakingLink')}
          </Link>
          {t('salon.notTakingAfter')}
        </Banner>
      )}
      {paused && (
        <Banner tone="warn">{t('salon.pausedUntil', { time: dateTimeIst(s.pausedUntil!) })}</Banner>
      )}

      {s.goodToKnow?.includes('WOMEN_STAFF') && <WomenStaff salon={s.name} />}

      {/* Their earned reward here, before any service is picked (Ananya 13; backend 97b396d's myReward); with its last day once loyalty
          has ended here, unless it can't be booked with by then */}
      {s.myReward && goodOn(rewardDay, today) && !rewardStuck && (
        <p className="text-sm font-semibold text-accent">
          {rewardDay ? t('salon.myRewardUntil', { percent: s.myReward.percent, day: wholeDate(rewardDay) }) : t('salon.myReward', { percent: s.myReward.percent })}
        </p>
      )}
      {linkedOffer && !(s.offers ?? []).some((o) => o.id === linkedOffer) && <Banner tone="info">{t('salon.offerEnded')}</Banner>}
      {offers.length > 0 && (
        <section aria-label={t(cheaper.length > 0 ? 'salon.offers' : 'salon.differentPrice')} className="flex flex-col gap-2">
          {cheaper.map((x) => offerCard(x, true))}
          {other.length > 0 && <h3 className="text-sm font-semibold">{t('salon.differentPrice')}</h3>}
          {other.map((x) => offerCard(x, false))}
        </section>
      )}

      <section aria-labelledby="services-title" className="flex flex-col gap-2">
        <h2 id="services-title" tabIndex={-1} className="scroll-mt-20 font-display text-lg leading-snug font-semibold outline-none!">
          {t('salon.services')}
        </h2>
        {/* "Book with Lakshmi" leads here: who is chosen, before any service is */}
        {withWhom && !blocked && (
          <p role="status" className="flex items-center gap-2.5 self-start rounded-full border border-brand bg-brand-deep py-1 pr-4 pl-1 font-semibold text-brand-deep-ink">
            <BarberPhoto small name={withWhom.name} url={s.people?.find((p) => p.id === withWhom.id)?.photoUrl} className="h-9 w-9 shrink-0 rounded-full" />
            <span className="min-w-0 break-words">{t('barber.with', { name: withWhom.name })}</span>
          </p>
        )}
        {services.data.length === 0 ? (
          <Link to="/" className="inline-flex min-h-12 items-center self-start font-semibold text-link underline">
            {t('salon.findAnotherSalon')}
          </Link>
        ) : (
          <ul ref={list} className="flex flex-col gap-2">
            {shown.map((x) => {
              const on = picked.includes(x.id)
              const full = !on && picked.length >= MAX_SERVICES
              const op = x.offerPrice
              const offer = op ? s.offers?.find((o) => o.id === op.offerId) : undefined
              // Its price at the offer's times, under the row: when it is cheaper, or simply not today's price
              const at = op && offer && (isCut(op) || op.offerPricePaise !== x.pricePaise) ? op : null
              return (
                <li key={x.id}>
                  <label
                    className={`flex min-h-14 flex-wrap items-center gap-x-2.5 gap-y-1 rounded-xl ${serviceRowLook(on, full)}`}
                  >
                    <input
                      id={`service-${x.id}`}
                      type="checkbox"
                      checked={on}
                      disabled={full}
                      onChange={() => toggleHere(x.id)}
                      className="tick"
                    />
                    <ServiceCircle service={x} quiet={full} />
                    <ServiceText name={serviceName(x.name)} quiet={full}>{duration(x.durationMinutes)}</ServiceText>
                    {/* Today's price; an offer's price, for its days and hours, is on the line under it */}
                    <span className="ml-auto text-right">
                      <span aria-hidden={at ? true : undefined}><ServicePrice quiet={full}>{rupees(x.pricePaise, x.priceIsFrom)}</ServicePrice></span>
                      {at && <span className="sr-only">{t('salon.todayPrice', { price: rupees(x.pricePaise, x.priceIsFrom) })}</span>}
                    </span>
                    {at && (
                      <span className="block basis-full text-right">
                        <DatedPrice price={at} when={offerWhen(offer!)} quiet={full} />
                        <LowestLine price={at} beside />
                      </span>
                    )}
                  </label>
                </li>
              )
            })}
          </ul>
        )}
        {shown.length < sorted.length && (
          <Button variant="secondary" className="font-semibold" onClick={() => {
            firstNew.current = sorted.find((x) => !shown.includes(x))?.id ?? null
            setAllServices(true)
          }}>
            {t('page.seeAllServices', { count: sorted.length })}
          </Button>
        )}
        {chosen.some((x) => x.priceIsFrom) && (
          <p className="text-sm text-muted">{t('salon.fromPricesNote')}</p>
        )}
      </section>

      <div className="mt-1 flex flex-col gap-5">
      {/* Opened from a message, its card has the top alone: the photos come after the services */}
      {drawn && photos.length > 0 && (
        <section aria-labelledby="photos-title" className="flex flex-col gap-2">
          <h2 id="photos-title" className="font-display text-lg leading-snug font-semibold">
            {t('look.photos')}
          </h2>
          <div className="-mx-4">
            <PhotoBlock photos={photos} name={s.name} onOpen={openPhoto} />
          </div>
        </section>
      )}
      {(s.offerMessages ?? null) !== null && (
        <Card className="flex flex-col gap-2">
          <Switch
            label={t('salon.offerMessagesLabel')}
            hint={s.offerMessages ? t('salon.offerMessagesOnHint') : t('salon.offerMessagesOffHint')}
            on={s.offerMessages === true}
            busy={offerMessages.isPending}
            onChange={(on) => offerMessages.mutate(on)}
          />
          {offerMessages.isError && <Banner tone="bad">{messageOf(offerMessages.error)}</Banner>}
        </Card>
      )}
      <SalonSays
        salon={s}
        onKnownFor={(service) => {
          if (!picked.includes(service) && picked.length < MAX_SERVICES) toggleHere(service)
          toServicesNow()
        }}
      />
      <WhoWorks
        people={s.people ?? []}
        chosen={withWhom?.id ?? null}
        onBook={
          blocked || services.data.length === 0
            ? null
            : (p) => {
                // Chosen before any service: whether they do what is ticked is checked in Pick a time
                pickBarber({ id: p.id, name: p.name, services: [], ...(p.woman ? { woman: true } : {}), ...personOf(p) })
                window.setTimeout(toServicesNow, 0)
              }
        }
      />
      <OurWork salonId={id} salon={s.name} photos={s.workPhotos ?? []} onRetry={() => void salon.refetch()} />
      {s.hours.length > 0 && (
        <section aria-labelledby="hours-title" className="flex flex-col gap-2">
          <h2 id="hours-title" className="font-display text-lg leading-snug font-semibold">
            {t('salon.openingHours')}
          </h2>
          <dl className="grid grid-cols-[4rem_1fr] gap-y-1 text-sm">
            {[1, 2, 3, 4, 5, 6, 7].map((d) => {
              const h = s.hours.find((x) => x.weekday === d)
              return (
                <div key={d} className="contents">
                  <dt className={d === weekdayOf(today) ? 'font-semibold' : 'text-muted'}>{weekdayName(d)}</dt>
                  <dd className={d === weekdayOf(today) ? 'font-semibold' : ''}>{h ? `${clock12(h.open)} – ${clock12(h.close)}` : t('salon.closed')}</dd>
                </div>
              )
            })}
          </dl>
          {s.closedDates?.length > 0 && (
            <p className="text-sm text-muted">{t('salon.holidays', { days: s.closedDates.map((d) => dayLabel(d)).join(', ') })}</p>
          )}
        </section>
      )}
      <section aria-labelledby="address-title" className="flex flex-col gap-3">
        <h2 id="address-title" className="scroll-mt-20 font-display text-lg leading-snug font-semibold">
          {t('page.addressPhone')}
        </h2>
        <Card className="flex flex-col gap-3">
          <div>
            <p className="break-words select-all">{address}</p>
            {s.landmark && (
              <p className="mt-1.5 flex items-start gap-2 text-sm break-words text-muted">
                <span className="shrink-0 text-link">
                  <LineIcon name="pin" size={18} />
                </span>
                <span className="min-w-0">{s.landmark}</span>
              </p>
            )}
          </div>
          {/* The number its owner chose for customers: text to read or copy, nothing calls */}
          {s.publicPhone && (
            <div className="border-t border-line pt-3">
              <p className="text-sm text-muted">{t('page.phone')}</p>
              <PhoneText phone={s.publicPhone} className="text-lg" />
            </div>
          )}
          <CopyBoth address={`${s.name}, ${address}`} phone={s.publicPhone} />
        </Card>
      </section>
      <StopMessages
        key={id}
        id={id}
        stopped={stopped}
        can={state === undefined ? stopped === true || salon.data.offerMessages != null : state !== 'NONE'}
        told={state !== undefined}
      />
      <AboutSalon name={s.name} registration={s.registration} />
      </div>
      {viewingCard && (
        <CardViewer
          key={cardId}
          id={cardId!}
          salonId={id}
          salon={s.name}
          stopped={stopped === true}
          onBook={() => {
            toSalon()
            setToServices((n) => n + 1)
          }}
          onSee={toSalon}
          onClose={closeCard}
        />
      )}
    </Page>
  )
}

/** The page's shape while it is read, so nothing jumps when it comes. */
function GreySalon() {
  const t = useT()
  const grey = 'animate-pulse rounded-xl bg-raised motion-reduce:animate-none'
  return (
    <>
      <span role="status" className="sr-only">
        {t('common.loading')}
      </span>
      <div aria-hidden className="flex flex-col gap-4">
        <span data-photo-place className="-mx-4 -mt-3 block h-[240px] animate-pulse bg-raised motion-reduce:animate-none" />
        <span className={`${grey} h-7 w-3/4`} />
        <span className={`${grey} h-4 w-2/3`} />
        <span className={`${grey} h-4 w-5/6`} />
        <span className="grid grid-cols-3 gap-2">
          {[0, 1, 2].map((i) => (
            <span key={i} className={`${grey} h-12`} />
          ))}
        </span>
        <span className={`${grey} h-5 w-1/3`} />
        {[0, 1, 2].map((i) => (
          <span key={i} className={`${grey} h-16`} />
        ))}
      </div>
    </>
  )
}
