import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { isLimited, waitsForLimit, type CityAsk } from '../../api/cityList'
import { isApiError, messageOf, serverText } from '../../api/errors'
import type { PriceGroup, SalonListPage } from '../../api/types'
import { LineIcon } from '../../components/LineIcon'
import { Note } from '../../components/look'
import { Button, EmptyState, ErrorState } from '../../components/ui'
import { useT } from '../../i18n'
import { useSession } from '../../store/session'
import { useOutbox } from '../chat/outbox'
import { hasAsked, sameArea, spotText, TELL_ME } from '../chat/tellMe'
import { timeIst } from '../../lib/ist'
import { filterWords, groupWords } from '../../lib/salonFilters'
import { useHomeLeads } from '../home/YourBooking'
import { chatLink } from '../help/helpLink'

/** What the city's list says around its cards: whose salons they are, none found, not read, and "Ask us to add a salon". */

/**
 * What stands above the first card: whose salons these are, or where the search opened (`moved`); and when the nearest one is far
 * (`farKm`), that, with a way to be told of a nearer one.
 */
export function TopLine(props: Parameters<typeof WhoseSalons>[0] & { farKm: number | null }) {
  const t = useT()
  const { page, ask, farKm } = props
  if (farKm === null) return <WhoseSalons {...props} />
  // "24 km" never breaks after its number
  const say = (key: string) => t(key, { km: farKm, city: page.city ?? '' }).replace(/(\d) km/, '$1\u00a0km')
  if (page.scope !== 'CITY') {
    return (
      <>
        <h2 className="text-base leading-snug font-semibold">{say(page.scope === 'NEAREST_NO_SALON_IN_CITY' ? 'list.noneInCityFar' : 'list.nearestFar')}</h2>
        <TellMe ask={ask} />
      </>
    )
  }
  return (
    <>
      <WhoseSalons {...props} />
      {/* The city is named: just over its border one may be nearer, and isn't in this list */}
      <p className="-mt-1.5 leading-snug">{say(page.city ? 'list.nearestFarCity' : 'list.nearestFar')}</p>
      <TellMe ask={ask} />
    </>
  )
}

/**
 * "Tell me when one opens": the chat with the request written, for her to look at and send. Once our server has it, it says so (and
 * opens the chat, where the answer comes); while it still waits on this phone, that. For the area, not the exact place.
 */
function TellMe({ ask, first = false }: { ask: CityAsk; /** The one thing to do in the list */ first?: boolean }) {
  const t = useT()
  const userId = useSession((s) => s.user?.id)
  // One orange button on a screen: the way to a booking, or "Book now", stands above it for somebody who has booked
  const quiet = useHomeLeads()
  const main = first && !quiet
  // Sent, or dropped, while this is on the screen: looked at again
  const waiting = useOutbox((s) => s.list.some((m) => m.tellMe && sameArea(m.tellMe, ask)))
  const spot = { lat: ask.lat, lng: ask.lng }
  if (waiting || hasAsked(userId, spot)) {
    return (
      <Link to="/help/chat" className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-line bg-surface px-4 py-2 leading-snug">
        <span className={`shrink-0 ${waiting ? 'text-warn' : 'text-good'}`}>
          <LineIcon name={waiting ? 'clock' : 'check'} size={20} />
        </span>
        <span className="min-w-0 flex-1">{t(waiting ? 'list.tellWaiting' : 'list.tellAsked')}</span>
        <span aria-hidden className="text-xl text-link">
          ›
        </span>
      </Link>
    )
  }
  // The place alone: "My area:", which stands above it in "Ask us to add a salon", went out empty
  const place = t('salon.addSalonsHelpText', { lat: ask.lat.toFixed(3), lng: ask.lng.toFixed(3) }).split('\n').at(-1)!
  const text = `${t('list.tellText')}\n${place}`
  return (
    <Link
      to={chatLink({ text, from: TELL_ME, tell: spotText(spot) })}
      className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-5 py-1.5 text-center font-semibold ${main ? 'bg-action text-action-ink active:bg-action-deep' : 'border border-brand bg-surface text-link active:bg-raised'}`}
    >
      <LineIcon name="bell" size={20} />
      {t('list.tellMe')}
    </Link>
  )
}

function WhoseSalons({ page, group, plain, moved, ask, outside }: { /** How many of these are just outside the city; null: more than are read yet */ outside: number | null; page: SalonListPage; group: PriceGroup | null; /** No words and no filters */ plain: boolean; moved: boolean; ask: CityAsk }) {
  const t = useT()
  const heading = 'text-base leading-snug font-semibold'
  const small = 'text-sm text-muted'
  if (page.foundIn && moved) {
    const words = groupWords(page.foundIn.group)
    return (
      <>
        <Note icon="arrow">{words ? t('list.foundIn', { group: t(words) }) : t('list.foundInAll')}</Note>
        {page.filtersIgnored && <p className={small}>{t('list.filtersOff')}</p>}
      </>
    )
  }
  if (page.filtersIgnored) return <p className={small}>{t('list.filtersOff')}</p>
  if (page.scope === 'NEAREST_NO_SALON_IN_CITY') {
    return (
      <>
        <h2 className={heading}>{t('list.noneInCity', { city: page.city ?? '' })}</h2>
        <AskAdd ask={ask} />
      </>
    )
  }
  if (page.scope === 'NEAREST_CITY_UNKNOWN') return <h2 className={heading}>{t('list.cityUnknown')}</h2>
  if (page.cityTotal !== null && plain && page.city) {
    const soFar = t('list.soFar', { count: page.cityTotal, city: page.city })
    return <h2 className={heading}>{outside === 0 ? soFar : `${soFar}, ${outside === null ? t('list.outsideMore') : t('list.outside', { count: outside })}`}</h2>
  }
  return <p className={small}>{t(group ? 'list.notQuality' : 'list.order')}</p>
}

/** The backend counts `allCount` no further than this. */
const COUNTED_TO = 100

/** Nothing to show: said for what was asked (a name, a service, filters, a tab), with the way on. */
export function NoneFound({ page, ask, shown, onAll, onClearSearch, onClearFilters }: {
  page: SalonListPage
  ask: CityAsk
  shown: string
  onAll: () => void
  onClearSearch: () => void
  onClearFilters: () => void
}) {
  const t = useT()
  const { q, kind, filters } = ask
  const names = filterWords(filters).map((k) => t(k)).join(', ')
  const clearWords = (
    <Button variant="secondary" onClick={onClearSearch}>
      {t('list.clearSearch')}
    </Button>
  )
  const inAll = page.allCount ?? 0
  const seeInAll = inAll >= COUNTED_TO ? t('list.seeManyInAll') : t('list.seeInAll', { count: inAll })
  // A tab tapped on a search's results: what they look for is in others
  if (q && ask.group && inAll > 0) {
    return (
      <None title={t('list.noneInTab', { filters: `‘${shown}’` })}>
        <Button onClick={onAll}>{seeInAll}</Button>
        {clearWords}
      </None>
    )
  }
  // Filters count for a service: without them there may be some
  if (q && kind === 'SERVICE' && names) {
    return (
      <None title={t('list.noneInTab', { filters: `${shown}, ${names}` })}>
        <Button onClick={onClearFilters}>{t('list.clearFilters')}</Button>
        {clearWords}
      </None>
    )
  }
  if (q && kind === 'SERVICE') {
    return (
      <None title={page.city ? t('list.noService', { city: page.city, q: shown }) : t('list.noMatch', { q: shown })}>
        {clearWords}
        <AskAdd ask={ask} />
      </None>
    )
  }
  if (q) {
    return (
      <None title={page.city ? t('city.noneTitle', { q: shown, city: page.city }) : t('list.noMatch', { q: shown })} body={t('city.noneBody')}>
        <AskAdd ask={ask} named={shown} />
        {clearWords}
      </None>
    )
  }
  if (names) {
    const here = ask.group !== null && inAll > 0
    return (
      <None title={here || !page.city ? t('list.noneInTab', { filters: names }) : t('list.noneTold', { city: page.city })}>
        {here && <Button onClick={onAll}>{seeInAll}</Button>}
        <Button variant={here ? 'secondary' : 'primary'} onClick={onClearFilters}>
          {t('list.clearFilters')}
        </Button>
      </None>
    )
  }
  // The tab's last salon has just gone
  if (ask.group) {
    return (
      <None title={t('list.noneInTab', { filters: t(groupWords(ask.group)!) })}>
        <Button onClick={onAll}>{t('list.tabAll')}</Button>
      </None>
    )
  }
  // Not one salon anywhere
  return (
    <None title={t('salon.noSalonsTitle')} body={t('salon.noSalonsBody')}>
      <TellMe ask={ask} first />
    </None>
  )
}

function None({ title, body, children }: { title: string; body?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 py-8 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-raised text-link">
        <LineIcon name="search" size={30} />
      </span>
      <p role="status" className="max-w-xs text-lg leading-snug font-semibold break-words">
        {title}
      </p>
      {body && <p className="max-w-xs text-muted">{body}</p>}
      <div className="mt-1 flex w-full flex-col gap-2">{children}</div>
    </div>
  )
}

/** "Ask us to add a salon": the chat, with where they are (and the salon's name) already written. */
export function AskAdd({ ask, named }: { ask: CityAsk; named?: string }) {
  const t = useT()
  const at = { lat: ask.lat.toFixed(3), lng: ask.lng.toFixed(3) }
  const text = named ? t('salon.searchHelpText', { q: named, ...at }) : `${t('salon.addSalonsHelpAbout')}\n${t('salon.addSalonsHelpText', at)}`
  return (
    <Link
      to={chatLink({ text, from: named ? 'salons/search' : 'salons' })}
      className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-line bg-surface px-5 text-center font-semibold text-link"
    >
      <LineIcon name="plus" size={20} />
      {t(named ? 'city.tellUs' : 'list.askAdd')}
    </Link>
  )
}

/** The next salons didn't come: those shown stay, and Try again asks for the same page. */
export function MoreFailed({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const t = useT()
  return (
    <div role="alert" className="flex flex-col items-center gap-2 pt-1 text-center">
      <p className="text-sm text-bad">{isLimited(error) ? serverText(error.message) : t('list.moreFailed')}</p>
      <Button variant="secondary" className="w-full" onClick={onRetry}>
        {t('common.retry')}
      </Button>
    </div>
  )
}

/** Not one salon could be read: why, and what to do. `error` null: held back until there is internet. */
export function FirstFailed({ error, searching, onRetry, onClearSearch }: { error: unknown; searching: boolean; onRetry: () => void; onClearSearch: () => void }) {
  const t = useT()
  if (!error) return <ErrorState message={t(searching ? 'salon.searchOffline' : 'error.NETWORK')} onRetry={onRetry} />
  if (isApiError(error, 'VALIDATION_FAILED')) {
    // The words themselves refused (an app that let fewer than 2 or more than 60 characters through)
    if (error.details.q !== undefined) {
      return (
        <EmptyState
          title={t('salon.searchTypeMore')}
          action={
            <Button variant="secondary" onClick={onClearSearch}>
              {t('list.clearSearch')}
            </Button>
          }
        />
      )
    }
    // The backend answers VALIDATION_FAILED on lat for a point outside India
    return <EmptyState title={t('salon.outsideIndiaTitle')} body={t('salon.outsideIndiaBody')} action={<AnotherPlace />} />
  }
  if (isLimited(error)) return <ErrorState message={searching && waitsForLimit(error) ? t('salon.searchLimited') : serverText(error.message)} onRetry={onRetry} />
  return <ErrorState message={messageOf(error)} onRetry={onRetry} />
}

/** A point outside India (usually a wrong GPS fix): look near Home, Work or an address instead. */
function AnotherPlace() {
  const t = useT()
  return (
    <Link to="/places" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-action px-5 font-semibold text-action-ink active:bg-action-deep">
      {t('salon.lookNearAnotherPlace')}
    </Link>
  )
}

/** Above cards that were read a while ago, with when: without internet, or `old`, with Refresh. Their "Next free" is told from then. */
export function ReadAtNote({ readAt, online, old, onRefresh }: { readAt: number; online: boolean; old: boolean; onRefresh: () => void }) {
  const t = useT()
  const time = timeIst(new Date(readAt).toISOString())
  if (!online) {
    return (
      <Note icon="wifi" tone="warn">
        {t('list.offline', { time })}
      </Note>
    )
  }
  if (!old) return null
  return (
    <Note
      icon="clock"
      act={
        <button type="button" onClick={onRefresh} className="min-h-12 shrink-0 px-1 font-semibold text-link">
          {t('list.refresh')}
        </button>
      }
    >
      {t('list.stale', { time })}
    </Note>
  )
}
