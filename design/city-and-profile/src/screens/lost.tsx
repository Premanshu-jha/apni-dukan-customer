import type { ReactNode } from 'react'
import { LineIcon, type LineIconName } from '../../../../src/components/LineIcon'
import { ServiceCircle, ServicePrice, ServiceText } from '../../../../src/components/ServiceRow'
import { Banner, Button, Card, Page, Switch } from '../../../../src/components/ui'
import { BarberPhoto } from '../../../../src/features/salon/BarberPicker'
import { useT } from '../../../../src/i18n'
import { clock12, dateTimeIst, dayLabel } from '../../../../src/lib/ist'
import { statusKey } from '../../../../src/features/bookings/status'
import { StatusPill } from '../../../../src/features/bookings/StatusPill'
import { duration, rupees } from '../../../../src/lib/money'
import { serviceName } from '../../../../src/lib/serviceName'
import { ADDRESS, PEOPLE, SERVICES } from '../data'
import { CopyBoth, Note, Phone, PinIcon, Quiet, Sheet, TextButton } from '../parts'
import { useW } from '../words'
import type { Scene } from '../main'
import { Place, SearchTop } from './list'

export const LANDMARK = 'Opposite the water tank, above the medical shop'
export type Lost = 'ready' | 'sending' | 'sent' | 'seen' | 'coming' | 'comingLong' | 'willCall' | 'willCallLong' | 'noAnswer' | 'noAnswerCounts' | 'offline' | 'overProtected' | 'overCounts'
const LOOK: Partial<Record<Lost, { icon: LineIconName; tone: string; step: number; title: string }>> = {
  sent: { icon: 'send', tone: 'bg-raised text-link', step: 1, title: 'lost.sent' }, seen: { icon: 'checks', tone: 'bg-raised text-link', step: 2, title: 'lost.seen' },
  coming: { icon: 'you', tone: 'bg-good text-brand-ink', step: 3, title: 'lost.comingOut' }, comingLong: { icon: 'you', tone: 'bg-good text-brand-ink', step: 3, title: 'lost.comingOut' },
  willCall: { icon: 'phone', tone: 'bg-good text-brand-ink', step: 3, title: 'lost.willCall' }, willCallLong: { icon: 'phone', tone: 'bg-good text-brand-ink', step: 3, title: 'lost.willCall' },
  noAnswer: { icon: 'clock', tone: 'bg-warn text-brand-ink', step: 1, title: 'lost.noAnswer' }, noAnswerCounts: { icon: 'clock', tone: 'bg-warn text-brand-ink', step: 1, title: 'lost.noAnswer' },
}
export const PhoneLine = ({ big = false }: { big?: boolean }) => { const w = useW(); return <div><p className="text-sm text-muted">{w('page.phone')}</p><Phone className={big ? 'text-2xl' : 'text-lg'} /></div> }
export const Landmark = () => <p className="flex items-start gap-2 text-[0.9375rem] leading-snug"><span className="text-link"><PinIcon /></span><span className="min-w-0 text-balance break-words">{LANDMARK}</span></p>

/** A time never breaks after its number. */
const nb = (x: string) => x.replaceAll(' ', '\u00a0')
/** Every state is one box of the same least height, in the same place, so an answer never moves what stands under it. */
const BOX = 'flex min-h-[8.875rem] flex-col justify-center gap-2.5 rounded-2xl border p-3.5'
/** C9. "I can't find the salon": the button, then its answers, in the one box (its words are read out). */
export function LostCard({ state }: { state: Lost }) {
  const w = useW()
  const until = nb(clock12('17:10'))
  const kept = <p className="text-sm leading-snug text-muted">{w('lost.keptUntil', { time: until })}</p>
  if (state === 'ready' || state === 'sending') return <section className={`${BOX} border-transparent px-0!`}><button type="button" className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-brand bg-raised px-3 py-1.5 text-left active:bg-line"><span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand text-brand-ink"><LineIcon name="help" size={24} /></span><span className="min-w-0 flex-1 text-[1.0625rem] leading-snug font-semibold break-words">{w('lost.button')}</span><span aria-hidden className="text-xl text-link">›</span></button><p className="text-sm leading-snug text-pretty text-muted">{w('lost.under', { time: until })}</p></section>
  if (state === 'offline') return <section className={`${BOX} border-bad/45 bg-surface`}><div role="alert" className="flex items-center gap-2.5 font-semibold text-bad"><LineIcon name="wifi" />{w('lost.notSent')}</div><Button className="w-full">{w('lost.sendAgain')}</Button><p className="flex flex-wrap items-baseline gap-x-2 text-sm text-muted">{w('page.phone')} <Phone className="text-lg text-ink" /></p></section>
  if (state === 'overProtected' || state === 'overCounts') return <section className={`${BOX} border-line bg-surface`}><p role="status" className="leading-snug font-semibold">{w(`lost.${state}`)}</p>{state === 'overCounts' && <p className="-my-2 text-sm text-muted">{w('lost.somethingWrong')} <TextButton>{w('lost.tellUsChat')}</TextButton></p>}<Button>{w('lost.bookAnother')}</Button></section>
  const look = LOOK[state]!
  const no = state === 'noAnswer' || state === 'noAnswerCounts', big = look.step === 3, long = state.endsWith('Long')
  return (
    <section className={`${BOX} ${big ? 'border-good/50 bg-good/10' : no ? 'border-warn/45 bg-surface' : 'border-edge/60 bg-surface'}`}>
      <div role="status" className="flex items-center gap-3">
        <span aria-hidden className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${look.tone}`}><LineIcon name={look.icon} size={26} /></span>
        <div className="flex min-w-0 flex-col gap-0.5"><p className={`leading-snug font-semibold ${big ? 'font-display text-lg' : ''}`}>{w(look.title)}</p>{big && <p className="leading-snug font-medium">{w(look.title === 'lost.comingOut' ? 'lost.comingOutDo' : 'lost.willCallDo')}</p>}{kept}</div>
      </div>
      {!no && !big && <><span aria-hidden className="grid grid-cols-3 gap-1.5">{[1, 2, 3].map((i) => <span key={i} className={`h-1.5 rounded-full ${i <= look.step ? 'bg-brand' : 'bg-raised'} ${i === look.step + 1 ? 'animate-pulse bg-line! motion-reduce:animate-none' : ''}`} />)}</span><p className="text-sm leading-snug text-balance">{w('lost.noAnswerBy', { time: nb(clock12('16:52')) })}</p></>}
      {long && <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-good/35 pt-2.5"><p className="min-w-0 flex-1 basis-40 text-sm leading-snug">{w(look.title === 'lost.willCall' ? 'lost.noCallYet' : 'lost.nobodyYet')} <Phone className="block text-lg" /></p><Button variant="secondary" className="px-3.5! text-sm! font-semibold">{w('page.copyNumber')}</Button></div>}
      {no && <>
        <Landmark />
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-muted">{w('page.phone')} <Phone className="text-lg text-ink" /></p>
        <CopyBoth />
        <Button>{w('lost.moveLater')}</Button>
        <p className="-mt-1 text-center text-sm leading-snug text-muted">{w(state === 'noAnswer' ? 'lost.wontCount' : 'lost.willCount')}</p>
        <TextButton className="-my-1.5 self-center">{w('lost.sendAgain')}</TextButton>
      </>}
    </section>
  )
}

/** The edge of the ticket is cut where it folds: two half circles in the page's own colour. */
const Notch = ({ at }: { at: string }) => <span aria-hidden className={`absolute h-[18px] w-[18px] rounded-full border border-link/45 bg-bg ${at}`} />
export const PAPER = 'relative overflow-hidden rounded-[1.25rem] border border-link/45 bg-[linear-gradient(165deg,var(--color-brand-deep),var(--color-raised)_62%,var(--color-surface))] text-ink'
/** "Missed" and "Done" on the ticket's blue: one shape, the app's own words. */
export function OverPill({ status }: { status: 'NO_SHOW' | 'COMPLETED' }) {
  const t = useT()
  return <span className={`inline-flex shrink-0 rounded-full bg-scrim/85 px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${status === 'NO_SHOW' ? 'text-bad' : 'text-ink'}`}>{t(statusKey[status])}</span>
}
/** The booking as a ticket: the time, the salon, who, and under the fold the code. */
export function Ticket({ when, foot, over, status }: { when: string; foot?: string; over?: boolean; /** Only a booking that is over says what it is; then there is no code */ status?: 'CANCELLED_BY_CUSTOMER' | 'NO_SHOW' }) {
  const t = useT()
  const [day, time] = dateTimeIst(when).split(/, (?=[^,]*$)/)
  return (
    <section className={PAPER}>
      <div className="flex items-center gap-3 px-4 pt-3.5 pb-4">
        <div className="min-w-0 flex-1"><p className="font-display text-[1.75rem] leading-tight font-bold text-white">{time}</p><p className="font-semibold text-white">{day}</p><p className="mt-2 text-lg leading-snug font-semibold break-words text-white">Sree Style Salon</p><p>{t('barber.with', { name: 'Ravi' })}</p>{status === 'NO_SHOW' ? <span className="mt-2.5 flex"><OverPill status={status} /></span> : status && <span className="mt-2.5 inline-flex rounded-full bg-bg/85 px-1 py-0.5"><StatusPill booking={{ status, cancelReasonCode: null } as never} /></span>}</div>
        <BarberPhoto name="Ravi" url={PEOPLE[1].photo} className="h-20 w-20 shrink-0 self-center rounded-2xl" />
      </div>
      {over ? <p className="px-4 pb-3.5 text-sm leading-snug">{foot}</p> : !status && <><div className="relative"><span aria-hidden className="mx-4 block border-t-2 border-dashed border-ink/45" /><Notch at="-top-2 -left-[10px]" /><Notch at="-top-2 -right-[10px]" /></div>
      <div className="flex flex-col items-center gap-0.5 px-4 pt-3 pb-3.5 text-center">
        <p className="text-sm">{t('bookings.showCode')}</p>
        <p className={`pl-[0.22em] font-display text-[3.25rem] leading-[1.15] font-bold tracking-[0.22em] text-white`}>4821</p>
        <p className="text-sm leading-snug text-balance">{foot}</p>
      </div></>}
    </section>
  )
}
/** The same ticket, one row high: at the door only the time and the code matter. `day`: on Home. */
export function SmallTicket({ day, name = 'Sree Style Salon', time = '17:00', href }: { day?: string; name?: string; time?: string; href?: string }) {
  const t = useT(), w = useW()
  const inside = <>
    <span className="flex min-w-0 flex-1 flex-col justify-center py-2.5 pr-3 pl-4"><span className="flex flex-wrap items-baseline gap-x-2"><span className="font-display text-2xl leading-tight font-bold whitespace-nowrap text-white">{clock12(time)}</span>{day && <span className="text-sm font-semibold text-white">{day}</span>}</span><span className="line-clamp-2 leading-snug font-semibold break-words text-white">{name}</span><span className="text-sm leading-snug">{t('barber.with', { name: 'Ravi' })}</span></span>
    <span aria-hidden className="relative my-3.5 border-l-2 border-dashed border-ink/45"><Notch at="-top-[24px] -left-[10px]" /><Notch at="-bottom-[24px] -left-[10px]" /></span>
    <span className="flex shrink-0 flex-col items-center justify-center px-3.5 text-center"><span className="text-sm leading-snug">{w('booking.code')}</span><span className="pl-[0.12em] font-display text-[2.125rem] leading-tight font-bold tracking-[0.12em] text-white">4821</span></span>
  </>
  return href ? <a href={href} className={`${PAPER} flex`}>{inside}</a> : <section aria-label={t('bookings.showCode')} className={`${PAPER} flex`}>{inside}</section>
}

type Stage = 'otherDay' | 'day' | 'last30'
/** C7. Your booking (bookings/BookingDetail.tsx): the ticket, then help at the door, then the way. */
export function Booking({ stage = 'last30', lost, just, over, sheet, offline }: { stage?: Stage; lost?: Lost; just?: boolean; over?: boolean; sheet?: ReactNode; offline?: boolean }) {
  const t = useT(), w = useW()
  const when = stage === 'otherDay' ? '2026-12-28T17:00:00+05:30' : '2026-12-26T17:00:00+05:30'
  // Nothing says "go" while the salon says "stay", or when another step is next
  const quiet = over || !['ready', 'sending', 'sent', 'seen', undefined].includes(lost)
  return (
    <Page back="/bookings" title={t('bookings.bookingNo', { no: 'K7M2QX' })} tight>
      {offline && <Note icon="wifi" tone="warn">{w('list.offline', { time: clock12('16:41') })}</Note>}
      {just && <div role="status" className="flex flex-col items-center gap-1 pt-2 pb-1 text-center"><span aria-hidden className="mb-1 flex h-12 w-12 items-center justify-center rounded-full bg-good text-brand-ink"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.500 4.500 4.500L19 7.500" /></svg></span><p className="font-display text-[1.375rem] leading-snug font-bold">{w('booking.bookedTitle')}</p><p className="text-muted">{w('booking.seeYou', { when: dateTimeIst(when) })}</p></div>}
      {stage === 'last30' && !over ? <SmallTicket /> : <Ticket when={when} over={over} status={lost === 'overCounts' ? 'NO_SHOW' : undefined} foot={over ? t('bookings.heldOver', { time: clock12('17:10') }) : t('bookings.arriveBy', { time: nb(clock12('17:10')) })} />}
      {lost && <LostCard state={lost} />}
      {stage === 'day' && <TextButton className="-my-1.5 self-center text-center text-sm">{t('bookings.runningLate')}</TextButton>}
      <Card className="flex flex-col gap-3">
        <button type="button" aria-label={`${ADDRESS}. ${w('way.showLarge')}`} className="-m-1 flex min-h-12 items-center gap-3 rounded-xl p-1 text-left active:bg-raised"><span className="min-w-0 flex-1 break-words">{ADDRESS}</span><span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-edge bg-raised font-display text-link"><span className="text-[0.75rem]!">A</span><span className="text-lg leading-none">A</span></span></button>
        <Landmark />
        {quiet ? <Quiet icon="pin">{t('bookings.getDirections')}</Quiet> : <Button><PinIcon />{t('bookings.getDirections')}</Button>}
        <div className="border-t border-line pt-3"><PhoneLine /></div>
        <CopyBoth />
      </Card>
      <Card className="flex flex-col gap-2">
        <ul className="flex flex-col gap-2">{[SERVICES[0], SERVICES[1]].map((s) => <li key={s.name} className="flex items-center gap-3"><ServiceCircle service={s} /><ServiceText name={serviceName(s.name)}>{duration(s.min)}</ServiceText><ServicePrice>{rupees(s.paise)}</ServicePrice></li>)}</ul>
        <div className="flex justify-between gap-3 border-t border-line pt-2 font-bold"><span>{t('bookings.totalAbout', { duration: duration(50) })}</span><span>{rupees(40000)}</span></div>
        <p className="text-sm text-muted">{t('bookings.payAtSalon')}</p>
      </Card>
      {stage === 'otherDay' && <Card><Switch label={t('bookings.earlierAlert')} hint={t('bookings.earlierAlertHint')} on={false} onChange={() => {}} /></Card>}
      {!over && <div className="flex flex-col gap-2">{stage !== 'last30' ? <><Button variant="secondary">{t('bookings.moveToAnother')}</Button><p className="text-center text-sm text-muted">{t('bookings.freeToCancel', { when: dateTimeIst(when.replace('17:00', '16:00')) })}</p></> : !['noAnswer', 'noAnswerCounts'].includes(lost ?? '') && <p className="text-center text-sm text-muted">{t('bookings.noMoveWithinHour')}</p>}<Button variant="danger">{t('bookings.cancelBooking')}</Button></div>}
      <p className="text-center text-sm text-muted"><a href="#again" className="inline-flex min-h-11 items-center underline">{t('bookings.bookAgain', { salon: 'Sree Style Salon' })}</a></p>
      <div className="-mt-3 flex justify-center"><TextButton className="gap-2"><LineIcon name="chat" size={20} />{w('page.tellUsChat')}</TextButton></div>
      {sheet}
    </Page>
  )
}
/** A booking that is over: the ticket without its code, what happened, and the one next step. */
function Past({ status }: { status: 'CANCELLED_BY_CUSTOMER' | 'NO_SHOW' }) {
  const t = useT(), w = useW()
  return (
    <Page back="/bookings" title={t('bookings.bookingNo', { no: 'K7M2QX' })} tight>
      <Ticket when="2026-12-24T17:00:00+05:30" status={status} />
      <Card className="flex flex-col gap-2"><ul className="flex flex-col gap-2">{[SERVICES[0], SERVICES[1]].map((s) => <li key={s.name} className="flex items-center gap-3"><ServiceCircle service={s} /><ServiceText name={serviceName(s.name)}>{duration(s.min)}</ServiceText><ServicePrice>{rupees(s.paise)}</ServicePrice></li>)}</ul></Card>
      <Button>{t('bookings.bookAnotherTime')}</Button>
      {status === 'NO_SHOW' && <p className="text-center text-sm text-muted">{t('bookings.missedByMistake')} <TextButton>{w('page.tellUsChat')}</TextButton></p>}
    </Page>
  )
}
/** The address for an auto driver: large, and nothing else. */
const Large = () => { const t = useT(); return <Sheet title="Sree Style Salon"><div className="flex flex-col gap-5"><p className="font-display text-[1.75rem] leading-snug font-semibold break-words">{ADDRESS}</p><p className="text-xl leading-snug">{LANDMARK}</p><PhoneLine big /><div className="flex flex-col gap-2"><CopyBoth /><Button variant="secondary">{t('common.close')}</Button></div></div></Sheet> }
const CancelSheet = ({ counts }: { counts: boolean }) => { const t = useT(), w = useW(); return <Sheet title={t('bookings.cancelTitle')}><div className="flex flex-col gap-4">{counts ? <Banner tone="warn">{w('lost.cancelCounts')}</Banner> : <Banner tone="good">{w('lost.cancelFree')}</Banner>}<Button variant="danger">{t('bookings.yesCancel')}</Button><Button variant="secondary">{t('bookings.keepIt')}</Button></div></Sheet> }

/** Home's "Your booking" (home/YourBooking.tsx): the small ticket, then the same block in the same place. */
function HomeBooking({ lost, later }: { lost?: Lost; later?: boolean }) {
  const t = useT()
  const quiet = lost !== undefined && !['ready', 'sent', 'seen'].includes(lost)
  return (
    <Page>
      <h1 className="font-display text-xl leading-snug font-bold">{t('home.greetingWithName', { greeting: t('misc.greetingAfternoon'), name: 'Kiran' })}</h1>
      <section aria-labelledby="your-booking" className="flex flex-col gap-2.5">
        <h2 id="your-booking" className="font-display text-lg leading-snug font-semibold">{t('home.yourBooking')}</h2>
        <SmallTicket href="#b" day={later ? dayLabel('2026-12-28') : t('misc.dayToday')} />
        {lost && <LostCard state={lost} />}
        {quiet ? <Quiet icon="pin">{t('bookings.getDirections')}</Quiet> : later ? <Quiet icon="pin">{t('bookings.getDirections')}</Quiet> : <Button><PinIcon />{t('bookings.getDirections')}</Button>}
        {!later && lost !== 'noAnswer' && <CopyBoth />}
      </section>
      <div className="mt-1 flex flex-col gap-1 border-t border-line pt-3"><Place /><SearchTop /></div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4"><div className="min-w-0 flex-1 basis-40"><p className="font-semibold">{t('home.bookAgainTitle')}</p><p className="text-sm text-muted">Sree Style Salon · {serviceName('Haircut')}, {serviceName('Beard trim')}</p></div><Quiet className="ml-auto whitespace-nowrap">{t('home.bookNow')}</Quiet></div>
    </Page>
  )
}
const at = '/bookings/b1', L = ['te', 'hi']
export const lostScenes: Scene[] = [
  { id: 'c7-01-another-day', at, el: <Booking stage="otherDay" just />, tall: true, langs: L },
  { id: 'c7-02-on-the-day', at, el: <Booking stage="day" />, tall: true, langs: L },
  { id: 'c7-03-last-30-minutes', at, el: <Booking lost="ready" />, tall: true, langs: L },
  { id: 'c7-04-address-in-large-letters', at, el: <Booking stage="day" sheet={<Large />} /> },
  { id: 'c7-05-offline', at, el: <Booking offline lost="ready" />, tall: true },
  { id: 'c7-06-home-on-the-day', at: '/', tab: true, el: <HomeBooking lost="ready" />, langs: L },
  { id: 'c7-07-home-another-day', at: '/', tab: true, el: <HomeBooking later /> },
  { id: 'c7-08-cancelled', at, el: <Past status="CANCELLED_BY_CUSTOMER" /> },
  { id: 'c7-09-missed', at, el: <Past status="NO_SHOW" /> },
  { id: 'c9-01-ready', at, el: <Booking lost="ready" />, tall: true, langs: L },
  { id: 'c9-02-sent', at, el: <Booking lost="sent" />, tall: true, langs: L },
  { id: 'c9-03-seen', at, el: <Booking lost="seen" />, tall: true, langs: L },
  { id: 'c9-04-coming-out', at, el: <Booking lost="coming" />, tall: true, langs: L },
  { id: 'c9-05-will-call', at, el: <Booking lost="willCall" />, tall: true, langs: L },
  { id: 'c9-06-no-answer', at, el: <Booking lost="noAnswer" />, tall: true, langs: L },
  { id: 'c9-07-no-answer-counts', at, el: <Booking lost="noAnswerCounts" />, tall: true },
  { id: 'c9-08-not-sent', at, el: <Booking lost="offline" />, tall: true, langs: L },
  { id: 'c9-09-over-does-not-count', at, el: <Booking lost="overProtected" over />, tall: true, langs: L },
  { id: 'c9-10-over-counts', at, el: <Booking lost="overCounts" over />, tall: true },
  { id: 'c9-15-nobody-came-yet', at, el: <Booking lost="comingLong" />, tall: true, langs: L },
  { id: 'c9-16-nobody-called-yet', at, el: <Booking lost="willCallLong" />, tall: true, langs: L },
  { id: 'c9-11-home-no-answer', at: '/', tab: true, el: <HomeBooking lost="noAnswer" /> },
  { id: 'c9-14-home-coming-out', at: '/', tab: true, el: <HomeBooking lost="coming" /> },
  { id: 'c9-12-cancel-does-not-count', at, el: <Booking lost="noAnswer" sheet={<CancelSheet counts={false} />} /> },
  { id: 'c9-13-cancel-counts', at, el: <Booking lost="noAnswerCounts" sheet={<CancelSheet counts />} /> },
]
