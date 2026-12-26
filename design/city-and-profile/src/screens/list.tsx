import { useEffect, useRef, useState, type ReactNode } from 'react'
import { SalonSearchBox } from '../../../../src/features/salon/SalonSearchBox'
import { LineIcon } from '../../../../src/components/LineIcon'
import { Button, Page } from '../../../../src/components/ui'
import { useT } from '../../../../src/i18n'
import { clock12 } from '../../../../src/lib/ist'
import { rupees } from '../../../../src/lib/money'
import { KINDS, kindWords } from '../../../../src/lib/salonFilters'
import { serviceName } from '../../../../src/lib/serviceName'
import { hard, SALONS, type Group, type Salon } from '../data'
import { GROUPS, groupKey, Heart, HintNote, NoPhoto, Note, PinIcon, ServicePicks, Sheet, Star, TargetIcon } from '../parts'
import { useW } from '../words'
import type { Scene } from '../main'

type Dot = 'good' | 'warn' | 'full' | 'none'
/** The one line on the photo: when you can come. Words and shape say it too, never only the colour. */
function TimePill({ s }: { s: Salon }) {
  const t = useT(), w = useW()
  const at = s.load && clock12(s.load[1])
  const [dot, first, rest]: [Dot, string | null, string | null] =
    s.open === 'opens' ? ['none', null, w('list.closedOpens', { time: clock12(s.till!) })]
      : s.open === false ? ['none', null, t('misc.closedToday')]
        : !s.load ? ['none', null, t('misc.openTill', { time: clock12(s.till!) })]
          : s.load[0] === 'MANY' ? ['good', null, t('salon.busyNextFree', { when: at! })]
            : s.load[0] === 'FILLING' ? ['warn', t('salon.busyFilling'), t('salon.busyNextFree', { when: at! })]
              : ['full', t('salon.busyFullToday'), t('salon.busyNextFree', { when: `${t('misc.dayTomorrow')} ${at}` })]
  return (
    <span className="absolute bottom-2 left-2 flex min-h-8 max-w-[calc(100%-1rem)] items-center gap-2 rounded-[1rem] bg-scrim/85 px-3 py-1 text-sm leading-snug font-medium text-ink">
      {dot !== 'none' && <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${dot === 'good' ? 'bg-good' : dot === 'warn' ? 'bg-warn' : 'border-2 border-bad'}`} />}
      <span className="pillword min-w-0">{first && <><span className={`font-semibold ${dot === 'warn' ? 'text-warn' : ''}`}>{first}</span> · </>}{rest}</span>
    </span>
  )
}
/** The card: the salon's photo as wide as the card, when you can come, then four facts. `first`: the service searched for stands first. `heart`: on Saved salons. */
export function SalonCard({ s, first, heart }: { s: Salon; first?: string; heart?: boolean }) {
  const t = useT(), w = useW()
  const kind = kindWords(s.kind, true)
  const line = first ? [...s.prices.filter((p) => p.name === first), ...s.prices.filter((p) => p.name !== first)] : s.prices
  const say = (p: Salon['prices'][number]) => `${serviceName(p.name)} ${rupees(p.paise, p.from)}`
  return (
    <div className="relative">
      <a href="#salon" className="block overflow-hidden rounded-2xl border border-edge/60 bg-surface transition-colors active:bg-raised">
        <span className="relative block">
          {s.photo ? <><img src={s.photo} alt="" className="h-[132px] w-full bg-raised object-cover object-[50%_30%]" /><span aria-hidden className="absolute inset-x-0 bottom-0 h-20 bg-linear-to-t from-surface via-surface/45 to-surface/0" /></> : <NoPhoto name={s.name} inset={heart} />}
          <TimePill s={s} />
        </span>
        <span className="flex flex-col gap-1 px-3 pt-2.5 pb-3">
          <span className="flex flex-wrap items-start justify-between gap-x-3">
            <span className="line-clamp-2 min-w-0 flex-[1_1_9.5rem] text-[1.0625rem] leading-snug font-semibold break-words">{s.name}</span>
            {s.rating ? <span className="flex shrink-0 items-center gap-1 leading-snug"><span className="text-accent"><Star /></span><span className="font-semibold text-accent">{s.rating[0].toFixed(1)}</span><span className="text-sm text-muted">({s.rating[1].toLocaleString('en-IN')})</span></span> : <span className="shrink-0 text-sm leading-relaxed font-semibold">{t('misc.ratingNew')}</span>}
          </span>
          <span className="text-sm text-muted"><span className="font-semibold whitespace-nowrap text-ink">{w('list.km', { km: s.km.toFixed(1) })}</span> · {s.area.split(',')[0]}{kind && <> · {t(kind)}</>}</span>
          {s.brand && <span className="line-clamp-2 text-[0.8125rem] break-words text-muted">{w('list.brand', { brand: s.brand[0], count: s.brand[1] })}</span>}
          {/* The second price is shown whole or not at all: it falls to a second line that isn't shown */}
          <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm">
            <span className="flex min-w-0 grow basis-0"><span className="font-semibold min-[0px]:whitespace-nowrap">{say(line[0])}</span>{line[1] && <span className="flex h-[1.5em] min-w-0 grow flex-wrap overflow-hidden"><span aria-hidden className="h-[1.5em] w-px" /><span className="font-semibold whitespace-pre"><span className="font-normal text-muted"> · </span>{say(line[1])}</span></span>}</span>
            {s.group && <span className="shrink-0 font-semibold text-link">{w(groupKey(s.group))}</span>}
          </span>
          {s.deal && <span className="mt-0.5"><span className="inline-block rounded-lg px-2 py-0.5 text-sm leading-snug font-semibold text-accent ring-[1.5px] ring-accent/55 ring-inset">{w('list.offerToday', { service: serviceName(s.deal.name), price: rupees(s.deal.paise), from: clock12('14:00'), to: clock12('19:00') })}</span></span>}
        </span>
      </a>
      {heart && <button type="button" aria-pressed="true" aria-label={t('saved.saveNamed', { name: s.name })} className="absolute top-1.5 right-1.5 flex h-12 w-12 items-center justify-center rounded-full bg-scrim/85 text-link"><Heart on size={24} /></button>}
    </div>
  )
}

/** The price tabs [new]: one row that slides, the open one underlined as in the bottom tab bar. It stays under the top bar. */
export function PriceTabs({ on, tabs = ['POCKET', 'MID', 'HIGHER'], onTab }: { on: Group | null; tabs?: Group[]; onTab?: (g: Group | null) => void }) {
  const w = useW()
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = row.current, el = box?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (box && el) box.scrollLeft = Math.max(0, el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2)
  }, [on])
  const all: { code: Group | null; key: string }[] = [{ code: null, key: 'list.tabAll' }, ...GROUPS.filter((g) => tabs.includes(g.code))]
  return (
    <div className="sticky top-[56px] z-10 -mx-4 -mt-1.5 bg-bg min-[390px]:top-[60px]">
      <div ref={row} role="tablist" aria-label={w('list.tabsLabel')} className="relative flex overflow-x-auto border-b border-line px-2 [scrollbar-width:none]">
        {all.map((g) => (
          <button key={g.key} type="button" role="tab" aria-selected={on === g.code} tabIndex={on === g.code ? 0 : -1} onClick={() => onTab?.(g.code)}
            className={`relative min-h-12 min-w-12 shrink-0 px-3 text-[0.9375rem] whitespace-nowrap transition-colors ${on === g.code ? 'font-semibold text-link' : 'text-muted'}`}>
            <span className={`pillword ${on === g.code ? 'font-semibold!' : ''}`}>{w(g.key)}</span>
            <span aria-hidden className={`absolute inset-x-3 bottom-0 h-[3px] rounded-t-full transition-transform duration-200 motion-reduce:transition-none ${on === g.code ? 'scale-x-100 bg-link' : 'scale-x-0'}`} />
          </button>
        ))}
      </div>
    </div>
  )
}

/** Where the list looks: one line under the greeting. "Find me again" is inside Change. */
export function Place({ unknown = false, where = 'GK Colony, Yapral' }: { unknown?: boolean; where?: string }) {
  const t = useT()
  return (
    <button type="button" aria-label={`${unknown ? t('home.chipCurrent') : where}. ${t('home.changePlaceLabel')}`} className="-mx-1 -my-1.5 flex min-h-11 max-w-full items-center gap-2 self-start rounded-xl px-1 text-left">
      <span className="text-link"><PinIcon /></span><span className="min-w-0 truncate font-medium">{unknown ? t('home.chipCurrent') : where}</span><span className="ml-1.5 shrink-0 font-semibold text-link">{t('common.change')}</span>
    </button>
  )
}
const grey = 'animate-pulse rounded bg-raised motion-reduce:animate-none'
export function GreyCard() {
  return (
    <div aria-hidden className="overflow-hidden rounded-2xl border border-line bg-surface">
      <span className="block h-[132px] animate-pulse bg-raised motion-reduce:animate-none" />
      <span className="flex flex-col gap-3 p-3"><span className="flex justify-between"><span className={`${grey} h-4 w-3/5`} /><span className={`${grey} h-4 w-1/5`} /></span><span className={`${grey} h-3 w-1/2`} /><span className="flex justify-between"><span className={`${grey} h-3 w-3/5`} /><span className={`${grey} h-3 w-1/5`} /></span></span>
    </div>
  )
}
export function AskAdd({ label }: { label?: string }) {
  const w = useW()
  return <button type="button" className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-line bg-surface px-5 font-semibold text-link"><LineIcon name="plus" size={20} />{label ?? w('list.askAdd')}</button>
}
export function OnChips({ names }: { names: string[] }) {
  const t = useT()
  return <div className="flex flex-wrap gap-2">{names.map((n) => <button key={n} type="button" aria-label={t('look.removeFilter', { name: n })} className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-brand bg-brand-deep px-4 text-sm font-semibold text-brand-deep-ink">{n}<LineIcon name="x" size={18} /></button>)}</div>
}

interface HomeProps {
  tab?: Group | null; tabs?: Group[] | null; text?: string; chip?: string; cards?: Salon[]; line?: ReactNode; above?: ReactNode; below?: ReactNode
  on?: string[]; loading?: boolean; plain?: boolean; hint?: boolean; unknown?: boolean; where?: string; scroll?: number; empty?: ReactNode; sheet?: ReactNode; first?: string
}
/** The search box, as today (salon/SalonSearchBox.tsx), with a hint that fits; under it the services. */
export function SearchTop({ text = '', chip = null, filtersOn = 0 }: { text?: string; chip?: string | null; filtersOn?: number }) {
  const t = useT(), w = useW()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { const i = box.current?.querySelector('input'); if (i) i.placeholder = w('list.searchHint') })
  return <div role="search" className="flex flex-col gap-1"><div ref={box} className="[&_[role=group]]:hidden [&_form]:gap-0! [&_input:placeholder-shown]:pr-3!"><SalonSearchBox text={text} chip={chip} onText={() => {}} onSubmit={() => {}} onClear={() => {}} filtersOn={filtersOn} onFilter={() => {}} /></div><ServicePicks on={chip} /><span className="sr-only">{t('salon.searchLabel')}</span></div>
}
/** Home (home/Home.tsx) with the list. `plain`: the greeting and the place step aside, as today while searching. */
export function Home({ tab = null, tabs = ['POCKET', 'MID', 'HIGHER'], text = '', chip, cards = SALONS, line, above, below, on, loading, plain, hint, unknown, where, scroll, empty, sheet, first }: HomeProps) {
  const t = useT(), w = useW()
  const [now, setNow] = useState<Group | null>(tab)
  const shown = now === tab ? cards : now ? SALONS.filter((s) => s.group === now) : SALONS
  const searching = plain || text !== '' || Boolean(chip) || Boolean(on?.length)
  useEffect(() => { if (scroll) window.scrollTo(0, scroll) }, [scroll])
  return (
    <Page>
      {!searching && <div className="flex flex-col"><h1 className="font-display text-xl leading-snug font-bold min-[400px]:text-2xl">{t('home.greetingWithName', { greeting: t('misc.greetingAfternoon'), name: 'Kiran' })}</h1><Place unknown={unknown} where={where} /></div>}
      <SearchTop text={chip ? t(chip) : text} chip={chip === 'service.beard' ? 'beard' : null} filtersOn={on?.length ?? 0} />
      {on && <OnChips names={on} />}
      {hint && <HintNote>{w('list.hint')}</HintNote>}
      {tabs && !loading && <PriceTabs on={now} tabs={tabs} onTab={setNow} />}
      <section className="flex flex-col gap-3">
        {loading ? <p role="status" className="text-sm text-muted">{w('list.loading')}</p> : line === undefined ? <p className="text-sm text-muted">{w(now ? 'list.notQuality' : 'list.order')}</p> : line}
        {above}
        {empty ?? <ul className="flex flex-col gap-3">{loading ? [0, 1, 2, 3].map((i) => <li key={i}><GreyCard /></li>) : shown.map((s) => <li key={s.id}><SalonCard s={s} first={first} /></li>)}</ul>}
        {below}
      </section>
      {sheet}
    </Page>
  )
}
const Heading = ({ k, v }: { k: string; v?: Record<string, string | number> }) => <h2 className="text-base leading-snug font-semibold">{useW()(k, v)}</h2>
const Line = ({ k, v }: { k: string; v?: Record<string, string | number> }) => <p className="text-sm text-muted">{useW()(k, v)}</p>
/** "Found in All": where the tab went and why, above the first card. */
function Found({ group }: { group: Group | null }) {
  const w = useW()
  return <Note icon="arrow">{group ? w('list.foundIn', { group: w(groupKey(group)) }) : w('list.foundInAll')}</Note>
}
const Act = ({ k }: { k: string }) => <button type="button" className="min-h-11 shrink-0 px-1 font-semibold text-link">{useW()(k)}</button>
function Empty({ title, body, children }: { title: string; body?: string; children: ReactNode }) {
  return <div className="flex flex-col items-center gap-3 py-8 text-center"><span className="flex h-16 w-16 items-center justify-center rounded-full bg-raised text-link"><svg aria-hidden viewBox="0 0 24 24" width={30} height={30} fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg></span><p className="max-w-xs text-lg leading-snug font-semibold">{title}</p>{body && <p className="max-w-xs text-muted">{body}</p>}<div className="mt-1 flex w-full flex-col gap-2">{children}</div></div>
}
const NoName = () => { const t = useT(); return <Empty title={t('city.noneTitle', { q: 'Raju', city: 'Hyderabad' })} body={t('city.noneBody')}><AskAdd label={t('city.tellUs')} /><Button variant="secondary"><ClearWords /></Button></Empty> }
const ClearWords = () => <>{useW()('list.clearSearch')}</>
const NoService = () => { const w = useW(); return <Empty title={w('list.noService', { city: 'Hyderabad', q: 'Keratin' })}><Button variant="secondary">{w('list.clearSearch')}</Button><AskAdd /></Empty> }
const NoneHere = ({ city = false }: { city?: boolean }) => { const w = useW(); return <Empty title={city ? w('list.noneTold', { city: 'Hyderabad' }) : w('list.noneInTab', { filters: w('look.womenStaff') })}>{!city && <Button>{w('list.seeInAll', { count: 4 })}</Button>}<Button variant={city ? 'primary' : 'secondary'}>{w('list.clearFilters')}</Button></Empty> }

/** C2. Filter: the kinds as today; "Women staff" with its one line; the Level part is gone. */
export function FilterSheetNew({ kinds = ['BEAUTY_PARLOUR'], women = true, count = 12 }: { kinds?: string[]; women?: boolean; count?: number | null | 'many' }) {
  const t = useT(), w = useW()
  const [on, setOn] = useState(kinds), [wo, setWo] = useState(women)
  const chip = (x: boolean) => `min-h-12 rounded-xl border px-4 text-base transition ${x ? 'border-brand bg-brand-deep font-semibold text-brand-deep-ink' : 'border-line bg-surface text-ink'}`
  return (
    <Sheet title={t('look.filterTitle')}>
      <div className="flex flex-col gap-5">
        <section><p className="mb-2 text-sm font-medium text-muted">{t('look.kind')}</p><div role="group" aria-label={t('look.kind')} className="flex flex-wrap gap-2">{KINDS.map((k) => <button key={k.code} type="button" aria-pressed={on.includes(k.code)} onClick={() => setOn(on.includes(k.code) ? on.filter((c) => c !== k.code) : [...on, k.code])} className={chip(on.includes(k.code))}><span className="pillword">{t(`kind.${k.key}`)}</span></button>)}</div></section>
        <section><p className="mb-2 text-sm font-medium text-muted">{w('look.whoServes')}</p><button type="button" aria-pressed={wo} aria-describedby="women-means" onClick={() => setWo(!wo)} className={chip(wo)}>{w('look.womenStaff')}</button><p id="women-means" className="mt-2 text-sm text-muted">{w('look.womenStaffMeans')}</p></section>
        <div className="flex flex-col gap-2"><Button>{count === null ? t('look.showSome') : count === 'many' ? w('look.showMany') : t('look.show', { count })}</Button>{(on.length > 0 || wo) && <button type="button" onClick={() => { setOn([]); setWo(false) }} className="inline-flex min-h-11 items-center self-center px-4 font-semibold text-link underline underline-offset-4">{t('look.clear')}</button>}</div>
      </div>
    </Sheet>
  )
}

const LONG: Salon[] = [{ ...SALONS[0], name: 'Sri Venkateswara Unisex Hair and Beauty Salon, Yapral Main Road Branch', prices: [{ name: "Women's haircut", paise: 124900 }, { name: 'Bridal make-up', paise: 2500000, from: true }], rating: [4.6, 1240], knownFor: ['Bridal make-up', 'Hair straightening', 'Face clean-up'], brand: ['Sri Venkateswara Hair and Beauty', 28] }, ...SALONS.slice(1)]
const byGroup = (g: Group) => SALONS.filter((s) => s.group === g)
const mid = [...byGroup('MID'), { ...SALONS[4], id: 'g', name: 'Jasmine Unisex Salon', area: 'Kapra, ECIL Road', group: 'MID' as Group, kind: 'UNISEX_SALON', rating: [4.2, 38] as [number, number], km: 3.1, open: true as const, till: '21:00', prices: [{ name: 'Haircut', paise: 30000 }, { name: 'Hair spa', paise: 90000 }], knownFor: undefined, more: 7 }]
const three = [{ ...SALONS[0], area: 'Mukarampura, Shop 4, Main Road' }, { ...SALONS[1], area: 'Mankamma Thota, 1st Lane' }, { ...SALONS[2], area: 'Kaman Road, near the bus stand' }]
const KNR = 'Mukarampura, Karimnagar'
const far = [{ ...SALONS[3], km: 128.4 }, { ...SALONS[1], area: 'Alwal, Temple Road', km: 131.0 }, { ...SALONS[2], km: 131.9 }]
const at = '/'
export const listScenes: Scene[] = [
  { id: 'c1-01-all', at, tab: true, el: <Home />, langs: ['te', 'hi'], tall: true },
  { id: 'c1-02-price-tab', at, tab: true, el: <Home tab="MID" cards={mid} />, langs: ['te', 'hi'] },
  { id: 'c1-03-long-names', at, tab: true, el: <Home cards={LONG} plain />, langs: ['te', 'hi'] },
  { id: 'c1-04-found-in-another-tab', at, tab: true, el: <Home text="nawab" tab="HIGHER" cards={[SALONS[5]]} line={<Found group="HIGHER" />} />, langs: ['te', 'hi'] },
  { id: 'c1-05-found-in-all', at, tab: true, el: <Home text="salon" cards={[SALONS[0], SALONS[2]]} line={<><Found group={null} /><Line k="list.filtersOff" /></>} on={undefined} /> },
  { id: 'c1-06-service-search', at, tab: true, el: <Home chip="service.beard" tab="MID" cards={mid.filter((_, i) => i !== 1).map((x) => ({ ...x, prices: [{ name: 'Haircut', paise: 25000 }, { name: 'Beard trim', paise: x.id === 'g' ? 12000 : 15000 }] }))} first="Beard trim" />, langs: ['te', 'hi'] },
  { id: 'c1-07-three-salons', at, tab: true, el: <Home tabs={null} where={KNR} cards={three} line={<Heading k="list.soFar" v={{ count: 3, city: 'Karimnagar' }} />} below={<AskAdd />} />, langs: ['te', 'hi'], tall: true },
  { id: 'c1-08-none-in-city', at, tab: true, el: <Home tabs={null} where={KNR} cards={far} line={<><Heading k="list.noneInCity" v={{ city: 'Karimnagar' }} /><AskAdd /></>} />, langs: ['te', 'hi'], tall: true },
  { id: 'c1-09-city-not-known', at, tab: true, el: <Home tabs={null} unknown cards={three} line={<Heading k="list.cityUnknown" />} /> },
  { id: 'c1-10-loading', at, tab: true, el: <Home loading /> },
  { id: 'c1-11-no-such-name', at, tab: true, el: <Home text="Raju" line={null} empty={<NoName />} />, langs: ['te', 'hi'] },
  { id: 'c1-12-no-such-service', at, tab: true, el: <Home text="Keratin" line={null} empty={<NoService />} /> },
  { id: 'c1-13-end-of-list', at, tab: true, el: <Home cards={[SALONS[4], SALONS[5]]} plain line={null} below={<EndLine />} /> },
  { id: 'c1-14-next-page-fails', at, tab: true, el: <Home cards={[SALONS[3], SALONS[4]]} plain line={null} below={<MoreFailed />} /> },
  { id: 'c1-15-offline', at, tab: true, el: <Home above={<OfflineLine />} plain />, langs: ['te'] },
  { id: 'c1-16-back-after-5-minutes', at, tab: true, el: <Home above={<StaleLine />} plain /> },
  { id: 'c1-17-first-time', at, tab: true, el: <Home hint /> },
  { id: 'c1-18-no-photo-no-rating', at, tab: true, el: <Home plain cards={[{ ...SALONS[4], photo: null, load: undefined, knownFor: undefined }, { ...SALONS[2], photo: null, rating: null, deal: undefined, more: undefined, prices: [{ name: 'Haircut', paise: 8000 }] }, SALONS[0]]} /> },
  { id: 'c1-19-hard-photos', at, tab: true, el: <Home plain cards={[{ ...SALONS[1], photo: hard.dark }, { ...SALONS[3], photo: hard.bright, brand: undefined, load: ['FILLING', '17:45'] }, { ...SALONS[5], photo: hard.upright, open: true, till: '21:00' }, { ...SALONS[2], photo: null, deal: undefined }]} />, tall: true },
  { id: 'c1-20-change-place', at: '/places', el: <ChangePlace /> },
  { id: 'c1-21-long-place', at, tab: true, el: <Home where="Lake View Apartments, GK Colony, Yapral" /> },
  { id: 'c2-01-filter', at, tab: true, el: <Home sheet={<FilterSheetNew />} />, langs: ['te', 'hi'] },
  { id: 'c2-02-over-100', at, tab: true, el: <Home sheet={<FilterSheetNew kinds={[]} women={false} count="many" />} /> },
  { id: 'c2-03-count-failed-or-offline', at, tab: true, el: <Home sheet={<FilterSheetNew kinds={['MENS_SALON', 'UNISEX_SALON']} women={false} count={null} />} /> },
  { id: 'c2-04-chosen', at, tab: true, el: <Home tab="MID" on={['Women staff']} cards={[SALONS[0], SALONS[1]]} /> },
  { id: 'c2-05-none-in-this-tab', at, tab: true, el: <Home tab="POCKET" on={['Women staff']} line={null} empty={<NoneHere />} /> },
  { id: 'c2-06-none-in-the-city', at, tab: true, el: <Home on={['Women staff']} tabs={null} line={null} empty={<NoneHere city />} /> },
]
function EndLine() { const w = useW(); return <><p className="flex items-center justify-center gap-2 pt-2 text-center text-sm text-muted"><LineIcon name="check" size={18} />{w('list.end', { city: 'Hyderabad' })}</p><AskAdd /></> }
function MoreFailed() { const w = useW(), t = useT(); return <div role="alert" className="flex flex-col items-center gap-2 pt-1"><p className="text-sm text-bad">{w('list.moreFailed')}</p><Button variant="secondary" className="w-full">{t('common.retry')}</Button></div> }
function OfflineLine() { return <Note icon="wifi" tone="warn">{useW()('list.offline', { time: clock12('16:41') })}</Note> }
function StaleLine() { return <Note icon="clock" act={<Act k="list.refresh" />}>{useW()('list.stale', { time: clock12('16:41') })}</Note> }
/** "Change" (places/ChoosePlace.tsx): as today, with "Find me again" first. */
function ChangePlace() {
  const t = useT(), w = useW()
  const row = (icon: ReactNode, title: string, sub?: string, on = false) => <button type="button" aria-pressed={on} className={`flex min-h-16 w-full items-center gap-3 rounded-2xl border px-4 py-2.5 text-left ${on ? 'border-2 border-brand bg-brand/20' : 'border-line bg-surface'}`}><span className="text-link">{icon}</span><span className="min-w-0 flex-1"><span className="block font-semibold break-words">{title}</span>{sub && <span className="block text-sm break-words text-muted">{sub}</span>}</span>{on && <span className="text-link"><LineIcon name="check" /></span>}</button>
  return (
    <Page back="/" title={t('home.chipsLabel')}>
      {row(<TargetIcon />, w('list.findMe'))}
      <div className="flex flex-col gap-2">{row(<PinIcon size={22} />, 'GK Colony, Yapral', t('home.chipCurrent'), true)}{row(<LineIcon name="home" />, t('misc.placeHome'), 'Habsiguda, Hyderabad')}{row(<PinIcon size={22} />, t('misc.placeWork'), 'HITEC City, Hyderabad')}</div>
      <button type="button" className="inline-flex min-h-12 items-center gap-2 self-start font-semibold text-link"><LineIcon name="plus" />{t('home.chipAdd')}</button>
    </Page>
  )
}
