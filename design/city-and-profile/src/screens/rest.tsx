import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ErrorBoundary } from '../../../../src/components/ErrorBoundary'
import { LineIcon } from '../../../../src/components/LineIcon'
import { ServiceCircle, ServicePrice, ServiceText } from '../../../../src/components/ServiceRow'
import { Banner, Button, Card, Chip, Page, Spinner, Switch } from '../../../../src/components/ui'
import { CodeStep } from '../../../../src/features/auth/CodeStep'
import { PhoneStep } from '../../../../src/features/auth/PhoneStep'
import { BOOKING_RULES } from '../../../../src/features/guide/rules'
import { LegalPage, Section } from '../../../../src/features/legal/LegalPage'
import { BarberPhoto } from '../../../../src/features/salon/BarberPicker'
import { BusyLegend, DayDot } from '../../../../src/features/salon/busy'
import { useT } from '../../../../src/i18n'
import { BUSINESS } from '../../../../src/lib/business'
import { addDays, clock12, dateTimeIst, dayLabel, todayIst } from '../../../../src/lib/ist'
import { duration, rupees } from '../../../../src/lib/money'
import { TAGS, tagText } from '../../../../src/lib/ratings'
import { serviceName } from '../../../../src/lib/serviceName'
import { ADDRESS, PEOPLE, PHONE, SALONS, SERVICES, type Person } from '../data'
import { CopyIcon, PinIcon, Star, TextButton } from '../parts'
import { useW } from '../words'
import type { Scene } from '../main'
import { SalonCard } from './list'
import { OverPill, PAPER } from './lost'
import { PersonCard } from './salon'

/* ---------- C5. Pick a time (salon/BookTime.tsx, BarberPicker.tsx) ---------- */
function Anyone({ on, sub, faces, onClick }: { on?: boolean; sub?: string; faces: Person[]; onClick?: () => void }) {
  const t = useT()
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`relative flex w-[118px] shrink-0 flex-col overflow-hidden rounded-2xl bg-surface text-left ${on ? 'ring-[3px] ring-brand' : 'ring-1 ring-edge'}`}>
      <span className="relative block h-[88px] w-full bg-linear-150 from-[#2a69bd] to-raised"><span className="absolute inset-0 grid grid-cols-2">{faces.slice(0, faces.length > 3 ? 4 : 2).map((p) => <BarberPhoto key={p.id} small name={p.name} url={p.photo} className="h-full w-full" />)}</span><span className="absolute inset-0 bg-bg/40" /><span className="absolute inset-0 flex items-center justify-center"><span className="flex h-12 w-12 items-center justify-center rounded-full bg-bg/85 text-white"><LineIcon name="people" size={26} /></span></span></span>
      {on && <span className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-brand text-brand-ink"><LineIcon name="check" size={16} /></span>}
      <span className="flex flex-col gap-0.5 px-2.5 py-2"><span className="text-sm leading-snug font-semibold">{t('barber.any')}</span>{sub && <span className="text-xs leading-snug text-muted">{sub}</span>}</span>
    </button>
  )
}
/** A free time: when it starts, large; when it ends, small. 52 px high. */
function Slot({ from, min, on, onClick }: { from: string; min: number; on: boolean; onClick: () => void }) {
  const t = useT()
  const [h, m] = from.split(':').map(Number), e = h * 60 + m + min
  return <button type="button" aria-pressed={on} onClick={onClick} className={`flex min-h-[3.25rem] flex-col items-center justify-center rounded-xl border px-1 leading-tight whitespace-nowrap transition-colors ${on ? 'border-brand bg-brand-deep text-white' : 'border-edge bg-surface'}`}><span className="font-semibold">{clock12(from)}</span><span className={`text-xs ${on ? '' : 'text-muted'}`}>{t('salon.slotEnds', { time: clock12(`${String(Math.floor(e / 60)).padStart(2, '0')}:${String(e % 60).padStart(2, '0')}`) })}</span></button>
}
function PickTime({ service = 2, people = PEOPLE.slice(0, 5), filter, chosen, none, noWoman, loading, time = null }: { service?: number; people?: Person[]; filter?: boolean; chosen?: string; none?: boolean; noWoman?: boolean; loading?: boolean; time?: string | null }) {
  const t = useT(), w = useW()
  const only = people.length === 1
  // No woman told: nobody is chosen for them
  const [who, setWho] = useState<string | null | undefined>(noWoman ? undefined : chosen ?? (only ? people[0].id : null)), [at, setAt] = useState<string | null>(time)
  const list = filter ? [...people.filter((p) => p.woman), ...people.filter((p) => !p.woman)] : people
  const s = SERVICES[service], him = PEOPLE.find((p) => p.id === who), other = filter ? list.find((p) => p.woman && p.id !== chosen) : undefined
  const full = Boolean(none && him && him.id === chosen)
  // Never a grey button: a sentence while times wait to be chosen, nothing where there are no times
  const footer = at ? <Button className="w-full">{t('salon.continueWithPrice', { time: clock12(at), price: rupees(s.paise) })}</Button>
    : who === undefined || loading || full ? undefined : <p className="py-0.5 text-center text-sm font-semibold text-ink">{w('book.chooseTime')}</p>
  const groups: [string, string[]][] = [['salon.evening', ['17:15', '17:45', '18:00', '18:30', '19:00', '19:15', '19:45', '20:00']]]
  return (
    <Page back="/salons/a" title={t('salon.pickTimeTitle')} tight footer={footer}>
      <p className="text-sm leading-snug"><span className="font-semibold">Sree Style Salon</span><span className="text-muted"> · {serviceName(s.name)} · {t('salon.aboutDuration', { duration: duration(s.min) })}</span></p>
      {noWoman && <div role="status" className="flex flex-col gap-1 rounded-xl border border-line bg-raised px-4 pt-3 pb-1 text-[0.9375rem] leading-snug"><p>{w('barber.noWoman', { service: serviceName(s.name) })}</p><TextButton className="self-start">{t('salon.changeServices')}</TextButton></div>}
      <section className="flex flex-col gap-1.5"><h2 className="font-semibold">{t('barber.title')}</h2><div className="-mx-4 flex gap-2.5 overflow-x-auto px-4 py-1 [scrollbar-width:none]">{!filter && !only && <Anyone faces={noWoman ? people.filter((p) => !p.woman) : people} on={who === null} onClick={() => setWho(null)} />}{list.filter((p) => !filter || p.woman).map((p) => <PersonCard low key={p.id} p={p} on={who === p.id} onClick={() => setWho(p.id)} />)}{filter && <Anyone faces={people} on={who === null} sub={w('barber.anyMayBe')} onClick={() => setWho(null)} />}{filter && list.filter((p) => !p.woman).map((p) => <PersonCard low key={p.id} p={p} on={who === p.id} onClick={() => setWho(p.id)} />)}</div></section>
      <div role="group" aria-label={t('salon.dayLabel')} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">{[0, 1, 2, 3, 4].map((i) => { const d = addDays(todayIst(), i); const day = { date: d, level: none && i < 2 ? 'FULL' : i === 1 ? 'FILLING' : 'MANY' } as never; return <Chip key={d} selected={i === 0} onClick={() => {}}><span className="pillword block">{dayLabel(d)}</span><DayDot day={day} selected={i === 0} /></Chip> })}</div>
      {who === undefined ? <p role="status" className="rounded-xl border border-dashed border-edge/60 px-4 py-6 text-center leading-snug text-muted">{w('barber.chooseWho')}</p> : loading ? <div className="flex min-h-40 items-center justify-center"><Spinner label={t('salon.checkingTimes')} /></div> : full && him ? (
        <div className="flex flex-col gap-3 pt-1"><p className="text-center font-display text-lg leading-snug font-semibold text-balance">{t('barber.noneTitle', { name: him.name })}</p><div className="flex w-full flex-col gap-2">{other && <Button className="w-full" onClick={() => setWho(other.id)}>{w('barber.seeToday', { name: other.name })}</Button>}<Button variant={other ? 'secondary' : 'primary'} className="w-full">{t('barber.nextDay', { name: him.name, day: dayLabel(addDays(todayIst(), 2)) })}</Button><Button variant="secondary" className="w-full flex-col gap-0! py-1.5" onClick={() => setWho(null)}><span>{t('barber.showAny')}</span>{filter && <span className="text-xs text-muted">{w('barber.anyMayBe')}</span>}</Button></div></div>
      ) : <div className="flex flex-col gap-3">{/* The colours explain the days, so they stand under them: never behind the footer */}<BusyLegend />{groups.map(([g, times]) => <section key={g} className="flex flex-col gap-2"><h3 className="text-sm font-medium text-muted">{t(g)}</h3><div className="grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-2">{times.map((x) => <Slot key={x} from={x} min={s.min} on={at === x} onClick={() => setAt(x)} />)}</div></section>)}</div>}
    </Page>
  )
}

/* ---------- C6. Confirm (salon/ConfirmBooking.tsx) ---------- */
function Confirm({ km = 4.2, error, long }: { km?: number; error?: boolean; long?: boolean }) {
  const t = useT(), w = useW()
  const lines = [SERVICES[2]]
  return (
    <Page back="/salons/a/book" title={w('book.confirmTitle')} footer={<>{error && <div role="alert" className="mb-2"><Banner tone="bad" live={false}>{w('book.failed')} <button type="button" className="-my-3 inline-flex min-h-11 items-center font-semibold underline underline-offset-4">{t('common.retry')}</button></Banner><div className="flex justify-center"><TextButton className="gap-2 text-sm"><LineIcon name="chat" size={18} />{w('page.tellUsChat')}</TextButton></div></div>}<Button className="w-full">{t('salon.bookNow')}</Button><p className="mt-2 text-xs text-muted">{t('salon.bookRules', BOOKING_RULES)}</p></>}>
      <Card className="flex flex-col gap-3">
        <div className="flex flex-col gap-1"><p className="text-lg leading-snug font-semibold break-words">{long ? 'Sri Venkateswara Unisex Hair and Beauty Salon, Yapral Main Road Branch' : 'Sree Style Salon'}</p><p className="text-sm break-words text-muted">{ADDRESS}</p><p className="text-sm text-muted"><span className="whitespace-nowrap select-all">{PHONE}</span>{km < 5 && <span className="whitespace-nowrap"> · {t('salon.kmAway', { km: km.toFixed(1) })}</span>}</p></div>
        {km >= 5 && <p className="flex items-center gap-2.5 rounded-xl border border-warn/45 px-3 py-2.5 font-semibold text-warn"><LineIcon name="warn" />{w('way.farAway', { km: Math.round(km) })}</p>}
        <p className="font-display text-xl font-bold">{dateTimeIst('2026-12-26T18:00:00+05:30')}</p>
        <div className="flex items-center gap-4 border-t border-line pt-3"><BarberPhoto name="Lakshmi" url={PEOPLE[0].photo} className="h-[72px] w-[72px] shrink-0 rounded-2xl" /><div><p className="text-lg leading-snug font-semibold">{t('barber.with', { name: 'Lakshmi' })}</p><p className="text-sm font-semibold text-link">{w('page.woman')}</p></div></div>
        <ul className="flex flex-col gap-2 border-t border-line pt-3">{lines.map((s) => <li key={s.name} className="flex items-center gap-3"><ServiceCircle service={s} /><ServiceText name={serviceName(s.name)}>{duration(s.min)}</ServiceText><ServicePrice>{rupees(s.paise)}</ServicePrice></li>)}</ul>
        <div className="flex justify-between gap-3 border-t border-line pt-3 font-bold"><span>{t('salon.totalAbout', { duration: duration(45) })}</span><span>{rupees(90000)}</span></div>
      </Card>
      <Card><Switch label={t('salon.earlierAlertLabel')} hint={t('salon.earlierAlertHint')} on={false} onChange={() => {}} /></Card>
      <p className="text-sm text-muted">{t('barber.ifAway', { name: 'Lakshmi' })}</p><p className="text-sm text-muted">{t('salon.payAtSalon')}</p><p className="text-sm text-muted">{t('salon.salonSeesYou')}</p>
    </Page>
  )
}

/* ---------- C10. Rate your visit (ratings/RateVisit.tsx) ---------- */
function Rate({ stars: first = 0, paid: p0 = null, from, sent, failed }: { stars?: number; paid?: string | null; from?: boolean; sent?: boolean; failed?: boolean }) {
  const t = useT(), w = useW()
  const [stars, setStars] = useState(first), [paid, setPaid] = useState(p0), [tags, setTags] = useState<string[]>(first ? ['CLEAN'] : [])
  const words = ['', 'ratings.wordPoor', 'ratings.wordNotGreat', 'ratings.wordOkay', 'ratings.wordGood', 'ratings.wordExcellent']
  return (
    <Page back="/bookings" title={t('bookings.bookingNo', { no: 'K7M2QX' })}>
      <section className={`${PAPER} flex flex-col gap-0.5 px-4 py-3.5`}><div className="flex items-start justify-between gap-3"><p className="text-lg font-semibold text-white">Sree Style Salon</p><OverPill status="COMPLETED" /></div><p className="font-semibold">{dateTimeIst('2026-12-26T15:00:00+05:30')}</p></section>
      {sent ? <Card className="flex flex-col gap-2"><p className="font-semibold">{t('ratings.yourRating')}</p><p aria-label={t('ratings.starCount', { count: 5 })} className="flex gap-1 text-accent">{[1, 2, 3, 4, 5].map((n) => <Star key={n} size={26} />)}</p><p className="text-sm text-muted">{tagText('CLEAN')}</p><Banner tone="good">{t('ratings.thanks')}</Banner><Button variant="secondary">{t('ratings.changeRating')}</Button><p className="text-xs text-muted">{t('ratings.changeUntil', { when: dateTimeIst('2027-01-09T15:50:00+05:30') })}</p></Card> : (
        <Card className="flex flex-col gap-4">
          <div><p className="font-semibold">{t('ratings.howWasVisit')}</p><p className="text-sm text-muted">{t('ratings.helpsOthers', { salon: 'Sree Style Salon' })}</p></div>
          <div className="flex flex-col gap-1"><div role="radiogroup" aria-label={t('ratings.stars')} className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={t('ratings.starCount', { count: n })} tabIndex={stars === n || (!stars && n === 1) ? 0 : -1} onClick={() => setStars(n)} className={`min-h-12 min-w-0 flex-1 flex items-center justify-center ${n <= stars ? 'text-accent' : 'text-edge'}`}><Star size={42} /></button>)}</div><p role="status" className={`text-center ${stars ? 'text-lg font-semibold' : 'text-sm text-muted'}`}>{stars ? t(words[stars]) : w('ratings.tapStar')}</p></div>
          {stars > 0 && <><div role="group" aria-label={t('ratings.whatWentWell')} className="flex flex-wrap gap-2">{TAGS.map((x) => <Chip key={x.tag} selected={tags.includes(x.tag)} onClick={() => setTags(tags.includes(x.tag) ? tags.filter((y) => y !== x.tag) : [...tags, x.tag])}>{tagText(x.tag)}</Chip>)}</div>
          {!from && <fieldset className="flex flex-col gap-3 rounded-xl border border-line bg-bg p-3.5"><legend className="sr-only">{w('ratings.paidMore', { price: rupees(25000) })}</legend><p aria-hidden className="leading-snug font-semibold">{w('ratings.paidMore', { price: rupees(25000) })}</p><div className="grid grid-cols-[1fr_1fr_2.1fr] gap-2">{['paidNo', 'paidYes', 'paidAdded'].map((k) => <Chip compact key={k} selected={paid === k} onClick={() => setPaid(paid === k ? null : k)}>{w(`ratings.${k}`)}</Chip>)}</div><p className="text-sm text-muted">{w('ratings.paidWho')}</p>{paid === 'paidYes' && <p role="status" className="flex flex-wrap items-center gap-x-1.5 border-t border-line pt-1.5 text-sm">{w('ratings.paidTellMore')} <TextButton>{w('page.tellUsChat')}</TextButton></p>}</fieldset>}
          <label className="flex flex-col gap-2 text-sm"><span className="font-medium text-muted">{t('ratings.commentLabel')}</span><textarea rows={3} className="rounded-xl border border-edge bg-surface p-3 text-base text-ink" /><span className="self-end text-xs text-muted">0/300</span></label>
          {failed && <Banner tone="bad">{t('error.NETWORK')}</Banner>}
          <Button>{t('ratings.sendRating')}</Button></>}
        </Card>)}
    </Page>
  )
}

/* ---------- C11. Contact, for people who can't sign in ---------- */
/** The app's own screen as it is, with one thing changed in it. */
function Patched({ children, patch }: { children: ReactNode; patch: (root: HTMLElement) => void }) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { if (box.current && !box.current.dataset.done) { box.current.dataset.done = '1'; patch(box.current) } })
  return <div ref={box} className="flex flex-1 flex-col">{children}</div>
}
const callUs = (root: HTMLElement) => root.querySelector('a[href^="tel:"]')!.parentElement!.parentElement!
function CodeNew() {
  const w = useW()
  return <Patched patch={(r) => { const box = callUs(r); const p = box.previousElementSibling!; p.textContent = w('legal.noSmsContact'); box.innerHTML = `<a href="#c" class="inline-flex min-h-11 items-center self-start font-semibold text-link underline underline-offset-4">${w('legal.contactUs')}</a>` }}><CodeStep /></Patched>
}
const Broken = (): ReactNode => { throw new Error('drawn on purpose') }
function CrashNew() {
  const w = useW()
  return <Patched patch={(r) => { r.querySelector('p')!.insertAdjacentHTML('beforebegin', '<img src="/brand/logo-on-dark.svg" alt="Clozest" width="5566" height="1434" class="mb-4 h-11 w-auto">'); const box = callUs(r); box.className = 'flex w-full flex-col items-center gap-1.5'; box.innerHTML = `<p class="text-xl font-semibold tracking-wide whitespace-nowrap select-all">${BUSINESS.phone}</p><p class="-mt-1 text-sm text-muted">${w('legal.hours')}</p><p class="break-all select-all">${BUSINESS.email}</p>` }}><ErrorBoundary><Broken /></ErrorBoundary></Patched>
}
function ContactNew({ copied, signedIn }: { copied?: boolean; signedIn?: boolean }) {
  const t = useT(), w = useW()
  const row = (label: string, value: string, copy = false, sub?: string) => <div className="flex items-center gap-3 border-b border-line py-2.5 last:border-0"><div className="min-w-0 flex-1"><dt className="text-sm text-muted">{label}</dt><dd className="break-words text-ink select-all [overflow-wrap:anywhere]">{value}</dd>{sub && <dd className="text-sm text-muted">{sub}</dd>}</div>{copy && <button type="button" aria-label={`${w('legal.copy')}: ${label}`} className="inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-link">{copied && label === w('legal.contactCare') ? <><LineIcon name="check" size={20} />{w('legal.copied')}</> : <><CopyIcon />{w('legal.copy')}</>}</button>}</div>
  return (
    <LegalPage path="/contact" title={t('legal.contactTitle')}>
      {signedIn ? <p>{w('legal.contactSignedIn')} <TextButton>{w('page.tellUsChat')}</TextButton></p> : <p>{w('legal.contactNoSignIn')}</p>}
      <dl className="rounded-2xl border border-line bg-surface px-4 py-1">{row(w('legal.contactCare'), BUSINESS.phone, true, w('legal.hours'))}{row(t('legal.contactEmail'), 'support@example.com', true)}</dl>
      <dl className="rounded-2xl border border-line bg-surface px-4 py-1">{row(w('legal.contactCompany'), BUSINESS.operator)}{row(t('legal.contactAddress'), BUSINESS.address, true)}{row(w('legal.contactWebsite'), 'clozest.in')}{row(t('legal.contactCin'), BUSINESS.cin)}{row(t('legal.contactRegisteredOffice'), BUSINESS.registeredOffice)}</dl>
      <Section title={t('legal.contactGrievanceTitle')}><p>{t('legal.contactGrievanceBefore')} <a href="#p" className="text-link underline">{t('legal.contactGrievanceLink')}</a>{t('legal.contactGrievanceMiddle', { officer: BUSINESS.grievanceOfficer })} <span className="text-ink select-all">support@example.com</span> {t('legal.contactGrievanceOr')} <span className="whitespace-nowrap text-ink select-all">{BUSINESS.phone}</span>{t('legal.contactGrievanceAfter')}</p><p>{t('legal.contactGrievanceTimes')}</p></Section>
    </LegalPage>
  )
}

/* ---------- C12. Help, Saved, the place map ---------- */
function HelpNew() {
  const t = useT(), w = useW()
  return (
    <Page title={t('help.needHelpTitle')} back="/">
      <section className="overflow-hidden rounded-3xl border border-brand/45 bg-surface"><div className="flex flex-col gap-4 bg-[radial-gradient(120%_110%_at_100%_0,rgb(61_155_255/0.26),transparent_62%)] p-5"><div className="flex items-center gap-4"><span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand text-brand-ink"><LineIcon name="chat" size={30} /></span><div className="min-w-0"><h2 className="font-display text-xl leading-snug font-semibold">{t('chat.cardTitle')}</h2><p className="mt-1 text-sm text-muted">{t('chat.cardBody')}</p></div></div><p className="-mt-1 text-sm text-muted">{t('chat.person')} · {t('chat.hours')}</p><Button>{t('chat.start')}</Button></div></section>
      <a href="#a" className="flex min-h-16 items-center gap-4 rounded-2xl border border-line bg-surface px-4 py-3"><span className="text-link"><LineIcon name="help" /></span><span className="flex min-w-0 flex-1 flex-col break-words"><span className="font-semibold">{w('help.common')}</span><span className="text-sm text-muted">{t('chat.quickSub')}</span></span><span aria-hidden className="text-xl text-muted">›</span></a>
      <div className="flex justify-center"><TextButton className="text-sm">{w('page.contact')}</TextButton></div>
    </Page>
  )
}
/** Saved salons (saved/SavedSalons.tsx): Home's card, with the heart on the photo. */
function Saved() { const t = useT(); return <Page back="/" title={t('saved.title')}><ul className="flex flex-col gap-3">{[SALONS[0], { ...SALONS[1], open: 'opens' as const, till: '10:00' }, { ...SALONS[4], photo: null }].map((s) => <li key={s.id}><SalonCard s={s} heart /></li>)}</ul><p className="text-sm text-muted">{t('saved.privacyNote')}</p></Page> }
/** Agree (auth/AgreeStep.tsx): the round's one new date; the points are Pooja's, placeholders here. */
function Agree() {
  const t = useT(), w = useW()
  return (
    <Page title={t('auth.agreeChangedTitle')} help={false}>
      <p className="text-muted">{t('auth.agreeChangedIntro', { date: '[NEW DATE]' })}</p>
      <ul className="flex flex-col gap-2 text-sm leading-relaxed [&_li]:ml-5 [&_li]:list-disc">{[1, 2, 3].map((n) => <li key={n}>{w(`auth.point${n}`)}</li>)}</ul>
      <p className="text-sm text-muted">{t('auth.agreeReadBefore')} <a href="#p" className="text-link underline">{t('auth.agreePrivacyLink')}</a> {t('auth.agreeAnd')} <a href="#t" className="text-link underline">{t('auth.agreeTermsLink')}</a>.</p>
      <label className="flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3"><input type="checkbox" className="tick" /><span className="flex-1"><span className="block font-medium">{t('auth.agreeTick')}</span><span className="text-sm text-muted">{t('auth.agreeTickHint')}</span></span></label>
      <Button disabled>{t('auth.agreeButton')}</Button><Button variant="ghost">{t('auth.agreeNotNow')}</Button>
    </Page>
  )
}
/** The address map (components/PinMap.tsx) on Google's map: the same pin, + and −, and a real pin before the hint. */
function AddressMap() {
  const t = useT()
  return (
    <Page back="/" title={t('places.addAddress')} footer={<Button className="w-full">{t('places.saveAddress')}</Button>}>
      <Card className="flex flex-col gap-3">
        <p className="leading-snug">{ADDRESS.replace('Shop 4, ', 'Flat 202, ')}</p>
        <Button variant="secondary">{t('places.findOnMap')}</Button>
        <p className="flex items-start gap-2.5 rounded-xl bg-raised px-3 py-2.5 text-[0.9375rem] leading-snug font-semibold"><span className="text-link"><PinIcon size={22} /></span>{t('places.dragPinExact')}</p>
        <div className="relative h-56 overflow-hidden rounded-xl border border-edge bg-[#152a50]">
          <svg viewBox="0 0 300 224" preserveAspectRatio="xMidYMid slice" aria-hidden className="absolute inset-0 h-full w-full"><g fill="#1b3560"><path d="M20 20h70v50H20zM110 20h60v50h-60zM190 20h90v50h-90zM20 96h70v44H20zM190 96h90v44h-90zM20 166h70v40H20zM110 166h60v40h-60zM190 166h90v40h-90z" /></g><path d="M110 96h60v44h-60z" fill="#24467e" /><path d="M-10 83H310M-10 153H310M100-10V240M180-10V240" stroke="#2c4a7d" strokeWidth="9" /><g transform="translate(140 122)"><path d="M0 2C-10-13-22-22-22-37a22 22 0 1 1 44 0C22-22 10-13 0 2z" fill="#3d9bff" stroke="#fff" strokeWidth="2.500" /><circle cy="-37" r="7.500" fill="#fff" /></g></svg>
          <span className="absolute top-2 left-2 rounded bg-bg/80 px-1.5 text-[11px] leading-5 text-muted">Stand-in for Google's map (dark style)</span>
          <span className="absolute top-9 right-2 flex flex-col overflow-hidden rounded-xl border border-edge bg-surface"><button type="button" aria-label="Zoom in" className="flex h-11 w-11 items-center justify-center border-b border-edge"><LineIcon name="plus" /></button><button type="button" aria-label="Zoom out" className="flex h-11 w-11 items-center justify-center"><svg aria-hidden viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round"><path d="M5 12h14" /></svg></button></span>
          <span className="absolute bottom-1.5 left-2 rounded bg-bg/70 px-1.5 text-[10px] leading-4 text-muted">Google's logo</span>
        </div>
      </Card>
    </Page>
  )
}
const pick = '/salons/a/book', L = ['te', 'hi']
export const restScenes: Scene[] = [
  { id: 'c5-01-anyone', at: pick, el: <PickTime />, langs: L },
  { id: 'c5-02-came-with-women-staff-on', at: pick, el: <PickTime filter chosen="lakshmi" />, langs: L },
  { id: 'c5-03-no-time-that-day', at: pick, el: <PickTime filter chosen="lakshmi" none />, langs: L },
  { id: 'c5-04-only-one-who-does-it', at: pick, el: <PickTime service={3} people={[PEOPLE[0]]} />, langs: L },
  { id: 'c5-05-no-woman-does-it', at: pick, el: <PickTime service={1} people={[PEOPLE[1], PEOPLE[4]]} noWoman />, langs: L },
  { id: 'c5-06-time-chosen', at: pick, el: <PickTime filter chosen="lakshmi" time="18:00" />, langs: L },
  { id: 'c5-07-loading', at: pick, el: <PickTime loading /> },
  { id: 'c6-01-confirm', at: '/salons/a/confirm', el: <Confirm />, langs: ['te'], tall: true },
  { id: 'c6-02-fifteen-km', at: '/salons/a/confirm', el: <Confirm km={15.3} />, langs: ['te'] },
  { id: 'c6-03-not-booked', at: '/salons/a/confirm', el: <Confirm error /> },
  { id: 'c6-04-long-name', at: '/salons/a/confirm', el: <Confirm long km={15.3} /> },
  { id: 'c10-01-nothing-chosen', at: '/bookings/b1', el: <Rate />, tall: true },
  { id: 'c10-02-no', at: '/bookings/b1', el: <Rate stars={5} paid="paidNo" />, tall: true },
  { id: 'c10-03-yes', at: '/bookings/b1', el: <Rate stars={2} paid="paidYes" />, tall: true },
  { id: 'c10-04-no-fixed-price', at: '/bookings/b1', el: <Rate stars={5} from />, tall: true },
  { id: 'c10-05-sent', at: '/bookings/b1', el: <Rate sent /> },
  { id: 'c10-06-not-sent', at: '/bookings/b1', el: <Rate stars={4} paid="paidAdded" failed />, tall: true },
  { id: 'c11-01-sign-in-as-today', at: '/signin', out: true, el: <PhoneStep /> },
  { id: 'c11-02-code', at: { pathname: '/signin/code', state: { phone: '9848012345' } }, out: true, el: <CodeNew /> },
  { id: 'c11-03-contact', at: '/contact', out: true, el: <ContactNew />, tall: true },
  { id: 'c11-04-contact-copied', at: '/contact', out: true, el: <ContactNew copied /> },
  { id: 'c11-06-contact-signed-in', at: '/contact', el: <ContactNew signedIn /> },
  { id: 'c11-05-something-broke', at: '/x', out: true, el: <CrashNew /> },
  { id: 'c12-02-saved-salons', at: '/saved', el: <Saved />, tall: true },
  { id: 'c12-06-before-you-start', at: '/agree', el: <Agree /> },
  { id: 'c12-07-place-map', at: '/places/new', el: <AddressMap /> },
  { id: 'c12-01-help', at: '/help', el: <HelpNew /> },
]
