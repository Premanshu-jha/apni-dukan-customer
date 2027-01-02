import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { isApiError, salonReadMessage } from '../../api/errors'
import type { useSalonBarbers } from '../../api/salons'
import type { BarberCard as Barber, BarberChoice, BestAt } from '../../api/types'
import { LineIcon } from '../../components/LineIcon'
import { STEP_BACK } from '../../components/movements'
import { Button, Sheet } from '../../components/ui'
import { useT } from '../../i18n'
import { serviceName } from '../../lib/serviceName'
import { personOf } from '../../lib/askedFor'
import { firstLetter } from '../../lib/firstLetter'
import { useTightScreen } from '../../lib/textSize'

/** From this many barbers a row to slide is too long: "See all" opens them as a wall of photos. */
export const SEE_ALL_FROM = 7

/**
 * The photo, always whole: people choose by the face, and a tall or a wide photo cropped to the box would cut it. The
 * room left beside it is the same photo, blurred. None (or one that doesn't load): the first letter, large, never a
 * grey blank.
 */
export function BarberPhoto({ name, url, small = false, className = '' }: {
  name: string
  url: string | null | undefined
  /** In a box under 60 px: a smaller letter */
  small?: boolean
  className?: string
}) {
  // The link that failed: a fresh one (read again) is tried again
  const [failed, setFailed] = useState<string | null>(null)
  return (
    <span className={`relative block overflow-hidden bg-linear-150 from-[#2a69bd] to-raised ${className}`}>
      {url && failed !== url ? (
        <>
          <img src={url} alt="" aria-hidden="true" loading="lazy" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-70 blur-md" />
          {/* The name is always written beside it */}
          <img src={url} alt="" loading="lazy" onError={() => setFailed(url)} data-face className="absolute inset-0 h-full w-full object-contain" />
        </>
      ) : (
        <span aria-hidden="true" className={`absolute inset-0 flex items-center justify-center font-display font-semibold text-white ${small ? 'text-xl' : 'text-4xl'}`}>
          {firstLetter(name)}
        </span>
      )}
    </span>
  )
}

/** "Best at" in full words, with its rosette (a star always means rating). */
export function BestAtLine({ bestAt }: { bestAt: BestAt[] }) {
  const t = useT()
  if (bestAt.length === 0) return null
  return (
    <span className="flex items-start gap-1 text-xs leading-snug text-muted">
      <span className="mt-px text-accent">
        <LineIcon name="best" size={14} />
      </span>
      <span className="min-w-0 break-words">{t('barber.bestAt', { services: bestAt.map((s) => serviceName(s.name)).join(', ') })}</span>
    </span>
  )
}

/** Under a name: the salon told us she is a woman, with her yes. Nothing under anybody else's, which says nothing. */
export function WomanLine({ large = false }: { large?: boolean }) {
  const t = useT()
  return <span className={`font-semibold text-link ${large ? '' : 'text-[0.8125rem] leading-snug'}`}>{t('page.woman')}</span>
}

/** One of this booking's services first: what the customer is choosing him for. */
function bookedFirst(bestAt: BestAt[], serviceIds: string[]): BestAt[] {
  return [...bestAt.filter((s) => serviceIds.includes(s.serviceId)), ...bestAt.filter((s) => !serviceIds.includes(s.serviceId))]
}

/** Under the name in the row: the rosette and one service, then "+1" where it fits. Read out in full words. */
function BestAtShort({ bestAt }: { bestAt: BestAt[] }) {
  const t = useT()
  if (bestAt.length === 0) return null
  return (
    <span className="flex items-start gap-1 text-xs text-muted">
      <span className="sr-only">{t('barber.bestAt', { services: bestAt.map((s) => serviceName(s.name)).join(', ') })}</span>
      <span className="mt-px text-accent">
        <LineIcon name="best" size={13} />
      </span>
      {/* One line only: what doesn't fit ("+1" at large text) falls to a second line that isn't shown */}
      <span aria-hidden="true" className="flex h-[1.5em] min-w-0 flex-1 flex-wrap gap-x-1 overflow-hidden leading-normal">
        <span className="max-w-full truncate">{serviceName(bestAt[0].name)}</span>
        {bestAt.length > 1 && <span>+{bestAt.length - 1}</span>}
      </span>
    </span>
  )
}

/** One card to tap: a photo on top, who it is, and what he is best at. */
function ChoiceCard({ on, name, picture, wall = false, tight = false, roomy = false, onClick, children }: {
  on: boolean
  name: string
  picture: ReactNode
  /** In "See all": taller, two across */
  wall?: boolean
  /** Large text on a low screen: a small square photo with the whole face, the name beside it, so the times still show */
  tight?: boolean
  /** With a line of words under the name: as wide as its longest word needs, so that none is cut (Tamil) */
  roomy?: boolean
  onClick: () => void
  children?: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`relative flex overflow-hidden rounded-2xl bg-surface text-left ${tight ? 'items-center' : 'flex-col'} ${wall ? 'w-full' : `${roomy ? `w-min ${tight ? 'min-w-[180px]' : 'min-w-[118px]'}` : tight ? (name.length > 14 ? 'w-[212px]' : 'w-[180px]') : name.length > 14 ? 'w-[138px]' : 'w-[118px]'} shrink-0`} ${on ? 'ring-[3px] ring-brand' : 'ring-1 ring-edge'}`}
    >
      <span className={`relative block ${wall ? 'h-[124px] w-full' : tight ? 'my-1.5 ml-1.5 h-14 w-14 shrink-0 overflow-hidden rounded-xl' : 'h-[88px] w-full'}`}>
        {picture}
      </span>
      {on && (
        <span className={`absolute flex items-center justify-center rounded-full bg-brand text-brand-ink ${tight ? 'top-0.5 left-0.5 h-5 w-5' : 'top-1.5 right-1.5 h-6 w-6'}`}>
          <LineIcon name="check" size={tight ? 14 : 16} />
        </span>
      )}
      <span className={`flex min-w-0 flex-1 flex-col gap-0.5 px-2.5 ${tight ? 'py-1' : 'py-1.5'}`}>
        <span className="text-sm leading-snug font-semibold break-words">{name}</span>
        {children}
      </span>
    </button>
  )
}

/** Anyone: the salon's own faces, clear, with the sign for people small in the corner; no faces to show: the sign alone, large. */
function AnyonePicture({ barbers, tight = false }: { barbers: Barber[]; tight?: boolean }) {
  const faces = barbers.filter((b) => b.photoUrl).slice(0, 4)
  return (
    <span className="absolute inset-0 block bg-linear-150 from-[#2a69bd] to-raised">
      {faces.length >= 2 && (
        <span className={`absolute inset-0 grid ${faces.length === 4 ? 'grid-cols-2' : faces.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
          {faces.map((b) => (
            <BarberPhoto key={b.id} small name={b.name} url={b.photoUrl} className="h-full w-full" />
          ))}
        </span>
      )}
      {faces.length >= 2 ? (
        <span data-people className={`absolute flex items-center justify-center rounded-full ${tight ? 'bottom-1 left-1 h-5 w-5' : 'bottom-2 left-2 h-7 w-7'} border border-brand bg-brand-deep text-brand-deep-ink`}>
          <LineIcon name="people" size={tight ? 13 : 17} />
        </span>
      ) : (
        <span className="absolute inset-0 flex items-center justify-center">
          <span className={`flex items-center justify-center rounded-full bg-bg/85 text-white ${tight ? 'h-7 w-7' : 'h-12 w-12'}`}>
            <LineIcon name="people" size={tight ? 17 : 26} />
          </span>
        </span>
      )}
    </span>
  )
}

/**
 * One working barber, or only one who does all of these services: nothing to choose, so nothing is shown. Unless that one is a woman:
 * whoever wants a woman must see that it is one.
 */
export const canChoose = (list: BarberChoice | undefined): boolean => list !== undefined && list.choose && (list.barbers.length > 1 || list.barbers.some((b) => b.woman))
/** The one woman who does these services: she stands alone, already chosen; there is no "Anyone" beside her. */
export const onlyWoman = (list: BarberChoice | undefined): Barber | null => (list?.barbers.length === 1 && canChoose(list) ? list.barbers[0] : null)

/** The least the picker needs to know of who is chosen. */
export interface Chosen {
  id: string
  name: string
  /** The salon told us that she is a woman */
  woman?: boolean
  /** Which person the profile is */
  person?: number
}

/**
 * "Who would you like?": Anyone (chosen until they tap someone) and the barbers who do all the chosen services. Not
 * shown at all when there is nobody to choose between. A list that can't be read never stops a booking: Anyone stays,
 * with the person already chosen beside it.
 * @param women     they asked for women staff: women first, and "Anyone" says it may be a man
 * @param undecided nobody is chosen, not even Anyone: they must say who themselves. With women asked for and a list that can't be
 *                  read too: "Anyone" is then offered with what it may mean, never taken for them
 */
export function BarberPicker({ list, serviceIds, chosen, onChoose, women = false, undecided = false }: {
  women?: boolean
  undecided?: boolean
  list: ReturnType<typeof useSalonBarbers>
  serviceIds: string[]
  chosen: Chosen | null
  onChoose: (barber: Chosen | null) => void
}) {
  const t = useT()
  const title = useId()
  const [seeAll, setSeeAll] = useState(false)
  const tight = useTightScreen()
  // Whoever is chosen is kept in sight (picked in "See all", or on a visit booked again, he can be far along the row)
  const row = useRef<HTMLDivElement>(null)
  const shown = list.data !== undefined
  const chosenId = chosen?.id ?? null
  useEffect(() => {
    // Sideways only: the page itself never moves under the thumb
    const box = row.current
    const card = box?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!box || !card) return
    const left = card.offsetLeft
    if (left - 16 < box.scrollLeft) box.scrollLeft = left - 16
    else if (left + card.offsetWidth + 16 > box.scrollLeft + box.clientWidth) box.scrollLeft = left + card.offsetWidth + 16 - box.clientWidth
  }, [chosenId, shown])

  // Nobody left in the older list, and it is being read again
  if (list.isPending || (!list.data && list.isFetching && !list.isError)) {
    // The row's own size, so the times don't jump down under the thumb when it arrives
    return (
      <div aria-hidden="true" className="flex flex-col gap-1.5">
        <span className="my-1 h-4 w-40 rounded bg-raised" />
        <span className="flex gap-2.5 overflow-hidden py-1">
          {[0, 1, 2].map((i) => (
            <span key={i} className="h-[136px] w-[118px] shrink-0 animate-pulse rounded-2xl bg-surface motion-reduce:animate-none" />
          ))}
        </span>
      </div>
    )
  }

  const limited = isApiError(list.error) && list.error.status === 429
  // Said out loud where they must choose: for a woman, or with an older list (`older`) they choose from meanwhile
  const notRead = (older: boolean) => (
    <p role={women || older ? 'status' : undefined} className={`text-sm ${women || older ? '' : 'text-muted'}`}>
      {(women || older) && `${t('barber.notRead')} `}
      {limited ? salonReadMessage(list.error) : !women && !older && t('barber.listFailed')}{' '}
      <button type="button" className="inline-flex min-h-12 items-center font-semibold text-link underline" onClick={() => void list.refetch()}>
        {t('common.retry')}
      </button>
    </p>
  )

  if (!list.data) {
    // Nobody does them all together (the times below say so), no such list (an older backend) or salon: no choice
    const couldCome = !isApiError(list.error) || list.error.status === 0 || list.error.status === 429 || list.error.status >= 500
    if (!couldCome && !chosen && !(women && undecided)) return null
    const why = (couldCome || undecided) && notRead(false)
    return (
      <section aria-labelledby={title} className="flex flex-col gap-1.5">
        <h2 id={title} className="font-semibold">
          {t('barber.title')}
        </h2>
        {/* Asked for a woman: first why nobody is named, then what "Anyone" may mean */}
        {women && why}
        {(chosen || women || undecided) && (
          <div role="group" aria-labelledby={title} className="flex gap-2.5 py-1">
            <ChoiceCard on={chosen === null && !undecided} name={t('barber.any')} picture={<AnyonePicture barbers={[]} />} onClick={() => onChoose(null)}>
              {women && <span className="text-[0.8125rem] leading-snug text-muted">{t('barber.anyMayBe')}</span>}
            </ChoiceCard>
            {chosen && <ChoiceCard on name={chosen.name} picture={<BarberPhoto name={chosen.name} url={null} className="h-full w-full" />} onClick={() => onChoose(chosen)} />}
          </div>
        )}
        {!women && why}
      </section>
    )
  }

  const { barbers } = list.data
  // Asked for a woman and none was told of: even one man alone is shown, never booked without a word
  // Nor one who came in the place of somebody they chose
  if (!canChoose(list.data) && !((women || undecided) && barbers.length > 0)) return null
  const alone = barbers.length === 1
  const first = women ? barbers.filter((b) => b.woman) : []
  const others = women ? barbers.filter((b) => !b.woman) : barbers

  const anyone = (wall: boolean) => (
    <ChoiceCard on={chosen === null && !undecided} wall={wall} tight={tight && !wall} roomy={women} name={t('barber.any')} picture={<AnyonePicture barbers={barbers} tight={tight && !wall} />} onClick={() => pick(null)}>
      {women ? <span className="text-[0.8125rem] leading-snug text-muted">{t('barber.anyMayBe')}</span> : wall && <span className="text-xs leading-snug text-muted">{t('barber.anySub')}</span>}
    </ChoiceCard>
  )
  const card = (b: Barber, wall: boolean) => {
    const best = bookedFirst(b.bestAt, serviceIds)
    return (
      <ChoiceCard key={b.id} on={chosen?.id === b.id || (alone && chosen === null && !undecided)} wall={wall} tight={tight && !wall} name={b.name} picture={<BarberPhoto small={tight && !wall} name={b.name} url={b.photoUrl} className="h-full w-full" />} onClick={() => pick(b)}>
        {b.woman && <WomanLine />}
        {wall ? <BestAtLine bestAt={best} /> : <BestAtShort bestAt={best} />}
      </ChoiceCard>
    )
  }
  const everyone = (wall: boolean) => (
    <>
      {first.map((b) => card(b, wall))}
      {!alone && anyone(wall)}
      {others.map((b) => card(b, wall))}
    </>
  )
  function pick(b: Barber | null) {
    setSeeAll(false)
    onChoose(b ? { id: b.id, name: b.name, ...(b.woman ? { woman: true } : {}), ...personOf(b) } : null)
  }

  return (
    <section aria-labelledby={title} className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <h2 id={title} className="min-w-0 font-semibold">
          {t('barber.title')}
        </h2>
        {barbers.length >= SEE_ALL_FROM && (
          <button type="button" className={`-my-3 inline-flex min-h-12 shrink-0 items-center ${tight ? 'text-xs' : 'text-sm'} font-semibold whitespace-nowrap text-link underline underline-offset-4`} onClick={() => setSeeAll(true)}>
            {t('barber.seeAll', { count: barbers.length })}
          </button>
        )}
      </div>
      <div ref={row} role="group" aria-labelledby={title} className="relative -mx-4 flex gap-2.5 overflow-x-auto px-4 py-1 [scrollbar-width:none]">
        {everyone(false)}
      </div>
      {undecided && list.isError && notRead(true)}
      <Sheet stepBack={STEP_BACK} open={seeAll} title={t('barber.title')} onClose={() => setSeeAll(false)}>
        <div className="flex flex-col gap-4">
          <div role="group" aria-label={t('barber.title')} className="-mx-1 grid max-h-[65dvh] grid-cols-2 gap-3 overflow-y-auto p-1">
            {everyone(true)}
          </div>
          <Button variant="secondary" onClick={() => setSeeAll(false)}>
            {t('common.close')}
          </Button>
        </div>
      </Sheet>
    </section>
  )
}
