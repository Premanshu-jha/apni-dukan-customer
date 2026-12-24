import { Directions } from '../bookings/Directions'
import { useEffect, useRef, useState } from 'react'
import type { Offer, OfferPrice } from '../../api/types'
import { isCut, LowestLine } from './price'
import { AboutSalon } from './AboutSalon'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { messageOf, salonReadMessage } from '../../api/errors'
import { useSalon, useSalonServices, useSetOfferMessages } from '../../api/salons'
import { Banner, Button, ErrorState, Loading, Page, Switch } from '../../components/ui'
import { clock12, dateTimeIst, dayLabel, weekdayName } from '../../lib/ist'
import { offerWhen, ratingText } from '../../lib/salonCard'
import { duration, rupees } from '../../lib/money'
import { MAX_SERVICES, useDraft } from '../../store/bookingDraft'
import { ServiceCircle, ServicePrice, ServiceText } from '../../components/ServiceRow'
import { LevelAndKind, SalonPhoto } from './SalonList'
import { PhotoViewer, SalonGallery } from './SalonGallery'
import { useT } from '../../i18n'
import { serviceName } from '../../lib/serviceName'
import { serviceRowLook } from '../../lib/serviceRowLook'
import { tagText } from '../../lib/ratings'
import { Hint } from '../guide/Hint'
import { isApiError } from '../../api/errors'
import { GoneSalon } from '../saved/GoneSalon'
import { SaveFooter, SavePill, useSalonSave } from '../saved/saving'
import { StopMessages } from '../saved/StopMessages'
import { cameThroughSignIn, openedFromItsLink } from '../auth/flow'
import { useAtBookingLimit, useServicesLastHere } from '../../api/bookings'
import { TwoAlready } from './TwoAlready'
import { daysShown } from '../../api/salons'
import { todayIst, addDays } from '../../lib/ist'
import { dayParam, type LinkDayState } from '../../lib/linkDay'
import { useCard } from '../../api/cards'
import { CardViewer } from '../cards/CardViewer'
import { Art } from '../cards/Picture'
import { cardInput, outside, SITE_NAME } from '../cards/model'
import { DESIGN } from '../../cards'
import { seen, useShown } from '../cards/seen'
import { useLanguage } from '../../i18n'
import { LineIcon } from '../../components/LineIcon'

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

/** From this many characters a name may not fit the header's two lines on a 360 px phone. */
const LONG_NAME = 40

export function SalonPage() {
  const t = useT()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const salon = useSalon(id)
  const services = useSalonServices(id)
  const { draft, open, toggleService } = useDraft()
  const [now] = useState(() => Date.now())
  const [params, setParams] = useSearchParams()
  const again = params.get('services')
  const againBarber = params.get('barber')
  const againName = (useLocation().state as { barberName?: string } | null)?.barberName ?? ''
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
    if (picked.length > 0) useDraft.getState().pickOnly(id, picked, againBarber ? { id: againBarber, name: againName, services: picked } : null)
    // The card of the same message stays in the address
    setParams((p) => { p.delete('services'); p.delete('barber'); return p }, { replace: true, state: hereState.current })
  }, [again, againBarber, againName, id, services.data, setParams])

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
  const photos = [salon.data?.photoUrl, ...(salon.data?.insidePhotoUrls ?? [])].filter((u): u is string => Boolean(u))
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
    const wait = window.setTimeout(() => {
      const title = document.getElementById('services-title')
      title?.focus({ preventScroll: true })
      title?.scrollIntoView?.({ block: 'start' })
    }, 50)
    return () => window.clearTimeout(wait)
  }, [toServices, viewingCard])
  // "Book" on an ad: the page opens at the services; the mark then goes, so Back to the page doesn't jump
  const fromAd = (location.state as { toServices?: boolean } | null)?.toServices === true
  const ready = salon.data !== undefined && services.data !== undefined
  useEffect(() => {
    if (!fromAd || !ready) return
    const wait = window.setTimeout(() => {
      const title = document.getElementById('services-title')
      title?.focus({ preventScroll: true })
      title?.scrollIntoView?.({ block: 'start' })
      setParams((p) => p, { replace: true, state: null })
    }, 50)
    return () => window.clearTimeout(wait)
  }, [fromAd, ready, setParams])
  const atLimit = useAtBookingLimit()
  const save = useSalonSave(id, salon.data?.saved)
  const openPhoto = (i: number) =>
    setParams((p) => { p.set('photo', String(i + 1)); return p }, { state: { ...(location.state as object | null), photoOpened: true } })
  const closePhoto = () => {
    if ((location.state as { photoOpened?: boolean } | null)?.photoOpened) navigate(-1)
    else setParams((p) => { p.delete('photo'); return p }, { replace: true })
  }

  // No internet and nothing kept: said, with Try again (the read waits by itself until the internet is back)
  if ((salon.isPending && salon.fetchStatus === 'paused') || (services.isPending && services.fetchStatus === 'paused')) {
    return (
      <Page back="/" title={salon.data?.name ?? t('home.categorySalon')}>
        <ErrorState
          message={t('error.NETWORK')}
          onRetry={() => {
            void salon.refetch()
            void services.refetch()
          }}
        />
      </Page>
    )
  }
  if (salon.isPending || services.isPending || (toTimes && !salon.isError && !services.isError)) {
    return (
      <Page back="/" title={t('home.categorySalon')}>
        <Loading />
      </Page>
    )
  }
  // Only when there is nothing to show: a failed refresh (a 429 on coming back to the app) keeps the page
  if ((salon.isError && !salon.data) || (services.isError && !services.data)) {
    const failed = (
      <Page back="/">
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
  const names = new Map(services.data.map((x) => [x.id, serviceName(x.name)]))
  // Opened from the salon's own link and nothing ticked yet: Save beside Book, the heart not twice
  const ownLink = openedFromItsLink(location.pathname) || (location.state as { ownLink?: boolean } | null)?.ownLink === true
  const linkBar = ownLink && s.saved === false && !chosen.length && !off && !paused && services.data.length > 0
  const pill = s.saved !== undefined && !linkBar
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
    return (
      <p key={o.id} className={`rounded-xl border bg-surface px-4 py-3 ${lower ? 'border-accent/45 border-l-4 border-l-accent' : 'border-line'}`}>
        {lower && o.percentShown != null && <span className="font-semibold text-accent">{t('salon.percentOff', { percent: o.percentShown })} </span>}
        <span className="font-medium">{[...lines.slice(0, 3), ...(more > 0 ? [t('misc.servicesMore', { count: more })] : [])].join(', ')}</span>
        <span className="block text-sm text-muted">{t('salon.offerWhenNote', { when: offerWhen(o) })}</span>
      </p>
    )
  }
  const offersTitle = cheaper.length === 0 && other.length > 0 ? t('salon.differentPrice') : t('salon.offers')

  return (
    <Page
      back="/"
      title={s.name}
      help={{ about: t('guide.aboutSalon', { name: s.name }) }}
      footer={
        atLimit && !off && !paused ? <TwoAlready /> : (
        <SaveFooter save={save} link={linkBar}>
        <div className="flex items-center gap-3">
          <div className="flex-1">
            {off && !paused ? (
              <p className="text-sm text-muted">{t('salon.notTakingOnline')}</p>
            ) : chosen.length ? (
              <>
                <p className="font-semibold">
                  {t('salon.servicesCount', { count: chosen.length })} · {rupees(paise, isFrom)}
                </p>
                <p className="text-sm text-muted">{t('salon.aboutDurationStart', { duration: duration(minutes) })}</p>
              </>
            ) : (
              <p className="text-sm text-muted">{t('salon.pickServices')}</p>
            )}
          </div>
          <Button disabled={!chosen.length || Boolean(paused) || off} onClick={() => navigate(`/salons/${id}/book`)}>
            {t('salon.pickTime')}
          </Button>
        </div>
        </SaveFooter>
        )
      }
    >
      {(salon.isRefetchError || services.isRefetchError) && (
        <Banner tone="warn">{t('salon.refreshSalonFailed', { message: salonReadMessage(salon.error ?? services.error) })}</Banner>
      )}
      {/* First visit to a salon's page: how to go on (once per account) */}
      {!off && !paused && !atLimit && services.data.length > 0 && <Hint name="hint.salon">{t('guide.hintSalon')}</Hint>}
      <div className="relative not-first:pt-4">
      {photos.length > 0 || drawn ? (
        <SalonGallery
          urls={photos}
          name={s.name}
          onOpen={openPhoto}
          card={drawn ? { slide: <span ref={slide} className="block"><Art card={drawn} /></span>, thumb: <Art card={drawn} small />, onOpen: openCard, low: pill, own: drawn.design === DESIGN.own && drawn.photo ? { ai: Boolean(drawn.ai) } : undefined } : undefined}
          video={
            card?.link
              ? {
                  href: card.link.url,
                  ...outside(),
                  label: t(card.link.page === 'VIDEO' ? 'cards.videoLabel' : card.link.page === 'POST' ? 'cards.postLabel' : 'cards.pageLabel', { site: SITE_NAME[card.link.site] ?? card.link.site }),
                  word: t(card.link.page === 'VIDEO' ? 'cards.video' : card.link.page === 'POST' ? 'cards.tilePost' : 'cards.tilePage'),
                  onClick: () => seen(card.id, 'LINK'),
                }
              : undefined
          }
        />
      ) : (
        <SalonPhoto url={s.photoUrl} name={s.name} large />
      )}
      {/* The gallery runs to the screen's edges; a salon without photos keeps the page's margins */}
      {pill && <SavePill save={save} className={photos.length > 0 || drawn ? '-top-1 -right-1' : 'top-3 right-3'} />}
      </div>
      {viewing !== null && photos.length > 0 && (
        <PhotoViewer urls={photos} name={s.name} index={viewing} onIndex={(i) => setParams((p) => { p.set('photo', String(i + 1)); return p }, { replace: true, state: location.state })} onClose={closePhoto} />
      )}
      <div className="flex flex-col gap-1">
        {/* A long name in full, once: the header keeps two lines of it (a short one fits there, so not repeated) */}
        {s.name.length > LONG_NAME && <p className="break-words text-lg font-semibold">{s.name}</p>}
        {(s.rating || s.level || s.category) && (
          <p className="flex flex-wrap items-baseline gap-x-3">
            {s.rating && (
              <span className={s.rating.average !== null ? 'font-semibold text-accent' : 'text-sm text-muted'}>{ratingText(s.rating)}</span>
            )}
            <LevelAndKind level={s.level} category={s.category} inline />
          </p>
        )}
        {s.rating && s.rating.tags.length > 0 && (
          <p className="text-sm text-muted">{s.rating.tags.map((tag) => `${tagText(tag.tag, tag.label)} (${tag.count})`).join(', ')}</p>
        )}
        {s.brand && (
          <p className="text-sm text-muted break-words">
            {[s.brand.name, s.brand.branchName, s.brand.branches > 1 ? t('look.branchOf', { count: s.brand.branches }) : null].filter(Boolean).join(' · ')}
          </p>
        )}
        <Directions name={s.name} address={`${s.addressLine}, ${s.area}, ${s.city} ${s.pincode}`} mapLink={s.mapLink} quiet />
        {/* Only while the salon chose to show its number: it was told customers see it here too */}
        {s.phone && (
          <a href={`tel:${s.phone}`} onClick={() => card && seen(card.id, 'CALL')} className="inline-flex min-h-12 items-center justify-center gap-2 font-semibold text-link">
            <LineIcon name="phone" size={18} />
            {t('cards.call')}
          </a>
        )}
      </div>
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

      {/* Their earned reward here, before any service is picked (Ananya 13; backend 97b396d's myReward) */}
      {s.myReward && <p className="text-sm font-semibold text-accent">{t('salon.myReward', { percent: s.myReward.percent })}</p>}
      {linkedOffer && !(s.offers ?? []).some((o) => o.id === linkedOffer) && <Banner tone="info">{t('salon.offerEnded')}</Banner>}
      {(offers.length > 0 || (s.offerMessages ?? null) !== null) && (
        <section aria-labelledby="offers-title" className="flex flex-col gap-2">
          <h2 id="offers-title" className="text-lg font-semibold">
            {offersTitle}
          </h2>
          {cheaper.map((x) => offerCard(x, true))}
          {cheaper.length > 0 && other.length > 0 && <h3 className="mt-1 font-semibold">{t('salon.differentPrice')}</h3>}
          {other.map((x) => offerCard(x, false))}
          {(s.offerMessages ?? null) !== null && (
            <Switch
              label={t('salon.offerMessagesLabel')}
              hint={s.offerMessages ? t('salon.offerMessagesOnHint') : t('salon.offerMessagesOffHint')}
              on={s.offerMessages === true}
              busy={offerMessages.isPending}
              onChange={(on) => offerMessages.mutate(on)}
            />
          )}
          {offerMessages.isError && <Banner tone="bad">{messageOf(offerMessages.error)}</Banner>}
        </section>
      )}

      <section aria-labelledby="services-title" className="flex flex-col gap-3">
        <h2 id="services-title" tabIndex={-1} className="scroll-mt-28 text-lg font-semibold">
          {t('salon.services')}
        </h2>
        {services.data.length === 0 ? (
          <div className="flex flex-col gap-2">
            <p className="text-muted">{t('salon.noServices')}</p>
            <Link to="/" className="font-semibold text-link underline">
              {t('salon.findAnotherSalon')}
            </Link>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {services.data.map((x) => {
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
                      type="checkbox"
                      checked={on}
                      disabled={full}
                      onChange={() => toggleService(x.id)}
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
        {chosen.some((x) => x.priceIsFrom) && (
          <p className="text-sm text-muted">{t('salon.fromPricesNote')}</p>
        )}
      </section>

      {s.hours.length > 0 && (
        <section aria-labelledby="hours-title" className="flex flex-col gap-2">
          <h2 id="hours-title" className="text-lg font-semibold">
            {t('salon.openingHours')}
          </h2>
          <dl className="grid grid-cols-[4rem_1fr] gap-y-1 text-sm">
            {[1, 2, 3, 4, 5, 6, 7].map((d) => {
              const h = s.hours.find((x) => x.weekday === d)
              return (
                <div key={d} className="contents">
                  <dt className="text-muted">{weekdayName(d)}</dt>
                  <dd>{h ? `${clock12(h.open)} – ${clock12(h.close)}` : t('salon.closed')}</dd>
                </div>
              )
            })}
          </dl>
          {s.closedDates?.length > 0 && (
            <p className="text-sm text-muted">{t('salon.holidays', { days: s.closedDates.map((d) => dayLabel(d)).join(', ') })}</p>
          )}
        </section>
      )}
      <StopMessages
        key={id}
        id={id}
        stopped={stopped}
        can={state === undefined ? stopped === true || salon.data.offerMessages != null : state !== 'NONE'}
        told={state !== undefined}
      />
      <AboutSalon registration={s.registration} />
      {viewingCard && (
        <CardViewer
          key={cardId}
          id={cardId!}
          salonId={id}
          salon={s.name}
          phone={s.phone ?? null}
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
