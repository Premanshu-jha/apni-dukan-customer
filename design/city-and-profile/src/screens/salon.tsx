import { useEffect, useRef, useState, type ReactNode } from 'react'
import { LineIcon } from '../../../../src/components/LineIcon'
import { ServiceCircle, ServicePrice, ServiceText } from '../../../../src/components/ServiceRow'
import { Banner, Button, Card, ErrorState, Page, Switch } from '../../../../src/components/ui'
import { BarberPhoto, BestAtLine } from '../../../../src/features/salon/BarberPicker'
import { PhotoViewer } from '../../../../src/features/salon/SalonGallery'
import { useT } from '../../../../src/i18n'
import { clock12, weekdayName } from '../../../../src/lib/ist'
import { duration, rupees } from '../../../../src/lib/money'
import { kindWords } from '../../../../src/lib/salonFilters'
import { serviceName } from '../../../../src/lib/serviceName'
import { serviceRowLook } from '../../../../src/lib/serviceRowLook'
import { tagText } from '../../../../src/lib/ratings'
import { ADDRESS, front, hard, inside, MORE, PEOPLE, SERVICES, WORK, type Group, type P, type Person } from '../data'
import { CopyBoth, CopyButton, Facts, groupKey, Heart, NoPhoto, Note, Phone, PinIcon, Sheet, Star, TextButton } from '../parts'
import { useW } from '../words'
import type { Scene } from '../main'

const H2 = ({ id, children, more }: { id: string; children: ReactNode; more?: ReactNode }) => <div className="flex items-center justify-between gap-3"><h2 id={id} className="min-w-0 scroll-mt-20 font-display text-lg leading-snug font-semibold">{children}</h2>{more}</div>
const best = (p: Person) => p.best.map((name, i) => ({ serviceId: String(i), name }))
/** Who said it: the round picture and the words that tell the two voices apart. */
function Voice({ icon, tone, title, children }: { icon: 'people' | 'salon'; tone: string; title: string; children: ReactNode }) {
  const id = `voice-${icon}`
  return <section aria-labelledby={id} className="flex flex-col gap-2.5 rounded-2xl border border-line bg-surface p-3.5"><h2 id={id} className="flex items-center gap-2.5 font-semibold"><span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-raised ${tone}`}><LineIcon name={icon} size={18} /></span>{title}</h2>{children}</section>
}
const Small = ({ children }: { children: ReactNode }) => <h3 className="text-sm text-muted">{children}</h3>

/** A person, as components of BarberPicker's row: photo, name, "Woman", what they are best at. */
export function PersonCard({ p, on, wall, low, sub, onClick }: { p: Person; /** In Pick a time: the times below need the room */ low?: boolean; on?: boolean; wall?: boolean; sub?: string; onClick?: () => void }) {
  const w = useW()
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`relative flex shrink-0 flex-col overflow-hidden rounded-2xl bg-surface text-left ${wall ? 'w-full' : 'w-[118px]'} ${on ? 'ring-[3px] ring-brand' : 'ring-1 ring-edge'}`}>
      <BarberPhoto name={p.name} url={p.photo} className={wall ? 'h-[124px] w-full' : low ? 'h-[88px] w-full' : 'h-[104px] w-full'} />
      {on && <span className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-brand text-brand-ink"><LineIcon name="check" size={16} /></span>}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 px-2.5 py-2">
        <span className="text-sm leading-snug font-semibold break-words">{p.name}</span>
        {p.woman && <span className="text-xs font-semibold text-link">{w('page.woman')}</span>}
        {sub && <span className="text-xs leading-snug text-muted">{sub}</span>}
        <BestAtLine bestAt={best(p)} />
      </span>
    </button>
  )
}

/** The photos, 208 px high: swipe, or tap to see one large. Only "1 / 4" stands on them. */
function Photos({ urls, name }: { urls: string[]; name: string }) {
  const t = useT()
  const [at, setAt] = useState(0)
  if (!urls.length) return <div className="-mx-4 -mt-3"><NoPhoto name={name} /></div>
  return (
    <div className="relative -mx-4 -mt-3">
      <div onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))} className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]">{urls.map((u, i) => <button key={i} type="button" aria-label={t('look.photoOf', { at: i + 1, total: urls.length })} className="block h-52 w-full shrink-0 snap-center overflow-hidden bg-raised"><img src={u} alt={i ? '' : name} className="h-full w-full object-cover object-[50%_35%]" /></button>)}</div>
      {urls.length > 1 && <span className="pointer-events-none absolute right-3 bottom-3 flex items-center gap-1.5 rounded-full bg-scrim/85 px-3 py-1.5 text-sm font-semibold text-ink"><LineIcon name="image" size={18} />{at + 1} / {urls.length}</span>}
    </div>
  )
}
/** Directions, Share, Save: three of one size, 48 high, under the facts and never on the photo. */
function Three({ saved }: { saved?: boolean }) {
  const t = useT(), w = useW()
  const one = 'flex min-h-12 min-w-0 flex-wrap content-center items-center justify-center gap-x-1 rounded-xl border border-edge bg-raised px-0.5 py-1.5 text-[0.9375rem] font-semibold active:bg-line'
  return <div className="grid grid-cols-3 gap-2"><button type="button" className={one}><span className="text-link"><PinIcon /></span>{w('page.directions')}</button><button type="button" className={one}><span className="text-link"><LineIcon name="share" size={20} /></span>{w('page.share')}</button><button type="button" aria-pressed={saved} className={one}><span className="text-link"><Heart on={saved} size={20} /></span>{t(saved ? 'saved.saved' : 'saved.save')}</button></div>
}

interface SalonProps {
  name?: string; photos?: string[]; rating?: [number, number] | 'new'; group?: Group | null; brand?: [string, number]; praise?: boolean; /** The ready line's code (says.readyLine) */ readyLine?: string | null; /** The owner's typed words: shown as typed */ ownWords?: string; /** Came from a search for this service: it stands first */ searched?: string; known?: string[]; good?: string[]; women?: boolean; free?: string | null; offer?: boolean
  people?: Person[]; work?: number; landmark?: boolean; phone?: boolean; services?: (P & { min: number })[]; ticked?: string[]; top?: ReactNode; over?: ReactNode; closed?: boolean; address?: string; km?: number; saved?: boolean; blocked?: ReactNode; all?: boolean
}
const GOOD = ['womenRoom', 'ac', 'parking', 'children']
/** C3. The salon's page (salon/SalonPage.tsx): photo, the facts to decide on, then the prices; everything else after them. */
export function SalonPageNew({ name = 'Sree Style Salon', photos = [front.sree, ...inside], rating = [4.6, 120], group = 'MID', brand, praise = true, readyLine = 'ready2', ownWords, searched, known = ['Beard trim', 'Facial', 'Hair colour'], good = GOOD, women = true, free = '17:00', offer, people = PEOPLE.slice(0, 4), work = 12, landmark = true, phone = true, services = [...SERVICES, ...MORE], ticked = [], top, over, closed, address = ADDRESS, km = 0.4, saved, blocked, all: a0 = false }: SalonProps) {
  const t = useT(), w = useW()
  const [on, setOn] = useState(ticked), [all, setAll] = useState(a0), [seen, setSeen] = useState(true)
  const list = useRef<HTMLUListElement>(null)
  // The first price is on the screen, above the footer: then the footer only says what to do
  useEffect(() => {
    const look = () => { const r = list.current?.getBoundingClientRect(); if (r) setSeen(r.top < innerHeight - 7 * parseFloat(getComputedStyle(document.documentElement).fontSize) && r.bottom > 120) }
    look(); addEventListener('scroll', look, { passive: true }); addEventListener('resize', look)
    // The phone's text size changed, or a part above came later
    const grown = new ResizeObserver(look); grown.observe(document.body); if (list.current) grown.observe(list.current)
    return () => { grown.disconnect(); removeEventListener('scroll', look); removeEventListener('resize', look) }
  }, [])
  const first = searched ? [searched, ...known.filter((k) => k !== searched)] : known
  const sorted = [...first.flatMap((k) => services.filter((s) => s.name === k)), ...services.filter((s) => !first.includes(s.name))]
  const line = ownWords ?? (readyLine && w(`says.${readyLine}`))
  const shown = all || sorted.length <= 7 ? sorted : [...sorted.slice(0, 6), ...sorted.slice(6).filter((s) => on.includes(s.name))]
  const picked = services.filter((s) => on.includes(s.name))
  const go = () => document.getElementById('services-title')?.scrollIntoView({ block: 'start' })
  const tick = (n: string) => setOn(on.includes(n) ? on.filter((x) => x !== n) : [...on, n])
  const dot = <span aria-hidden className="text-muted">·</span>
  return (
    <Page back="/" title={name} tight footer={
      picked.length ? <div className="flex flex-wrap items-center gap-x-3 gap-y-2"><div className="min-w-0 flex-[999_1_8rem]"><p className="font-semibold">{t('salon.servicesCount', { count: picked.length })} · {rupees(picked.reduce((n, s) => n + s.paise, 0), picked.some((s) => s.from))}</p><p className="text-sm text-muted">{t('salon.aboutDurationStart', { duration: duration(picked.reduce((n, s) => n + s.min, 0)) })}</p></div><Button className="flex-[1_0_auto]">{t('salon.pickTime')}</Button></div>
        : blocked ? <p className="py-0.5 text-center text-sm text-muted">{t('salon.notTakingOnline')}</p>
          : seen ? <p className="py-0.5 text-center text-sm font-medium">{w('page.tickHint')}</p>
            : <Button className="w-full" onClick={go}>{w('page.seeServices')}</Button>}>
      {top && <div className="pb-4">{top}</div>}
      <Photos urls={photos} name={name} />
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-[1.375rem] leading-tight font-bold break-words">{name}</h2>
        <p className="flex flex-wrap items-center gap-x-1.5 text-[0.9375rem] leading-snug">
          {rating === 'new' ? <span className="font-semibold">{t('misc.ratingNew')}</span> : <span className="inline-flex items-center gap-1 font-semibold text-accent"><Star />{rating[0].toFixed(1)} ({rating[1]})</span>}
          {group && <>{dot}<button type="button" aria-haspopup="dialog" className="-my-2.5 inline-flex min-h-11 items-center font-semibold text-link underline decoration-dotted underline-offset-4">{w(groupKey(group))}</button></>}
          {dot}<span className="text-muted">{t(kindWords('UNISEX_SALON', true)!)}</span>
        </p>
        {brand && <p className="text-sm break-words text-muted">{w('list.brand', { brand: brand[0], count: brand[1] })}</p>}
        {praise && <p className="text-sm leading-snug"><span className="text-muted">{w('page.customersLine', { tags: '|' }).split('|')[0]}</span>{([['CLEAN', 12], ['ON_TIME', 9]] as const).map(([tag, n], i) => <span key={tag} className="whitespace-nowrap">{i > 0 && ' · '}{tagText(tag)} <span className="text-muted">({n})</span></span>)}</p>}
<Facts className="text-sm leading-snug"><span className={closed ? 'font-semibold text-muted' : 'font-semibold text-good'}>{closed ? t('misc.closedNow') : t('misc.openTill', { time: clock12('21:00') })}</span><span>{w('list.km', { km: km.toFixed(1) })}</span>{free && !blocked && <span className="font-semibold">{t('salon.busyNextFree', { when: clock12(free) })}</span>}</Facts>
      </div>
      <Three saved={saved} />
      {blocked}
      {women && <button type="button" aria-haspopup="dialog" className="-my-3 inline-flex min-h-11 items-center gap-1.5 self-start text-[0.9375rem] font-semibold text-link"><LineIcon name="check" size={18} /><span className="pillword font-semibold!">{w('page.womenStaff')}</span><span aria-hidden>›</span></button>}
      {offer && <section aria-label={t('salon.offers')} className="rounded-xl border border-l-4 border-accent/45 -mt-1 border-l-accent bg-surface px-3 py-1.5 text-sm leading-snug font-semibold text-accent">{w('list.offerToday', { service: serviceName('Beard trim'), price: rupees(12000), from: clock12('14:00'), to: clock12('19:00') })}</section>}
      <section aria-labelledby="services-title" className="flex flex-col gap-2"><H2 id="services-title">{t('salon.services')}</H2>
        <ul ref={list} className="flex flex-col gap-2">{shown.map((x) => { const o = on.includes(x.name); return <li key={x.name}><label className={`flex min-h-14 flex-wrap items-center gap-x-2.5 gap-y-1 rounded-xl ${serviceRowLook(o).replace('py-3', 'py-2.5').replace('py-[11px]', 'py-[9px]')}`}><input type="checkbox" checked={o} onChange={() => tick(x.name)} className="tick" /><ServiceCircle service={x} /><ServiceText name={serviceName(x.name)}>{duration(x.min)}</ServiceText><span className="ml-auto"><ServicePrice>{rupees(x.paise, x.from)}</ServicePrice></span></label></li> })}</ul>
        {!all && sorted.length > 7 && <Button variant="secondary" className="font-semibold" onClick={() => setAll(true)}>{w('page.seeAllServices', { count: sorted.length })}</Button>}
      </section>
      <div className="mt-1 flex flex-col gap-5">
      <Card><Switch label={t('salon.offerMessagesLabel')} hint={t('salon.offerMessagesOffHint')} on={false} onChange={() => {}} /></Card>
      {(line || known.length > 0 || good.length > 0) && <Voice icon="salon" tone="text-link" title={w('page.salonSays')}>
        {line && <p className="font-display text-lg leading-snug font-semibold break-words">{line}</p>}
        {known.length > 0 && <div className="flex flex-col gap-2"><Small>{w('page.knownFor')}</Small><ul className={`grid gap-2 ${known.length > 1 ? 'grid-cols-3' : 'grid-cols-1'}`}>{known.map((k) => <li key={k}><button type="button" onClick={() => { setOn([...new Set([...on, k])]); go() }} className={`flex h-full min-h-[88px] w-full items-center gap-1 rounded-xl border border-line bg-raised px-1.5 py-2 text-center text-sm leading-tight font-semibold active:border-brand ${known.length > 1 ? 'flex-col' : 'px-3!'}`}><ServiceCircle service={{ name: k }} /><span className="my-auto [overflow-wrap:anywhere] hyphens-auto">{serviceName(k)}</span></button></li>)}</ul></div>}
        {good.length > 0 && <div className="flex flex-col gap-2"><Small>{w('page.goodToKnow')}</Small><ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5">{good.map((g) => <li key={g} className="inline-flex min-h-7 items-center gap-1.5 text-sm"><span className="text-link"><LineIcon name="check" size={18} /></span>{w(`page.${g}`)}</li>)}</ul></div>}
      </Voice>}
      {people.length > 0 && <section aria-labelledby="people-title" className="flex flex-col gap-2"><H2 id="people-title" more={people.length >= 7 ? <TextButton className="shrink-0 text-sm whitespace-nowrap">{t('barber.seeAll', { count: people.length })}</TextButton> : undefined}>{w('page.whoWorks')}</H2><div className="-mx-4 flex gap-2.5 overflow-x-auto px-4 py-1 [scrollbar-width:none]">{people.map((p) => <PersonCard key={p.id} p={p} />)}</div></section>}
      {work > 0 && <section aria-labelledby="work-title" className="flex flex-col gap-3"><H2 id="work-title">{w('page.ourWork')}</H2><ul className="grid grid-cols-3 gap-1.5">{WORK.slice(0, Math.min(work, 6)).map((p, i) => <li key={p.id}><button type="button" aria-label={w('page.workPhoto', { service: serviceName(p.service), at: i + 1, total: work })} className="relative block aspect-square w-full overflow-hidden rounded-xl bg-raised"><img src={p.url} alt="" className="h-full w-full object-cover" /><span aria-hidden className="absolute inset-x-0 bottom-0 bg-linear-to-t from-scrim/95 to-scrim/0 px-1.5 pt-6 pb-1.5 text-left text-xs leading-tight font-semibold text-white">{serviceName(p.service)}</span></button></li>)}</ul>{work > 6 && <Button variant="secondary">{w('page.seeWork', { count: work })}</Button>}</section>}
      <section aria-labelledby="hours-title" className="flex flex-col gap-2"><H2 id="hours-title">{t('salon.openingHours')}</H2><dl className="grid grid-cols-[4rem_1fr] gap-y-1 text-sm">{[1, 2, 3, 4, 5, 6, 7].map((d) => <div key={d} className="contents"><dt className={d === 6 ? 'font-semibold' : 'text-muted'}>{weekdayName(d)}</dt><dd className={d === 6 ? 'font-semibold' : ''}>{d === 2 ? t('salon.closed') : `${clock12('09:00')} – ${clock12('21:00')}`}</dd></div>)}</dl></section>
      <section aria-labelledby="address-title" className="flex flex-col gap-3"><H2 id="address-title">{w('page.addressPhone')}</H2>
        <Card className="flex flex-col gap-3">
          <div><p className="break-words select-all">{address}</p>{landmark && <p className="mt-1.5 flex items-start gap-2 text-sm text-balance text-muted"><span className="text-link"><PinIcon size={18} /></span>Opposite the water tank, above the medical shop</p>}</div>
          {phone && <div className="border-t border-line pt-3"><p className="text-sm text-muted">{w('page.phone')}</p><Phone className="text-lg" /></div>}
          {phone ? <CopyBoth /> : <CopyButton big>{t('bookings.copyAddress')}</CopyButton>}
        </Card>
      </section>
      <section aria-labelledby="about-title" className="flex flex-col gap-1 border-t border-line pt-4 text-sm"><h2 id="about-title" className="text-base font-semibold">{t('salon.complaintTitle')}</h2><p className="flex flex-wrap gap-x-6"><TextButton>{w('page.tellUsChat')}</TextButton><TextButton>{w('page.contact')}</TextButton></p><p className="text-muted">{t('salon.listOrder')}</p><p className="mt-1 text-muted">{t('salon.regGst', { number: '36ABCDE1234F1Z5' })}</p></section>
      </div>
      {over}
    </Page>
  )
}
function PersonSheet({ p }: { p: Person }) {
  const w = useW()
  return <Sheet title={p.name} ><div className="flex flex-col gap-4"><div className="flex items-center gap-4"><BarberPhoto name={p.name} url={p.photo} className="h-28 w-28 shrink-0 rounded-2xl" /><div className="flex min-w-0 flex-col gap-1.5">{p.woman && <span className="font-semibold text-link">{w('page.woman')}</span>}<BestAtLine bestAt={best(p)} /></div></div><Button>{w('page.bookWith', { name: p.name })}</Button></div></Sheet>
}
function Told({ title, body, wrong }: { title: string; body: string; wrong?: boolean }) {
  const w = useW(), t = useT()
  return <Sheet title={w(title)} ><div className="flex flex-col gap-4"><p>{w(body)}</p>{wrong && <TextButton className="self-start">{w('page.isWrong')}</TextButton>}<Button variant="secondary">{t('common.close')}</Button></div></Sheet>
}
function AllPeople() {
  const t = useT(), w = useW()
  return <Sheet title={w('page.whoWorks')} ><div className="flex flex-col gap-4"><div className="-mx-1 grid max-h-[65dvh] grid-cols-2 gap-3 overflow-y-auto p-1">{PEOPLE.map((p) => <PersonCard key={p.id} p={p} wall />)}</div><Button variant="secondary">{t('common.close')}</Button></div></Sheet>
}
function AllWork() {
  const w = useW()
  return <Page title={w('page.ourWork')} back><ul className="grid grid-cols-2 gap-2">{WORK.map((p, i) => <li key={p.id}><button type="button" aria-label={w('page.workPhoto', { service: serviceName(p.service), at: i + 1, total: 12 })} className="relative block aspect-square w-full overflow-hidden rounded-xl"><img src={p.url} alt="" className="h-full w-full object-cover" /><span aria-hidden className="absolute inset-x-0 bottom-0 bg-linear-to-t from-scrim/95 to-scrim/0 px-2.5 pt-8 pb-2 text-left text-sm font-semibold text-white">{serviceName(p.service)}</span></button></li>)}</ul></Page>
}
/** A work photo, large: SalonGallery's PhotoViewer with the photo's service as its name, and the one link for a report. */
function WorkViewer({ sheet, hidden }: { sheet?: ReactNode; hidden?: boolean }) {
  const w = useW()
  const [i, setI] = useState(1)
  return <Page back="/" title="Sree Style Salon"><PhotoViewer urls={WORK.map((x, n) => (hidden && n === 1 ? HIDDEN : x.url))} name={serviceName(WORK[i].service)} index={i} onIndex={setI} onClose={() => {}} /><div className="fixed inset-x-0 bottom-[84px] z-30 flex justify-center"><TextButton className="px-3 text-sm">{w('page.photoWrong')}</TextButton></div>{sheet && <div className="relative z-40">{sheet}</div>}</Page>
}
const HIDDEN = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><rect width="600" height="600" fill="#15305f"/></svg>')}`
const WHY = ['me', 'nudityOrFake', 'under18', 'notTheirs', 'other']
/** C4. "What's wrong?" */
function Report({ chosen = null, done, failed }: { chosen?: string | null; done?: 'hidden' | 'willLook' | 'already'; failed?: boolean }) {
  const w = useW(), t = useT()
  const [on, setOn] = useState(chosen)
  if (done) return <Sheet title={w('page.photoWrong')} ><div role="status" className="flex flex-col gap-5"><div className="flex items-center gap-4">{done === 'hidden' ? <span aria-hidden className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-raised text-muted"><LineIcon name="lock" size={30} /></span> : <img src={WORK[1].url} alt="" className="h-20 w-20 shrink-0 rounded-xl object-cover" />}<p className="min-w-0 text-base leading-snug">{w(`report.${done}`)}</p></div><Button variant="secondary">{t('common.close')}</Button></div></Sheet>
  return (
    <Sheet title={w('report.title')} onClose={() => {}}>
      <div className="flex flex-col gap-4">
        <img src={WORK[1].url} alt="" className="h-20 w-20 rounded-xl object-cover" />
        <div role="radiogroup" aria-label={w('report.title')} className="flex flex-col gap-2">{WHY.map((k) => <button key={k} type="button" role="radio" aria-checked={on === k} onClick={() => setOn(k)} className={`flex min-h-12 items-center gap-3 rounded-xl border px-3.5 py-2 text-left leading-snug ${on === k ? 'border-brand bg-brand-deep font-semibold text-brand-deep-ink' : 'border-line bg-bg'}`}><span aria-hidden className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${on === k ? 'border-white' : 'border-muted'}`}>{on === k && <span className="h-2.5 w-2.5 rounded-full bg-white" />}</span>{w(`report.${k}`)}</button>)}</div>
        {failed && <Banner tone="bad">{w('report.notSent')}</Banner>}
        <Button disabled={!on}>{w('report.send')}</Button>
      </div>
    </Sheet>
  )
}
const grey = 'animate-pulse rounded-xl bg-raised motion-reduce:animate-none'
function LoadingSalon() { const t = useT(); return <Page back="/" title={t('home.categorySalon')}><span role="status" className="sr-only">{t('common.loading')}</span><div aria-hidden className="flex flex-col gap-4"><span className="-mx-4 -mt-4 block h-52 animate-pulse bg-raised motion-reduce:animate-none" /><span className={`${grey} h-7 w-3/4`} /><span className={`${grey} h-4 w-2/3`} /><span className={`${grey} h-4 w-5/6`} /><span className="grid grid-cols-3 gap-2">{[0, 1, 2].map((i) => <span key={i} className={`${grey} h-12`} />)}</span><span className={`${grey} h-5 w-1/3`} />{[0, 1, 2].map((i) => <span key={i} className={`${grey} h-16`} />)}</div></Page> }
const Failed = () => { const t = useT(); return <Page back="/"><ErrorState message={t('error.NETWORK')} onRetry={() => {}} /></Page> }
const Off = () => { const w = useW(); return <Note icon="wifi" tone="warn">{w('list.offline', { time: clock12('16:41') })}</Note> }
const Paused = () => { const t = useT(); return <Banner tone="warn">{t('salon.pausedUntil', { time: `${t('misc.dayTomorrow')}, ${clock12('09:00')}` })}</Banner> }
const at = '/salons/a'
const big = [{ name: "Women's haircut", paise: 124900, min: 60 }, { name: 'Bridal make-up', paise: 2500000, from: true, min: 240 }, { name: 'Hair straightening', paise: 899900, from: true, min: 180 }, ...SERVICES, ...MORE.filter((x) => !['Bridal make-up', 'Hair straightening', "Women's haircut"].includes(x.name))]
export const salonScenes: Scene[] = [
  { id: 'c3-01-full', at, el: <SalonPageNew people={PEOPLE} />, langs: ['te', 'hi'], tall: true },
  { id: 'c3-02-picked', at, el: <SalonPageNew ticked={['Beard trim', 'Facial']} saved /> },
  { id: 'c3-03-little-content', at, el: <SalonPageNew name="Peacock Hair Studio" photos={[front.peacock]} rating="new" group={null} praise={false} readyLine={null} known={[]} good={[]} women={false} people={[]} work={0} landmark={false} free="17:30" services={SERVICES.slice(0, 2)} />, tall: true },
  { id: 'c3-04-long-names', at, el: <SalonPageNew name="Sri Venkateswara Unisex Hair and Beauty Salon, Yapral Main Road Branch" brand={['Sri Venkateswara Hair and Beauty', 28]} known={['Bridal make-up', 'Hair straightening', "Women's haircut"]} services={big} ownWords="Customers in Yapral have trusted our family with weddings and functions for years." address="Shop 12-13-1098/A, Ground Floor, Sri Lakshmi Narasimha Complex, GK Colony Main Road, Yapral, Secunderabad 500087" km={15.3} />, langs: ['te', 'hi'], tall: true },
  { id: 'c3-05-no-photo-no-number', at, el: <SalonPageNew photos={[]} phone={false} rating="new" praise={false} />, tall: true },
  { id: 'c3-06-loading', at, el: <LoadingSalon /> },
  { id: 'c3-07-error', at, el: <Failed /> },
  { id: 'c3-08-offline', at, el: <SalonPageNew top={<Off />} /> },
  { id: 'c3-09-paused', at, el: <SalonPageNew blocked={<Paused />} closed /> },
  { id: 'c3-10-first-time', at, el: <SalonPageNew /> },
  { id: 'c3-11-person', at, el: <SalonPageNew over={<PersonSheet p={PEOPLE[1]} />} />, langs: ['te'] },
  { id: 'c3-12-see-all-people', at, el: <SalonPageNew over={<AllPeople />} /> },
  { id: 'c3-13-women-staff-told', at, el: <SalonPageNew over={<Told title="page.womenStaff" body="look.womenStaffMeans" wrong />} />, langs: ['te', 'hi'] },
  { id: 'c3-14-price-group-told', at, el: <SalonPageNew over={<Told title="list.tabMid" body="page.priceGroupMeans" />} /> },
  { id: 'c3-15-all-work', at, el: <AllWork />, tall: true },
  { id: 'c3-16-work-photo-large', at, el: <WorkViewer />, langs: ['te'] },
  { id: 'c3-17-all-services', at, el: <SalonPageNew all />, tall: true },
  { id: 'c3-23-came-from-haircut', at, el: <SalonPageNew searched="Haircut" /> },
  { id: 'c3-18-offer', at, el: <SalonPageNew offer />, langs: ['te', 'hi'] },
  { id: 'c3-19-dark-photo', at, el: <SalonPageNew name="Lotus Beauty Parlour" photos={[hard.dark, ...inside]} /> },
  { id: 'c3-20-bright-photo', at, el: <SalonPageNew name="Mint & Rose" photos={[hard.bright, ...inside]} /> },
  { id: 'c3-21-upright-photo', at, el: <SalonPageNew name="Nawab Grooming Lounge" photos={[hard.upright, ...inside]} /> },
  { id: 'c3-22-long-names-picked', at, el: <SalonPageNew name="Sri Venkateswara Unisex Hair and Beauty Salon, Yapral Main Road Branch" brand={['Sri Venkateswara Hair and Beauty', 28]} known={['Bridal make-up', 'Hair straightening', "Women's haircut"]} services={big} ticked={['Bridal make-up', 'Hair straightening']} km={15.3} />, langs: ['te', 'hi'] },
  { id: 'c4-01-whats-wrong', at, el: <WorkViewer sheet={<Report />} /> },
  { id: 'c4-02-chosen', at, el: <WorkViewer sheet={<Report chosen="me" />} /> },
  { id: 'c4-03-hidden', at, el: <WorkViewer hidden sheet={<Report done="hidden" />} /> },
  { id: 'c4-04-our-team-looks', at, el: <WorkViewer sheet={<Report done="willLook" />} /> },
  { id: 'c4-05-already-told', at, el: <WorkViewer sheet={<Report done="already" />} /> },
  { id: 'c4-06-not-sent', at, el: <WorkViewer sheet={<Report chosen="notTheirs" failed />} /> },
]
