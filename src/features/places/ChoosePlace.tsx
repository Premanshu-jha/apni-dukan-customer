import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { chosenOf, MAX_PLACES, placeLabel, placeShort, useAddressNear, usePlaces, type SavedPlace } from '../../api/places'
import { messageOf } from '../../api/errors'
import { LineIcon, type LineIconName } from '../../components/LineIcon'
import { GoogleMapsName } from '../../components/look'
import { Banner, ErrorState, Loading, Page } from '../../components/ui'
import { goBack, screensBehind } from '../../lib/nav'
import { isApp } from '../../lib/platform'
import { ROUGH_METRES, useLocation } from '../../store/location'
import { useT } from '../../i18n'

const ICON: Record<SavedPlace['kind'], LineIconName> = { HOME: 'home', WORK: 'briefcase', OTHER: 'pin' }

/**
 * Where to find salons: "Find me again" first, then the phone's current location and the saved places (Home, Work, others),
 * like the address list of a delivery app. Picking one goes back to the salons. Each saved place can be changed from here,
 * and new ones added (up to 10).
 */
export function ChoosePlace() {
  const t = useT()
  const navigate = useNavigate()
  const places = usePlaces()
  const { chosen, place, finding, error, locate, switchTo } = useLocation()
  // Said only after they asked here: an older try's error isn't about this tap
  const [asked, setAsked] = useState(false)
  const near = useAddressNear(place?.lat ?? 0, place?.lng ?? 0, place !== null && place.accuracy <= ROUGH_METRES)
  const pick = (p: SavedPlace | null) => {
    switchTo(p ? chosenOf(p) : null)
    goBack(navigate, '/')
  }
  const findMe = async () => {
    if (finding) return
    setAsked(true)
    await locate()
    if (useLocation.getState().error === null) pick(null)
  }
  const list = places.data ?? []
  const full = list.length >= MAX_PLACES
  return (
    <Page back={screensBehind() > 0 ? true : '/'} title={t('home.chipsLabel')}>
      <Row icon="target" title={finding ? t('home.updating') : t('list.findMe')} busy={finding} onClick={() => void findMe()} />
      {asked && error && !finding && (
        <Banner tone="warn">{error === 'denied' ? t(isApp() ? 'home.locationBlockedApp' : 'home.locationBlocked') : t('home.locationNotUpdated')}</Banner>
      )}
      <ul className="flex flex-col gap-2" aria-label={t('places.placesLabel')}>
        <li>
          <Row icon="pin" title={near.data ?? t('home.chipCurrent')} sub={near.data ? t('home.chipCurrent') : t('places.fromGps')} byGoogle={Boolean(near.data)} on={chosen === null} onClick={() => pick(null)} />
        </li>
        {list.map((p) => (
          <li key={p.id}>
            <Row icon={ICON[p.kind]} title={placeLabel(p)} sub={`${placeShort(p)}, ${p.city} ${p.pincode}`} on={chosen?.id === p.id} onClick={() => pick(p)}>
              <Link to={`/places/${p.id}`} className="flex min-h-12 items-center px-4 text-sm font-semibold text-link" aria-label={t('places.changePlaceLabel', { place: placeLabel(p) })}>
                {t('common.change')}
              </Link>
            </Row>
          </li>
        ))}
      </ul>

      {places.isPending ? (
        <Loading label={t('places.loadingPlaces')} />
      ) : places.isError && !places.data ? (
        <ErrorState message={messageOf(places.error)} onRetry={() => places.refetch()} />
      ) : full ? (
        <p className="text-sm text-muted">{t('places.placesFull', { max: MAX_PLACES })}</p>
      ) : (
        <Link to="/places/new" state={{ from: 'places' }} className="inline-flex min-h-12 items-center gap-2 self-start font-semibold text-link">
          <LineIcon name="plus" />
          {t('home.chipAdd')}
        </Link>
      )}
    </Page>
  )
}

/** One place to tap; `children`: its own link beside it. */
function Row({ icon, title, byGoogle = false, sub, on = false, busy = false, onClick, children }: {
  icon: LineIconName
  title: string
  /** The title was looked up on Google's map */
  byGoogle?: boolean
  sub?: string
  on?: boolean
  busy?: boolean
  onClick: () => void
  children?: ReactNode
}) {
  return (
    <div className={`flex items-center rounded-2xl ${on ? 'border-2 border-brand bg-brand/20' : 'border border-edge bg-surface'}`}>
      <button type="button" onClick={onClick} aria-current={on ? 'true' : undefined} aria-busy={busy || undefined} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 px-4 py-2.5 text-left">
        <span className="text-link">
          <LineIcon name={icon} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold break-words">{title}</span>
          {byGoogle && <GoogleMapsName />}
          {sub && <span className="block text-sm break-words text-muted">{sub}</span>}
        </span>
        {on && (
          <span className="text-link">
            <LineIcon name="check" />
          </span>
        )}
      </button>
      {children}
    </div>
  )
}
