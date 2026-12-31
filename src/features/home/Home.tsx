import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useUpcomingBookings } from '../../api/bookings'
import { chosenOf, useAddressNear, usePlaces } from '../../api/places'
import { useLocation as useLocationStore, ROUGH_METRES, type ChosenPlace } from '../../store/location'
import { LineIcon } from '../../components/LineIcon'
import { GoogleMapsName } from '../../components/look'
import { atFullSize } from '../../components/motion/stepBack'
import { Banner, Page } from '../../components/ui'
import { useSession } from '../../store/session'
import { LocationGate } from '../location/LocationGate'
import { SalonList } from '../salon/SalonList'
import { VerifyEmailBanner } from '../auth/VerifyEmailBanner'
import { BannerStack, IntoBannerSlot } from './BannerStack'
import { type CategoryId, shownCategories } from './categories'
import { greeting } from '../../lib/ist'
import { BookAgainWhileBooked, YourBooking } from './YourBooking'
import { HomeVisitTip, HowItWorks, SaveHomeOffer } from '../guide/HomeGuide'
import { useT } from '../../i18n'
import { ROUGH_PIN_METRES } from '../../lib/addressPin'
import { useSalonSearch } from '../../store/salonSearch'
import { filtersOn } from '../../lib/salonFilters'
import { tidySearch } from '../../lib/salonSearch'

/**
 * Home: a greeting by the time of day in India, the verify-your-email banner while the email is pending, the
 * customer's next booking with "Book again" (see YourBooking), the live categories (no tabs while only Salon is
 * open), where the list looks, then the salons of the city. While they search, or have a chip or filter on, everything above the search
 * steps aside, so the results come right under it.
 */
export function Home() {
  const t = useT()
  const name = useSession((s) => s.user?.name)
  const shown = shownCategories()
  const [tab, setTab] = useState<CategoryId>(shown[0].id)
  const chosen = useChosenPlace()
  const hello = useGreeting()
  const first = name?.trim().split(/\s+/)[0]
  const searching = useSearching(tab === 'salon' && chosen !== null)
  // Kept in the page while searching, not taken out: what is open or dismissed stays as it was. Right under the greeting it stands
  // close to it; under a banner or their booking it starts the part below
  const placeRow = searching ? 'hidden' : 'flex peer-[:empty]/booking:peer-[[hidden]]/banners:-mt-3 peer-[:not(:empty)]/booking:mt-1 peer-[:not(:empty)]/booking:border-t peer-[:not(:empty)]/booking:border-line peer-[:not(:empty)]/booking:pt-3'

  const ahead = (useUpcomingBookings({ staleTime: 30_000 }).data?.length ?? 0) > 0
  const booking = (
    <div className={searching ? 'hidden' : 'peer/booking flex flex-col gap-3 empty:hidden'}>
      <YourBooking />
    </div>
  )

  return (
    <Page>
      {/* Help, the bell and the language are in the top bar (AppHeader) */}
      <div className={searching ? 'sr-only' : 'flex flex-col'}>
        <h1 className="font-display text-xl leading-snug font-bold min-[400px]:text-2xl">{first ? t('home.greetingWithName', { greeting: hello, name: first }) : hello}</h1>
      </div>
      {/* A visit ahead comes before any note */}
      {ahead && booking}
      <BannerStack
        aside={searching}
        items={[
          { key: 'email', node: <VerifyEmailBanner compact /> },
          { key: 'rough', slot: true },
          // First-time guide: how booking works (never booked), or the salon messages after a first visit
          { key: 'how', node: <HowItWorks /> },
          { key: 'visit', node: <HomeVisitTip /> },
          { key: 'saveHome', slot: true },
        ]}
      >
      {!ahead && booking}
      {/* Tabs only once a second category is open */}
      {shown.length > 1 && (
      <div role="tablist" aria-label={t('home.categoriesLabel')} className="grid grid-cols-3 gap-2">
        {shown.map((c) => (
          <button
            key={c.id}
            role="tab"
            type="button"
            aria-selected={tab === c.id}
            onClick={() => setTab(c.id)}
            className={`relative flex min-h-20 flex-col items-center justify-center gap-1 rounded-2xl border text-sm transition ${tab === c.id ? 'border-brand bg-brand-deep text-brand-deep-ink font-semibold' : 'border-line bg-surface text-muted'}`}
          >
            <span aria-hidden className="text-2xl">
              {c.icon}
            </span>
            {c.label}
          </button>
        ))}
      </div>
      )}
      {/* Only Salon has screens yet; another category opened later brings its own here */}
      {tab === 'salon' && <SwitchedNote />}
      {tab === 'salon' && chosen ? (
        <>
          <div className={placeRow}>
            <PlaceLine where={chosen.label === chosen.short ? chosen.label : `${chosen.label}, ${chosen.short}`} />
          </div>
          <SalonList lat={chosen.lat} lng={chosen.lng} under={<BookAgainWhileBooked />} />
        </>
      ) : tab === 'salon' ? (
        <LocationGate>
          {(place) => (
            <>
              <div className={placeRow}>
                <Here />
              </div>
              {/* Only for a fix close enough to be "home" (the pin's own bar, not the list's) */}
              {/* Both go into the one banner above the salons (BannerStack) */}
              {place.accuracy <= ROUGH_PIN_METRES && (
                <IntoBannerSlot name="saveHome">
                  <SaveHomeOffer />
                </IntoBannerSlot>
              )}
              {place.accuracy > ROUGH_METRES && (
                <IntoBannerSlot name="rough">
                  <Banner tone="warn">
                    {t('home.roughLocation', { km: Math.round(place.accuracy / 1000) })}
                  </Banner>
                </IntoBannerSlot>
              )}
              <SalonList lat={place.lat} lng={place.lng} accuracy={place.accuracy} under={<BookAgainWhileBooked />} />
            </>
          )}
        </LocationGate>
      ) : null}
      </BannerStack>
    </Page>
  )
}

/** Where the search box is on the screen; asked from the filter's sheet too, while Home stands back. */
const boxTop = () => atFullSize(() => document.getElementById('salon-search')?.getBoundingClientRect().top)

/**
 * Whether the salon list is being searched or filtered (its search box is on the screen). The box is brought to the
 * top when that starts; when it ends, and the rest of Home comes back above it, the box stays where it was under the
 * thumb.
 */
function useSearching(nearPlace: boolean): boolean {
  const located = useLocationStore((s) => s.place !== null)
  const on = useSalonSearch((s) => tidySearch(s.text) !== '' || s.chip !== null || filtersOn(s.filters) > 0)
  const searching = on && (nearPlace || located)
  const before = useRef(searching)
  const top = useRef<number | null>(null)
  // Where the box is on the screen as the search changes, before anything is drawn again
  useEffect(
    () =>
      useSalonSearch.subscribe(() => {
        top.current = boxTop() ?? null
      }),
    [],
  )
  useLayoutEffect(() => {
    if (before.current === searching) return
    before.current = searching
    if (searching) window.scrollTo(0, 0)
    else if (top.current !== null) {
      const now = boxTop()
      if (now !== undefined) window.scrollBy(0, now - top.current)
    }
  }, [searching])
  return searching
}

/**
 * After the customer switched where to find salons (a chip, the place list, a place just saved): once, for a few
 * seconds, "Showing salons near Work", so it is plain the list below changed. A note floating above the tab bar (the
 * list doesn't jump); the words go into the live region only after Home has drawn, so screen readers say them also
 * when Home opens with them (from the place list). Leaving Home forgets it; not said for the current location when
 * the phone has none (the gate asks for it instead).
 */
function SwitchedNote() {
  const t = useT()
  const switched = useLocationStore((s) => s.switched)
  const clearSwitched = useLocationStore((s) => s.clearSwitched)
  const hasGps = useLocationStore((s) => s.place !== null)
  const [said, setSaid] = useState<string | null>(null)
  useEffect(() => {
    if (switched === null) return
    const text = switched ? t('home.showingNear', { place: switched }) : hasGps ? t('home.showingNearCurrent') : null
    const shown = window.requestAnimationFrame(() => setSaid(text))
    const timer = window.setTimeout(() => {
      clearSwitched()
      setSaid(null)
    }, SWITCHED_NOTE_MS)
    return () => {
      window.cancelAnimationFrame(shown)
      window.clearTimeout(timer)
    }
  }, [switched, hasGps, clearSwitched, t])
  // Leaving Home before it went: not said again on coming back
  useEffect(() => () => clearSwitched(), [clearSwitched])
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-20 z-30 flex justify-center px-4 empty:hidden">
      {said && (
        <p className="rounded-full border border-good/40 bg-bg px-4 py-2 text-sm font-medium text-good shadow-lg">{said}</p>
      )}
    </div>
  )
}

/** How long "Showing salons near …" stays. */
const SWITCHED_NOTE_MS = 4000

/**
 * "Good morning" and so on, by the clock in India: worked out when Home opens and again whenever the app comes back
 * to the front (an app left open since the morning says "Good evening" when picked up at 6 PM).
 */
function useGreeting(): string {
  const [hello, setHello] = useState(() => greeting())
  useEffect(() => {
    const again = () => {
      if (document.visibilityState === 'visible') setHello(greeting())
    }
    document.addEventListener('visibilitychange', again)
    window.addEventListener('focus', again)
    return () => {
      document.removeEventListener('visibilitychange', again)
      window.removeEventListener('focus', again)
    }
  }, [])
  return hello
}

/**
 * The saved place salons are found near, kept in step with the saved list: changed there (or on another phone), its
 * pin follows; deleted, the choice goes back to the current location. Offline or still loading: the copy kept.
 */
function useChosenPlace(): ChosenPlace | null {
  const chosen = useLocationStore((s) => s.chosen)
  const choose = useLocationStore((s) => s.choose)
  const places = usePlaces()
  const saved = chosen && places.data ? places.data.find((p) => p.id === chosen.id) : undefined
  const gone = chosen !== null && places.data !== undefined && !saved
  const fresh = saved ? chosenOf(saved) : null
  const changed =
    fresh !== null &&
    chosen !== null &&
    (fresh.lat !== chosen.lat || fresh.lng !== chosen.lng || fresh.label !== chosen.label || fresh.short !== chosen.short)
  useEffect(() => {
    if (gone) choose(null)
    else if (changed && fresh) choose(fresh)
  }, [gone, changed, fresh, choose])
  return gone ? null : (fresh ?? chosen)
}

/**
 * Where the list looks, one line: the pin, the place and "Change" (another place, or "Find me again"). A long place is cut with
 * "…"; "Change" stays whole.
 */
function PlaceLine({ where, byGoogle = false }: { where: string; /** The words were looked up on Google's map */ byGoogle?: boolean }) {
  const t = useT()
  return (
    <Link to="/places" aria-label={`${where}. ${t('home.changePlaceLabel')}`} className="-mx-1 -mb-1.5 flex min-h-12 max-w-full items-center gap-2 self-start rounded-xl px-1">
      <span className="text-link">
        <LineIcon name="pin" size={20} />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-medium">{where}</span>
        {byGoogle && <GoogleMapsName />}
      </span>
      <span className="ml-1.5 shrink-0 font-semibold text-link">{t('common.change')}</span>
    </Link>
  )
}

/** The phone's own point, in words (only close enough to mean something: a laptop's guess isn't); else "Current location". */
function Here() {
  const t = useT()
  const place = useLocationStore((s) => s.place)
  const finding = useLocationStore((s) => s.finding)
  const near = useAddressNear(place?.lat ?? 0, place?.lng ?? 0, place !== null && place.accuracy <= ROUGH_METRES)
  return <PlaceLine where={finding ? t('home.updating') : (near.data ?? t('home.chipCurrent'))} byGoogle={!finding && Boolean(near.data)} />
}
