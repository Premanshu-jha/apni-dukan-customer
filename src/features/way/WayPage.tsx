import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { useBooking } from '../../api/bookings'
import { ApiError, messageOf, salonReadMessage } from '../../api/errors'
import { useSalon } from '../../api/salons'
import type { SalonDetails } from '../../api/types'
import { LineIcon } from '../../components/LineIcon'
import { CopyBoth, Note, PhoneText, QUIET } from '../../components/look'
import { RouteMap } from '../../components/RouteMap'
import { DIM_ONLY, LOADER } from '../../components/movements'
import { Banner, Button, ErrorState, Loading, Page, Sheet, Spinner } from '../../components/ui'
import { useT } from '../../i18n'
import { screensBehind, useOpensAtTop } from '../../lib/nav'
import { kmText } from '../../lib/salonCard'
import { sideOf } from '../../lib/way'
import { permissionState } from '../../store/location'
import { useNow } from '../../lib/useNow'
import { Landmark } from '../bookings/Directions'
import { LostCard } from '../bookings/LostCard'
import { useLost } from '../bookings/lost'
import { statusShown } from '../bookings/status'
import { LocationGuide } from '../location/LocationGate'
import { useTheWay } from './useTheWay'

const addressOf = (s: SalonDetails) => [s.addressLine, s.area, `${s.city} ${s.pincode}`].filter(Boolean).join(', ')
const pointOf = (s: SalonDetails | undefined) => (s && Number.isFinite(s.latitude) && Number.isFinite(s.longitude) ? { lat: s.latitude, lng: s.longitude } : null)
const isGone = (e: unknown) => e instanceof ApiError && e.status === 404

/** /salons/:id/way: the way to a salon, before booking. */
export function SalonWay() {
  const t = useT()
  const { id = '' } = useParams()
  const salon = useSalon(id)
  const s = salon.data
  const back = screensBehind() > 0 ? true : `/salons/${id}`
  if (!s) {
    return (
      <Page back={back} title={t('page.directions')}>
        {salon.isError ? <ErrorState message={salonReadMessage(salon.error)} onRetry={isGone(salon.error) ? undefined : () => void salon.refetch()} /> : <Loading />}
      </Page>
    )
  }
  return <TheWay salonId={id} salon={s} name={s.name} address={addressOf(s)} landmark={s.landmark} phone={s.publicPhone} back={back} />
}

/** /bookings/:id/way: the way to a booking's salon, with "I can't find the salon" in its last half hour. */
export function BookingWay() {
  const t = useT()
  const { id = '' } = useParams()
  const booking = useBooking(id)
  const b = booking.data
  const salon = useSalon(b?.salonId ?? '')
  const now = useNow()
  const lost = useLost(b, now)
  const back = screensBehind() > 0 ? true : `/bookings/${id}`
  if (!b) {
    return (
      <Page back={back} title={t('page.directions')}>
        {booking.isError ? <ErrorState message={messageOf(booking.error)} onRetry={isGone(booking.error) ? undefined : () => void booking.refetch()} /> : <Loading />}
      </Page>
    )
  }
  const landmark = b.landmark ?? salon.data?.landmark
  const phone = b.publicPhone ?? salon.data?.publicPhone
  const over = b.status !== 'CONFIRMED' && b.status !== 'IN_SERVICE'
  return (
    <TheWay
      salonId={b.salonId}
      salon={salon.data}
      reading={salon.isPending}
      name={b.salonName}
      address={b.salonAddress}
      landmark={landmark}
      phone={phone}
      back={back}
      // Cancelled (or over) while they are on their way: said here, before they walk on
      top={over && (
        <Banner tone={b.status === 'CANCELLED_BY_SALON' ? 'bad' : 'info'}>
          {t(statusShown(b).key)}{' '}
          <Link to={`/bookings/${b.id}`} className="font-semibold text-link underline">
            {t('bookings.bookingNo', { no: b.bookingNo ?? '' })}
          </Link>
        </Banner>
      )}
      lost={lost.view && <LostCard booking={b} lost={lost} now={now} landmark={landmark} phone={phone} />}
    />
  )
}

/** C8. How to reach the door: the way on Google's map, or without it the address, how far and which way. Never a blank box. */
function TheWay({ salonId, salon, reading = false, name, address, landmark, phone, back, top, lost }: { salonId: string; salon: SalonDetails | undefined; /** The salon's point is still being read */ reading?: boolean; name: string; address: string; landmark: string | null | undefined; phone: string | null | undefined; back: true | string; top?: ReactNode; lost?: ReactNode }) {
  const t = useT()
  useOpensAtTop()
  const w = useTheWay(salonId, pointOf(salon))
  const [guide, setGuide] = useState(false)
  // A photo that doesn't load is no board to look for
  const [noPhoto, setNoPhoto] = useState(false)
  const view = reading ? 'loading' : w.view
  const near = view === 'near'
  const board = near && salon?.photoUrl && !noPhoto ? salon.photoUrl : null
  const onMap = view === 'way' || view === 'noPlace' || view === 'loading'
  const straight = (view === 'failed' || view === 'offline') && w.straight
  const plain = !onMap && !near && !lost
  const size = lost ? 'h-[31dvh]' : 'h-[44dvh]'

  // The last thing tapped was in a bar that is gone: the focus goes to what came instead
  const head = useRef<HTMLDivElement>(null)
  const refocus = useRef(false)
  useEffect(() => {
    if (!refocus.current || view === 'loading') return
    refocus.current = false
    if (document.activeElement === document.body || document.activeElement === null) head.current?.focus({ preventScroll: true })
  }, [view])
  const retry = () => {
    refocus.current = true
    w.retry()
  }

  async function turnOn() {
    if ((await permissionState()) === 'denied') setGuide(true)
    else w.findMe()
  }

  return (
    <Page back={back} title={name} titleBelow tight>
      {top}
      <div ref={head} tabIndex={-1} className="flex flex-col gap-3 outline-none empty:hidden">
        {straight && <Far text={t('way.direction', { distance: MARK, direction: t(sideOf(straight.degrees)) })} metres={straight.metres} />}
        {view === 'failed' && <Note icon="warn" tone="warn">{t('way.failed')}</Note>}
        {(view === 'offline' || (view === 'way' && !w.online)) && <Note icon="wifi" tone="warn">{t('way.offline')}</Note>}
        {near && (
          <p role="status" className="font-display text-xl leading-snug font-bold">
            {t(board ? 'way.here' : 'way.hereNoPhoto')}
          </p>
        )}
        {view === 'noPlace' && (
          <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="min-w-0 flex-1 basis-36 leading-snug font-semibold">
              {t(w.problem === 'denied' ? 'way.locationOff' : w.problem === 'timeout' ? 'places.locTimeout' : w.problem === 'unsupported' ? 'places.gateUnsupported' : 'places.locUnavailable')}
            </p>
            {w.problem !== 'unsupported' && (
              <Button variant={lost ? 'secondary' : 'primary'} onClick={() => void (w.problem === 'denied' ? turnOn() : w.findMe())}>
                {t(w.problem === 'denied' ? 'way.turnOn' : 'common.retry')}
              </Button>
            )}
          </div>
        )}
        {view === 'way' && w.left ? (
          <Note
            act={
              <button type="button" disabled={w.redrawing || !w.online} onClick={w.drawAgain} className="min-h-12 shrink-0 px-1 font-semibold text-link disabled:opacity-60">
                {t(w.redrawing ? 'way.loading' : 'way.again')}
              </button>
            }
          >
            {t(w.redrawFailed ? 'way.failed' : 'way.leftWay')}
          </Note>
        ) : (
          view === 'way' && w.rough && <Note icon="warn">{t('way.rough')}</Note>
        )}
      </div>
      {board && <img src={board} alt={name} onError={() => setNoPhoto(true)} className="-mx-4 h-[34dvh] w-[calc(100%+2rem)] max-w-none bg-raised object-cover object-[50%_30%]" />}

      {onMap && (
        <div className="flex flex-col gap-2">
          {/* The map's card: Google's time and distance stand in it with its name, which is never translated or broken */}
          <div className="-mx-4 flex flex-col">
            {view === 'way' && w.way && (
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-4 pb-2">
                <Far text={t(w.way.mode === 'WALK' ? 'way.byWalk' : 'way.byTwoWheeler', { distance: MARK, minutes: Math.max(1, Math.round(w.way.seconds / 60)) })} metres={w.way.metres} />
                <span translate="no" lang="en" className="font-sans text-sm whitespace-nowrap text-white">
                  Google Maps
                </span>
              </div>
            )}
            {w.maps && salon && (view !== 'loading' || w.mapFirst) ? (
              <div className="relative">
                <RouteMap maps={w.maps} salon={pointOf(salon)!} name={name} me={w.at} line={w.way?.points ?? null} onDrawn={w.mapDrawn} className={`min-h-[210px] ${size}`} />
                {view === 'loading' && (
                  <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center">
                    <span className="rounded-full bg-scrim/85 px-3 py-1.5">
                      <Spinner small label={t('way.loading')} />
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <div className={`flex min-h-[210px] animate-pulse items-center justify-center bg-raised motion-reduce:animate-none ${size}`}>
                <Spinner small label={t('way.loading')} />
              </div>
            )}
          </div>
          {view !== 'loading' && (
            <div className="flex items-start gap-2.5 text-sm leading-snug">
              <span className="mt-0.5 shrink-0 text-warn">
                <LineIcon name="warn" size={20} />
              </span>
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="font-semibold">{t('way.riding')}</p>
                {/* Google asks for a warning with every walking and two-wheeler way, besides its own */}
                {view === 'way' && <p>{t('way.beta')}</p>}
                {view === 'way' && w.way?.warnings.map((words) => (
                  <p key={words} className="break-words text-muted">
                    {words}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {lost}
      <div className={`flex flex-col gap-3 ${plain ? '' : 'border-t border-line pt-3'}`}>
        <p className={`break-words select-all ${plain ? 'font-display text-xl leading-snug font-semibold' : ''}`}>{address}</p>
        {landmark && <Landmark>{landmark}</Landmark>}
        {(view === 'failed' || view === 'offline') && w.canRetry && (
          <Button variant={lost ? 'secondary' : 'primary'} onClick={retry}>
            {t('common.retry')}
          </Button>
        )}
        {view === 'address' && w.consent.offer && (
          <button type="button" onClick={w.consent.ask} className={QUIET}>
            <LineIcon name="pin" size={20} />
            {t('way.show')}
          </button>
        )}
        {phone && (
          <div>
            <p className="text-sm text-muted">{t('page.phone')}</p>
            <PhoneText phone={phone} className="text-lg" />
          </div>
        )}
        <CopyBoth address={`${name}, ${address}`} phone={phone} />
      </div>

      <Sheet stepBack={DIM_ONLY} open={w.consent.open} title={t('way.consentTitle')} onClose={w.consent.no}>
        <div className="flex flex-col gap-4">
          <p>{t('way.consent')}</p>
          {w.consent.error !== null && w.consent.error !== undefined && <Banner tone="bad">{messageOf(w.consent.error)}</Banner>}
          <div className="flex flex-col gap-2">
            <Button progress={LOADER} busy={w.consent.busy} onClick={w.consent.yes}>
              <LineIcon name="pin" size={20} />
              {t('way.show')}
            </Button>
            <Button variant="secondary" onClick={w.consent.no}>
              {t('way.onlyAddress')}
            </Button>
          </div>
        </div>
      </Sheet>
      <Sheet stepBack={DIM_ONLY} open={guide} title={t('places.locationOff')} onClose={() => setGuide(false)}>
        <LocationGuide
          short
          onRetry={() => {
            setGuide(false)
            w.findMe()
          }}
        />
      </Sheet>
    </Page>
  )
}

/** Stands for the distance in a sentence, to show it larger than the rest. */
const MARK = '\u0001'

/** "1.2 km · about 6 min by two-wheeler": the distance large, the rest beside it. */
function Far({ text, metres }: { text: string; metres: number }) {
  const t = useT()
  const [before, after = ''] = text.split(MARK)
  return (
    <p role="status" className="flex min-w-0 flex-wrap items-baseline gap-x-2 leading-snug">
      {before.trim() && <span className="text-muted">{before.trim()}</span>}
      <span className="font-display text-[1.375rem] font-bold">{metres < 995 ? t('way.metres', { metres: Math.max(10, Math.round(metres / 10) * 10) }) : t('way.km', { km: kmText(metres / 1000) })}</span>
      <span className="text-muted">{after.replace(/^[\s·,]+/, '')}</span>
    </p>
  )
}

