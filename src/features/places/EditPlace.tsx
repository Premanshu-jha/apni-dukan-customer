import { useEffect, useRef, useState } from 'react'
import { useLocation as useRouterLocation, useNavigate, useParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { fieldError, isApiError, messageOf } from '../../api/errors'
import {
  chosenOf,
  MAX_PLACES,
  placeKeys,
  placeLabel,
  placesApi,
  refreshPlaces,
  usePlaces,
  type PlaceIn,
  type PlaceKind,
  type Precision,
  type SavedPlace,
} from '../../api/places'
import { LineIcon } from '../../components/LineIcon'
import { PinMap } from '../../components/PinMap'
import { LOADER } from '../../components/movements'
import { Banner, Button, Card, Chip, EmptyState, ErrorState, Field, FirstHalfSecond, Loading, Page } from '../../components/ui'
import {
  ADDRESS_FIELDS,
  addressProblems,
  addressSearchOff,
  canSearchAddress,
  searchQuery,
  filledText,
  fillEmpty,
  insideIndia,
  locateOnce,
  markAddressSearchOff,
  metresBetween,
  precisionHint,
  ROUGH_PIN_METRES,
  round6,
  searchFailure,
  searchMessageText,
  type SearchMessage,
  zoomFor,
  type Fix,
  type LocateError,
} from '../../lib/addressPin'
import { useGoogleMap } from '../../lib/googleMap'
import { goBack, screensBehind } from '../../lib/nav'
import { isApp } from '../../lib/platform'
import { forgetPlaceDraft, PLACE_DRAFT_KEY, permissionState, useLocation } from '../../store/location'
import { LocationGuide } from '../location/LocationGate'
import { useT } from '../../i18n'

interface Form {
  kind: PlaceKind
  name: string
  addressLine: string
  area: string
  city: string
  pincode: string
}

/** The pin: where it is, the GPS fix it came from (if it did), how close the map starts, and each placing. */
interface Pin {
  lat: number
  lng: number
  gps: Fix | null
  zoom: number
  placement: number
}

/** Each kind's chip; the label is a text key, translated where it shows. */
const KINDS: { kind: PlaceKind; labelKey: string }[] = [
  { kind: 'HOME', labelKey: 'places.kindHome' },
  { kind: 'WORK', labelKey: 'places.kindWork' },
  { kind: 'OTHER', labelKey: 'places.kindOther' },
]

/** /places/new, or /places/:id to change one. */
export function EditPlace() {
  const t = useT()
  const { id } = useParams()
  const places = usePlaces()
  // The place as it was when the form opened: deleted on another phone meanwhile, the form stays (Save then offers
  // to save it as a new place) instead of vanishing with what was typed
  const [opened, setOpened] = useState<SavedPlace | undefined>(undefined)
  const found = id ? places.data?.find((p) => p.id === id) : undefined
  if (found && opened?.id !== found.id) setOpened(found)
  const back = screensBehind() > 0 ? true : '/places'
  const title = id ? t('places.changePlaceTitle') : t('places.addAddress')
  if (places.isPending) return <Page back={back} title={title}><Loading /></Page>
  if (places.isError && !places.data) {
    return (
      <Page back={back} title={title}>
        <ErrorState message={messageOf(places.error)} onRetry={() => places.refetch()} />
      </Page>
    )
  }
  const existing = found ?? (opened?.id === id ? opened : undefined)
  if (id && !existing) {
    return (
      <Page back={back} title={t('places.changePlaceTitle')}>
        <EmptyState title={t('places.notSavedTitle')} body={t('places.notSavedBody')} />
      </Page>
    )
  }
  if (!id && places.data.length >= MAX_PLACES) {
    return (
      <Page back={back} title={title}>
        <EmptyState title={t('places.fullTitle', { max: MAX_PLACES })} body={t('places.fullBody')} />
      </Page>
    )
  }
  // A fresh form for each place (the key), filled from it once
  return <PlaceForm key={id ?? 'new'} existing={existing ?? null} all={places.data} />
}

/** A new place's form as typed, kept in this tab (a reload doesn't lose it); forgotten on save and on sign-out. */
interface Draft {
  form: Form
  pin: Pin | null
}

function readDraft(): Draft | null {
  try {
    const raw = window.sessionStorage.getItem(PLACE_DRAFT_KEY)
    return raw ? (JSON.parse(raw) as Draft) : null
  } catch {
    return null
  }
}

/** A new place's kind: Home if there's none yet, then Work, then Other. */
/** The place in the list is the one being saved (its first answer was lost). */
function sameAs(p: SavedPlace, b: PlaceIn): boolean {
  const tidy = (v: string | null | undefined) => (v ?? '').replace(/\s+/g, ' ').trim()
  return (
    p.kind === b.kind &&
    tidy(p.name) === tidy(b.name) &&
    tidy(p.addressLine) === tidy(b.addressLine) &&
    tidy(p.area) === tidy(b.area) &&
    tidy(p.city) === tidy(b.city) &&
    p.pincode === b.pincode &&
    Math.abs(p.latitude - b.latitude) < 1e-6 &&
    Math.abs(p.longitude - b.longitude) < 1e-6
  )
}

function firstFreeKind(all: SavedPlace[]): PlaceKind {
  if (!all.some((p) => p.kind === 'HOME')) return 'HOME'
  if (!all.some((p) => p.kind === 'WORK')) return 'WORK'
  return 'OTHER'
}

/**
 * The address and the pin, set like a salon's address at registration: "Use current location" puts the pin at the
 * phone's GPS point and fills the empty fields from the address there; "Find on map" puts it at the typed address.
 * Either way the customer drags it where it belongs (or taps the map). The last thing done wins: a slow answer to an
 * older tap never moves the pin or undoes a drag.
 */
function PlaceForm({ existing, all }: { existing: SavedPlace | null; all: SavedPlace[] }) {
  const t = useT()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const routerLocation = useRouterLocation()
  // Read once: the history entry keeps its state through Back and a reload, where "Save as Home" must not start
  // afresh again (the draft typed since comes back instead, and the GPS isn't asked for a second time)
  const [opened] = useState(() => routerLocation.state as { from?: string; kind?: PlaceKind; useGps?: boolean } | null)
  const from = opened?.from
  /** Opened as "＋ Add Home" or "Save as Home": a fresh Home (not an older draft), while Home is still free. */
  const asKind = !existing && opened?.kind && !all.some((p) => p.kind === opened.kind && p.kind !== 'OTHER') ? opened.kind : null
  const chosen = useLocation((s) => s.chosen)
  const choose = useLocation((s) => s.choose)
  const switchTo = useLocation((s) => s.switchTo)
  const [draft] = useState(() => (existing || asKind ? null : readDraft()))
  const [form, setForm] = useState<Form>(() =>
    existing
      ? { kind: existing.kind, name: existing.name ?? '', addressLine: existing.addressLine, area: existing.area, city: existing.city, pincode: existing.pincode }
      : (draft?.form ?? { kind: asKind ?? firstFreeKind(all), name: '', addressLine: '', area: '', city: '', pincode: '' }),
  )
  const [pin, setPin] = useState<Pin | null>(() =>
    existing ? { lat: existing.latitude, lng: existing.longitude, gps: null, zoom: 18, placement: 0 } : (draft?.pin ?? null),
  )
  // Loaded once there is a pin to show. Without a key, or when it doesn't load, the place is saved all the same
  const map = useGoogleMap(pin !== null)
  /** Saving a change found the place deleted on another phone: offer to save it as a new one. */
  const [gone, setGone] = useState(false)
  const [locating, setLocating] = useState(false)
  const [locError, setLocError] = useState<LocateError | null>(null)
  const [blocked, setBlocked] = useState(false)
  const [searching, setSearching] = useState(false)
  // Kept as a key, worded when drawn: it follows a language change
  const [searchError, setSearchError] = useState<SearchMessage | null>(null)
  const [searchHidden, setSearchHidden] = useState(addressSearchOff)
  /** How exact the pin from the address is; null once GPS, a drag or a later edit took over. */
  const [found, setFound] = useState<Precision | null>(null)
  const [addressChanged, setAddressChanged] = useState(false)
  const [needFields, setNeedFields] = useState(false)
  const [filled, setFilled] = useState(false)
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [askDelete, setAskDelete] = useState(false)
  const latest = useRef(0)
  const formNow = useRef(form)
  useEffect(() => {
    formNow.current = form
  }, [form])

  useEffect(() => {
    void permissionState().then((s) => setBlocked(s === 'denied'))
  }, [locError])

  // A new place: what is typed survives a reload of this tab (only once something was typed or placed)
  const [startForm] = useState(form)
  useEffect(() => {
    if (existing || (form === startForm && pin === null)) return
    try {
      window.sessionStorage.setItem(PLACE_DRAFT_KEY, JSON.stringify({ form, pin } satisfies Draft))
    } catch {
      /* storage blocked: the form lives only on screen */
    }
  }, [existing, form, pin, startForm])

  // "Save as Home" from Home: the phone's location is taken at once (as if "Use current location" was tapped), once
  const gpsAsked = useRef(false)
  useEffect(() => {
    if (opened?.kind || opened?.useGps) {
      // Forget the one-time ask on this history entry (its `from` stays, for where saving goes back to)
      void navigate(routerLocation.pathname + routerLocation.search, { replace: true, state: opened.from ? { from: opened.from } : null })
    }
    if (gpsAsked.current || existing || !opened?.useGps || pin !== null) return
    gpsAsked.current = true
    void locate()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the screen opens
  }, [])
  // Left the screen: an answer still on its way (GPS, the address at the point) is for nobody, and costs a lookup
  // (set again on every mount: dev's StrictMode leaves and comes back once, and the answer is still wanted then)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  /** The last Find on map went without a house line (the area stood in): typing it now doesn't move the pin. */
  const searchedWithoutHouse = useRef(false)

  // Home and Work are one each: taken by another of this person's places
  const takenBy = (k: PlaceKind) => (k === 'OTHER' ? undefined : all.find((p) => p.kind === k && p.id !== existing?.id))
  const problems: Partial<Record<keyof Form, string>> = { ...addressProblems(form) }
  if (form.kind === 'OTHER' && form.name.trim().length < 2) problems.name = t('places.nameNeeded')
  const show = (k: keyof Form) => (touched ? problems[k] : undefined) ?? fieldError(error, k)

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    setForm((f) => ({ ...f, [k]: value }))
    setError(null)
    if ((ADDRESS_FIELDS as readonly string[]).includes(k)) {
      setNeedFields(false)
      setSearchError(null)
      // Adding the house line after a search by area doesn't need another search (nor another Google lookup)
      if (found && !(k === 'addressLine' && searchedWithoutHouse.current)) {
        setFound(null)
        setAddressChanged(true)
      }
    }
  }

  function place(lat: number, lng: number, gps: Fix | null, zoom: number) {
    setPin((p) => ({ lat, lng, gps, zoom, placement: (p?.placement ?? 0) + 1 }))
  }

  function moveByHand(lat: number, lng: number) {
    latest.current++
    setPin((p) => (p ? { ...p, lat, lng } : p))
    setFound(null)
    setAddressChanged(false)
  }

  async function locate() {
    const tap = ++latest.current
    setLocating(true)
    setLocError(null)
    try {
      const fix = await locateOnce()
      if (tap !== latest.current || !alive.current) return
      place(fix.lat, fix.lng, fix, 18)
      setFound(null)
      setSearchError(null)
      setAddressChanged(false)
      setFilled(false)
      // Only worth asking while an address field is still empty
      if (ADDRESS_FIELDS.some((k) => !formNow.current[k].trim())) void fillFromPoint(fix, tap)
    } catch (e) {
      if (tap === latest.current) setLocError(e as LocateError)
    } finally {
      setLocating(false)
    }
  }

  /** The address at the GPS point fills the empty fields; quiet when it fails (the customer can still type). */
  async function fillFromPoint(fix: Fix, tap: number) {
    if (addressSearchOff()) return
    try {
      const at = await placesApi.reverseGeocode(round6(fix.lat), round6(fix.lng))
      if (tap !== latest.current || !alive.current) return
      if (fillEmpty(formNow.current, at) === formNow.current) return
      setForm((f) => fillEmpty(f, at))
      setFilled(true)
    } catch (e) {
      if (isApiError(e, 'GEOCODING_OFF')) {
        markAddressSearchOff()
        setSearchHidden(true)
      }
    }
  }

  async function searchAddress() {
    if (!canSearchAddress(form)) {
      setNeedFields(true)
      return
    }
    const tap = ++latest.current
    setSearching(true)
    setSearchError(null)
    setNeedFields(false)
    setFilled(false)
    const sent = { addressLine: form.addressLine.trim(), area: form.area.trim(), city: form.city.trim(), pincode: form.pincode.trim() }
    try {
      const asked = searchQuery(sent)
      const at = await placesApi.geocode(asked)
      if (tap !== latest.current || !alive.current) return
      place(at.latitude, at.longitude, null, zoomFor(at.precision))
      searchedWithoutHouse.current = asked.addressLine !== sent.addressLine
      const edited = ADDRESS_FIELDS.some((k) => formNow.current[k].trim() !== sent[k] && !(k === 'addressLine' && searchedWithoutHouse.current))
      setFound(edited ? null : at.precision)
      setAddressChanged(edited)
      setLocError(null)
    } catch (e) {
      if (tap !== latest.current || !alive.current) return
      const failure = searchFailure(e)
      setFound(null)
      setAddressChanged(false)
      if (failure.hide) {
        setSearchHidden(true)
        // The button that was tapped is gone: on to the way that is left (or the card's heading when the steps to turn
        // location on show instead)
        requestAnimationFrame(() => (document.getElementById('use-current-location') ?? document.getElementById('place-map'))?.focus())
      } else setSearchError(failure.message)
    } finally {
      setSearching(false)
    }
  }

  /** Save tapped with something to put right: focus goes to the first thing, so it is seen (and heard). */
  function focusFirstProblem() {
    const order: [boolean, string][] = [
      [takenBy(form.kind) !== undefined, 'kind-label'],
      [!!problems.name, 'place-name'],
      [!!problems.addressLine, 'address'],
      [!!problems.area, 'area'],
      [!!problems.city, 'city'],
      [!!problems.pincode, 'pincode'],
      [!pin || !insideIndia(pin.lat, pin.lng), 'place-map'],
    ]
    const first = order.find(([bad]) => bad)
    if (first) requestAnimationFrame(() => document.getElementById(first[1])?.focus())
  }

  /** A new place saved: it is picked, and the customer goes back to where the list was opened from (or Home). */
  function savedNew(saved: SavedPlace) {
    forgetPlaceDraft()
    switchTo(chosenOf(saved))
    if (from === 'places' && screensBehind() >= 2) goBack(navigate, '/', 2)
    else navigate('/', { replace: true })
  }

  async function save(asNew = false) {
    setTouched(true)
    setError(null)
    if (Object.keys(problems).length || !pin || !insideIndia(pin.lat, pin.lng) || takenBy(form.kind)) {
      focusFirstProblem()
      return
    }
    const body: PlaceIn = {
      kind: form.kind,
      ...(form.kind === 'OTHER' ? { name: form.name.trim() } : {}),
      addressLine: form.addressLine.trim(),
      area: form.area.trim(),
      city: form.city.trim(),
      pincode: form.pincode.trim(),
      latitude: round6(pin.lat),
      longitude: round6(pin.lng),
    }
    const adding = !existing || asNew
    setBusy(true)
    try {
      const saved = adding ? await placesApi.add(body) : await placesApi.update(existing.id, body)
      qc.setQueryData<SavedPlace[]>(placeKeys.all, (old) =>
        old ? (adding ? [...old, saved] : old.map((p) => (p.id === saved.id ? saved : p))) : old,
      )
      void refreshPlaces(qc)
      if (adding) {
        if (existing && chosen?.id === existing.id) choose(null)
        savedNew(saved)
      } else {
        if (chosen?.id === saved.id) choose(chosenOf(saved))
        goBack(navigate, '/places')
      }
    } catch (e) {
      // The first tap's answer was lost but it was saved: the same place is in the list now, so it is done
      if (adding && isApiError(e) && (e.status === 0 || isApiError(e, 'PLACE_KIND_TAKEN'))) {
        const list = await qc.fetchQuery({ queryKey: placeKeys.all, queryFn: placesApi.list, staleTime: 0 }).catch(() => null)
        const same = list?.find((p) => sameAs(p, body) && (!existing || p.id !== existing.id))
        if (same) {
          savedNew(same)
          return
        }
      }
      setError(e)
      if (isApiError(e, 'PLACE_NOT_FOUND')) setGone(true)
      // Changed or deleted on another phone meanwhile, or a Home saved there: read the list again
      if (isApiError(e, 'PLACE_NOT_FOUND') || isApiError(e, 'PLACE_KIND_TAKEN') || isApiError(e, 'TOO_MANY_PLACES')) {
        void refreshPlaces(qc)
      }
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!existing) return
    setBusy(true)
    setError(null)
    try {
      await placesApi.remove(existing.id)
      if (chosen?.id === existing.id) choose(null)
      qc.setQueryData<SavedPlace[]>(placeKeys.all, (old) => old?.filter((p) => p.id !== existing.id))
      void refreshPlaces(qc)
      goBack(navigate, '/places')
    } catch (e) {
      setError(e)
      setAskDelete(false)
    } finally {
      setBusy(false)
    }
  }

  const moved = pin?.gps ? metresBetween(pin.gps, pin) : 0
  const fieldKeys: (keyof Form)[] = ['name', 'addressLine', 'area', 'city', 'pincode']
  const generalError = error && !fieldKeys.some((k) => fieldError(error, k)) ? messageOf(error) : null
  const taken = takenBy(form.kind)

  return (
    <Page back={screensBehind() > 0 ? true : '/places'} title={existing ? t('places.changeTitle', { place: placeLabel(existing) }) : t('places.addAddress')}>
      <Card className="flex flex-col gap-3">
        <p className="font-medium outline-none" id="kind-label" tabIndex={-1}>
          {t('places.saveAs')}
        </p>
        <div className="flex flex-wrap gap-2" role="group" aria-labelledby="kind-label">
          {KINDS.map(({ kind, labelKey }) => (
            <Chip key={kind} selected={form.kind === kind} onClick={() => { setForm((f) => ({ ...f, kind })); setError(null) }}>
              {t(labelKey)}
            </Chip>
          ))}
        </div>
        {taken && (
          <p className="text-sm text-warn" role="status">
            {form.kind === 'HOME'
              ? t('places.homeTaken', { address: taken.addressLine })
              : t('places.workTaken', { address: taken.addressLine })}
          </p>
        )}
        {form.kind === 'OTHER' && (
          <Field id="place-name" label={t('places.nameLabel')} placeholder={t('places.namePlaceholder')} value={form.name} onChange={set('name')} maxLength={30} error={show('name')} />
        )}
      </Card>

      <Card className="flex flex-col gap-4">
        <Field id="address" label={t('places.addressLineLabel')} value={form.addressLine} onChange={set('addressLine')} maxLength={200} autoComplete="address-line1" error={show('addressLine')} />
        <Field id="area" label={t('places.areaLabel')} value={form.area} onChange={set('area')} maxLength={100} error={show('area')} />
        <div className="grid grid-cols-2 gap-3">
          <Field id="city" label={t('places.cityLabel')} value={form.city} onChange={set('city')} maxLength={60} autoComplete="address-level2" error={show('city')} />
          <Field id="pincode" label={t('places.pincodeLabel')} inputMode="numeric" value={form.pincode} onChange={set('pincode')} maxLength={6} autoComplete="postal-code" error={show('pincode')} />
        </div>
      </Card>

      <Card className="flex flex-col gap-3">
        <div>
          <p id="place-map" tabIndex={-1} className="font-semibold outline-none">
            {t('places.onTheMap')}
          </p>
          <p className="text-sm text-muted">
            {searchHidden
              ? t(map.failed === 'never' ? 'places.useCurrentLocation' : 'places.mapHintNoSearch')
              : t(map.failed === 'never' ? 'places.noMapHint' : 'places.mapHint')}{' '}
            {t('places.pinPrivacy')}
          </p>
        </div>
        {!searchHidden && (
          <Button
            variant="secondary"
            progress={LOADER} busy={searching}
            disabled={locating}
            aria-disabled={!canSearchAddress(form) || undefined}
            className={canSearchAddress(form) ? '' : 'opacity-50'}
            onClick={searchAddress}
            aria-describedby={needFields ? 'address-search-needs' : undefined}
          >
            {t('places.findOnMap')}
          </Button>
        )}
        <div aria-live="polite" className="flex flex-col gap-2 empty:hidden">
          {needFields && (
            <p id="address-search-needs" className="text-sm text-muted">
              {t('places.needFields')}
            </p>
          )}
          {filled && <Banner tone="info" live={false}>{filledText()}</Banner>}
          {searchError && <Banner tone="warn" live={false}>{searchMessageText(searchError)}</Banner>}
          {/* "Check the pin" only where there is one to see */}
          {found && !(map.failed && found === 'EXACT') && <Banner tone={found === 'EXACT' ? 'info' : 'warn'} live={false}>{precisionHint(found)}</Banner>}
          {addressChanged && <Banner tone="info" live={false}>{t('places.addressChanged')}</Banner>}
          {locError === 'timeout' && <Banner tone="warn" live={false}>{t('places.locTimeout')}</Banner>}
          {locError === 'unavailable' && <Banner tone="warn" live={false}>{t('places.locUnavailable')}</Banner>}
          {locError === 'unsupported' && <Banner tone="warn" live={false}>{t('places.locUnsupported')}</Banner>}
        </div>
        {pin && (
          <>
            {/* Said before the map, every time: the pin is the thing to get right */}
            {!map.failed && <p className="flex items-start gap-2.5 rounded-xl bg-raised px-3 py-2.5 text-[0.9375rem] leading-snug font-semibold">
              <span className="shrink-0 text-link">
                <LineIcon name="pin" />
              </span>
              {t('places.dragPinExact')}
            </p>}
            {map.failed ? (
              <Banner tone="warn">
                {t('places.mapFailed')}{' '}
                {map.failed === 'retry' && (
                  <button type="button" className="underline" onClick={map.retry}>
                    {t('common.retry')}
                  </button>
                )}
                {/* Google's own words for a point its search gave, shown without its map */}
                {found && (
                  <span translate="no" lang="en" className="mt-1 block font-sans text-sm whitespace-nowrap text-white">
                    Google Maps
                  </span>
                )}
              </Banner>
            ) : map.maps ? (
              <PinMap maps={map.maps} lat={pin.lat} lng={pin.lng} zoom={pin.zoom} placement={pin.placement} onMove={moveByHand} />
            ) : (
              <Loading label={t('places.loadingMap')} />
            )}
            {(pin.gps || moved > 0) && (
              <p className="text-sm text-muted">
                {pin.gps && t('places.gpsAccuracy', { metres: String(pin.gps.accuracy) })}
                {pin.gps && moved > 0 && ' '}
                {moved > 0 && t('places.movedFromGps', { metres: String(moved) })}
              </p>
            )}
            {pin.gps && pin.gps.accuracy > ROUGH_PIN_METRES && (
              <Banner tone="warn">{t('places.roughPin')}</Banner>
            )}
            {!insideIndia(pin.lat, pin.lng) && <Banner tone="bad">{t('places.pinOutsideIndia')}</Banner>}
          </>
        )}
        {(locError === 'denied' || (!pin && blocked)) && searchHidden ? (
          // No address search either: the only way is to turn location on
          <LocationGuide onRetry={locate} />
        ) : locError === 'denied' || (!pin && blocked) ? (
          <>
            <Banner tone="warn">{t(isApp() ? 'places.locBlockedApp' : 'places.locBlocked')}</Banner>
            <Button id="use-current-location" variant="secondary" disabled={searching} onClick={locate}>
              {t('places.tryLocationAgain')}
            </Button>
          </>
        ) : (
          // Secondary: "Save address" is the one main button here
          <Button id="use-current-location" variant="secondary" progress={LOADER} busy={locating} disabled={searching} onClick={locate}>
            {pin?.gps ? t('places.takeLocationAgain') : t('places.useCurrentLocation')}
          </Button>
        )}
        {touched && !pin && <p className="text-sm text-bad">{t('places.pinNeeded')}</p>}
      </Card>

      {gone ? (
        <Banner tone="bad">
          {t('places.deletedElsewhere')}{' '}
          <button type="button" className="underline" disabled={busy} onClick={() => save(true)}>
            {t('places.saveAsNew')}
          </button>
        </Banner>
      ) : (
        generalError && <Banner tone="bad">{generalError}</Banner>
      )}
      <Button progress={LOADER} busy={busy} disabled={askDelete} onClick={() => save()}>
        {existing ? t('places.saveChanges') : t('places.saveAddress')}
      </Button>
      {existing &&
        (askDelete ? (
          <FirstHalfSecond>
            <Card className="flex flex-col gap-2 group-data-[too-soon]/scrim:outline-3 group-data-[too-soon]/scrim:-outline-offset-3 group-data-[too-soon]/scrim:outline-brand">
              <p className="text-sm">{t('places.deleteConfirm', { place: placeLabel(existing) })}</p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="danger" progress={LOADER} busy={busy} onClick={remove}>
                  {t('places.yesDelete')}
                </Button>
                <Button variant="secondary" disabled={busy} onClick={() => setAskDelete(false)}>
                  {t('places.keepIt')}
                </Button>
              </div>
            </Card>
          </FirstHalfSecond>
        ) : (
          <Button variant="ghost" className="text-bad" disabled={busy} onClick={() => setAskDelete(true)}>
            {t('places.deletePlace')}
          </Button>
        ))}
    </Page>
  )
}
