import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { chosenOf, useAddressNear, usePlaces } from '../../api/places'
import { useLocation as useLocationStore, ROUGH_METRES, type ChosenPlace } from '../../store/location'
import { Banner, Page } from '../../components/ui'
import { useSession } from '../../store/session'
import { LocationGate } from '../location/LocationGate'
import { SalonList } from '../salon/SalonList'
import { VerifyEmailBanner } from '../auth/VerifyEmailBanner'
import { BannerStack, IntoBannerSlot } from './BannerStack'
import { type CategoryId, shownCategories } from './categories'
import { greeting } from '../../lib/ist'
import { YourBooking } from './YourBooking'
import { HomeVisitTip, HowItWorks, SaveHomeOffer } from '../guide/HomeGuide'
import { PlaceChips } from '../places/PlaceChips'
import { useT } from '../../i18n'
import { isApp } from '../../lib/platform'
import { ROUGH_PIN_METRES } from '../../lib/addressPin'
import { useSalonSearch } from '../../store/salonSearch'
import { filtersOn } from '../../lib/salonFilters'
import { tidySearch } from '../../lib/salonSearch'

/**
 * Home: a greeting by the time of day in India, the verify-your-email banner while the email is pending, the
 * customer's next booking with "Book again" (see YourBooking), the live categories (no tabs while only Salon is
 * open), then the salons near the customer. While they search, or have a chip or filter on, everything above the search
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
  // Kept in the page, not taken out: what is open or dismissed in them stays as it was
  const aside = searching ? 'hidden' : 'contents'

  return (
    <Page>
      {/* Help, the bell and the language are in the top bar (AppHeader) */}
      <div className={searching ? 'sr-only' : 'flex flex-col gap-1'}>
        <h1 className="font-display text-xl font-bold min-[400px]:text-2xl">{first ? t('home.greetingWithName', { greeting: hello, name: first }) : hello}</h1>
        <p className="text-muted">{t('home.subtitle')}</p>
      </div>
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
      <div className={aside}>
        <YourBooking />
      </div>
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
      {tab === 'salon' && (
        <>
          <PlaceChips />
          <SwitchedNote />
        </>
      )}
      {tab === 'salon' && chosen ? (
        <>
          <PlaceBar chosen={chosen} />
          <SalonList lat={chosen.lat} lng={chosen.lng} />
        </>
      ) : tab === 'salon' ? (
        <LocationGate>
          {(place) => (
            <>
              <LocationBar />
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
              <SalonList lat={place.lat} lng={place.lng} />
            </>
          )}
        </LocationGate>
      ) : null}
      </BannerStack>
    </Page>
  )
}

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
        top.current = document.getElementById('salon-search')?.getBoundingClientRect().top ?? null
      }),
    [],
  )
  useLayoutEffect(() => {
    if (before.current === searching) return
    before.current = searching
    if (searching) window.scrollTo(0, 0)
    else if (top.current !== null) {
      const now = document.getElementById('salon-search')?.getBoundingClientRect().top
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

/** GPS this close needs no "accurate to" on the bar. */
const PRECISE_METRES = 100

/** How long "Showing salons near …" stays. */
const SWITCHED_NOTE_MS = 4000

/** "Change" as a plain link: the address beside it keeps the room. */
function ChangeLink() {
  const t = useT()
  return <span className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-link">{t('common.change')}</span>
}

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

/** Salons near a saved place, and the way to pick another (or the current location). One line. */
function PlaceBar({ chosen }: { chosen: ChosenPlace }) {
  const t = useT()
  // The place's name is bold inside the sentence: the sentence is one text, split where the name goes
  const [nearBefore, nearAfter = ''] = t('home.nearPlace').split('{place}')
  return (
    <Link
      to="/places"
      className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-1"
      aria-label={t('home.placeBarLabel', { place: chosen.label, area: chosen.short })}
    >
      <span className="min-w-0 truncate text-sm">
        <span aria-hidden>⌂ </span>{nearBefore}<span className="font-semibold">{chosen.label}</span>{nearAfter}
        <span className="text-muted"> · {chosen.short}</span>
      </span>
      <ChangeLink />
    </Link>
  )
}

function LocationBar() {
  const t = useT()
  const { place, finding, error, locate, switchTo } = useLocationStore()
  // Found again: said, also when it is the same place as before (nothing else on the screen changes then)
  const findAgain = async () => {
    await locate()
    if (useLocationStore.getState().error === null) switchTo(null)
  }
  const [now] = useState(() => Date.now())
  // Where that is, in words (only for a point close enough to mean something: a laptop's guess isn't)
  const near = useAddressNear(place?.lat ?? 0, place?.lng ?? 0, place !== null && place.accuracy <= ROUGH_METRES)
  const [wholeAddress, setWholeAddress] = useState(false)
  if (!place) return null
  const minutes = Math.round((now - place.at) / 60_000)
  // Accurate GPS (most phones outdoors) needs no number, a fresh fix no age
  const details = [
    place.accuracy > PRECISE_METRES &&
      (place.accuracy < 1000 ? t('home.accuracyMetres', { metres: String(place.accuracy) }) : t('home.accuracyKm', { km: Math.round(place.accuracy / 1000) })),
    minutes >= 30 && (minutes < 120 ? t('home.agoMinutes', { minutes }) : t('home.agoHours', { hours: Math.round(minutes / 60) })),
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <div className="flex flex-col gap-2">
    {error && (
      <Banner tone="warn">
        {error === 'denied'
          ? t(isApp() ? 'home.locationBlockedApp' : 'home.locationBlocked')
          : t('home.locationNotUpdated')}
      </Banner>
    )}
    {/* One line; with large text the address keeps some room and the buttons go under it */}
    <div className="flex flex-wrap items-center justify-end gap-x-2 rounded-xl border border-line bg-surface px-3 py-1">
      <span aria-hidden className="text-sm">⌖</span>
      {/* One line: the address, or "Current location" while address search has none, cut short; a tap shows all of it,
          with how good the fix is. Looking again is said here too, so nothing on the line moves */}
      <button
        type="button"
        aria-expanded={wholeAddress}
        onClick={() => setWholeAddress((w) => !w)}
        className={`min-h-11 min-w-[5rem] flex-1 text-left text-sm ${wholeAddress ? 'break-words' : 'truncate'}`}
      >
        {finding ? (
          t('home.updating')
        ) : (
          <>
            {!(wholeAddress && !near.data) && <span className="sr-only">{t('home.nearCurrentLocation')}{near.data && ': '}</span>}
            {near.data ?? (wholeAddress ? t('home.nearCurrentLocation') : <span aria-hidden>{t('home.chipCurrent')}</span>)}
          </>
        )}
        {wholeAddress && details && <span className="block text-muted">{details}</span>}
      </button>
      <button type="button" onClick={() => void findAgain()} disabled={finding} className="min-h-11 shrink-0 text-sm font-semibold whitespace-nowrap text-link disabled:opacity-50">
        {t('home.update')}
      </button>
      <span className="flex shrink-0 items-center">
        <Link to="/places" aria-label={t('home.changePlaceLabel')}>
          <ChangeLink />
        </Link>
      </span>
    </div>
    </div>
  )
}
