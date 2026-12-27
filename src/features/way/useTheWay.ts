import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { askTheWay, useDirectionsTakenBack, useDirectionsYes, useSetDirectionsYes, type TheWay } from '../../api/directions'
import { ApiError } from '../../api/errors'
import { metresBetween } from '../../lib/addressPin'
import { GOOGLE_MAPS_KEY } from '../../lib/config'
import { useGoogleMap, type GoogleMaps, type Point } from '../../lib/googleMap'
import { useMyPlace, type MyPlace, type PlaceProblem } from '../../lib/useMyPlace'
import { useOnline } from '../../lib/useOnline'
import { bearing, metresFromLine, NEAR_ENDS_METRES, NEAR_METRES, OFF_WAY_METRES, pointsOf, ROUGH_METRES } from '../../lib/way'
import { useSession } from '../../store/session'
import { guideDone, markGuideDone } from '../guide/once'

/** A first answer less exact than ROUGH_METRES waits this long for a better one before the way is asked for (each asking is paid). */
const BETTER_MS = 5_000
/** A map that Google hasn't drawn by then counts as not loaded. */
const DRAWN_MS = 20_000

/** Answers after which asking again can't help now: only the address is left. */
const FINAL = new Set(['DIRECTIONS_OFF', 'DIRECTIONS_LIMIT', 'NO_ROUTE', 'SALON_NOT_FOUND', 'VALIDATION_FAILED'])

export type WayView =
  /** Its address only: they said no to Google, or the salon has no point on the map */
  | 'address'
  | 'loading'
  | 'way'
  /** The salon on the map; the phone doesn't say where it is */
  | 'noPlace'
  | 'near'
  | 'failed'
  | 'offline'

export interface Way {
  view: WayView
  maps: GoogleMaps | null
  /** The map is drawn before the way is asked for: a key Google refuses shows only then, and nothing is sent or paid for in vain */
  mapFirst: boolean
  mapDrawn: () => void
  at: MyPlace | null
  way: (TheWay & { points: Point[] }) | null
  /** In a straight line, our own sum: for when there is no way */
  straight: { metres: number; degrees: number } | null
  problem: PlaceProblem | null
  rough: boolean
  left: boolean
  redrawing: boolean
  /** The new way didn't come; the old one is still drawn */
  redrawFailed: boolean
  online: boolean
  canRetry: boolean
  retry: () => void
  drawAgain: () => void
  findMe: () => void
  consent: { open: boolean; offer: boolean; busy: boolean; error: unknown; ask: () => void; yes: () => void; no: () => void }
}

/**
 * Everything the screen "the way to the salon" knows. The yes to Google first; then the map and the phone's place side by side; then,
 * once, the way. The way and the place live in this screen's memory and are gone with it.
 */
export function useTheWay(salonId: string, salon: Point | null): Way {
  const online = useOnline()
  const user = useSession((s) => s.user?.id)
  const withGoogle = GOOGLE_MAPS_KEY !== ''
  const yes = useDirectionsYes(withGoogle)
  const setYes = useSetDirectionsYes()
  const takenBack = useDirectionsTakenBack()
  const allowed = withGoogle ? yes.data?.allowed : undefined
  const { maps, failed: mapFailed, retry: retryMap } = useGoogleMap(allowed === true && salon !== null)
  // Without Google the place stays on the phone: it only tells how far and which way
  const { at, problem, again: findMe } = useMyPlace(salon !== null && (allowed === true || !withGoogle || (allowed === undefined && !online)))

  const [way, setWay] = useState<(TheWay & { points: Point[] }) | null>(null)
  const [failure, setFailure] = useState<'final' | 'again' | null>(null)
  const [asking, setAsking] = useState(false)
  const [wanted, setWanted] = useState(true)
  const [waited, setWaited] = useState(false)

  const metres = at && salon ? metresBetween(at, salon) : null
  const exact = at !== null && at.accuracy <= ROUGH_METRES
  const [near, setNear] = useState(false)
  const nearNow = metres !== null && (near ? metres < NEAR_ENDS_METRES : exact && metres < NEAR_METRES)
  if (nearNow !== near) setNear(nearNow)

  const waiting = at !== null && !exact && !waited
  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => setWaited(true), BETTER_MS)
    return () => clearTimeout(timer)
  }, [waiting])

  const here = useRef(true)
  useEffect(() => {
    here.current = true
    return () => {
      here.current = false
    }
  }, [])
  const [asked, setAsked] = useState(false)
  const { mutate: saveYes, reset: resetYes } = setYes
  const { refetch: readYes } = yes

  const [drawn, setDrawn] = useState(false)
  const mapDrawn = useCallback(() => setDrawn(true), [])
  const mapFirst = allowed === true && maps !== null && at !== null && (exact || waited) && salon !== null && online && !nearNow && failure === null
  const undrawn = mapFirst && !drawn
  useEffect(() => {
    if (!undrawn) return
    const timer = setTimeout(() => setFailure('again'), DRAWN_MS)
    return () => clearTimeout(timer)
  }, [undrawn])
  const ready = wanted && !asking && mapFirst && drawn
  useEffect(() => {
    if (!ready || !at) return
    setWanted(false)
    setAsking(true)
    askTheWay({ fromLat: at.lat, fromLng: at.lng, salonId })
      .then(
        (w) => {
          if (!here.current) return
          setWay({ ...w, points: pointsOf(w.line) })
          setFailure(null)
        },
        (e: unknown) => {
          if (!here.current) return
          const code = e instanceof ApiError ? e.code : ''
          // A way drawn before stays when only the new one didn't come
          if (code === 'DIRECTIONS_YES_NEEDED') {
            setWay(null)
            // Taken back on another phone: the yes kept here is over at once, so nothing is asked for before a new one
            takenBack()
            setWanted(true)
            setAsked(true)
          } else setFailure(FINAL.has(code) ? 'final' : 'again')
        },
      )
      .finally(() => here.current && setAsking(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- asked once when all is there; a moving phone asks nothing
  }, [ready, salonId])

  const again = useCallback(() => {
    setFailure(null)
    setWanted(true)
  }, [])
  const retry = useCallback(() => {
    again()
    retryMap()
    if (problem) findMe()
    if (allowed === undefined) void readYes()
  }, [again, retryMap, problem, findMe, allowed, readYes])

  const points = way?.points
  const left = useMemo(() => exact && points !== undefined && at !== null && metresFromLine(at, points) > OFF_WAY_METRES, [exact, points, at])

  const never = !withGoogle || mapFailed === 'never' || failure === 'final'
  const view: WayView =
    !salon || allowed === false ? 'address'
    : nearNow ? 'near'
    : way && maps ? 'way'
    : !online ? 'offline'
    : !withGoogle || mapFailed || failure || (yes.isError && allowed === undefined) ? 'failed'
    : problem ? (maps ? 'noPlace' : 'loading')
    : 'loading'

  const declined = guideDone(user, 'addressOnly')
  const [closed, setClosed] = useState(false)
  return {
    view, maps, mapFirst, mapDrawn, at, way, problem, online,
    straight: at && salon && metres !== null ? { metres, degrees: bearing(at, salon) } : null,
    rough: at !== null && !exact,
    left,
    redrawing: asking && way !== null,
    redrawFailed: failure !== null && way !== null,
    canRetry: view === 'offline' || !never,
    retry,
    drawAgain: again,
    findMe,
    consent: {
      open: salon !== null && allowed === false && (asked || (!declined && !closed)),
      offer: salon !== null && allowed === false,
      busy: setYes.isPending,
      error: setYes.error,
      ask: () => setAsked(true),
      yes: () => saveYes(true, { onSuccess: () => setAsked(false) }),
      no: () => {
        // Remembered: the sheet comes by itself once, afterwards the button on the screen opens it
        markGuideDone(user, 'addressOnly')
        resetYes()
        setClosed(true)
        setAsked(false)
      },
    },
  }
}
