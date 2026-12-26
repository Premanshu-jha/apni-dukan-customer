import type { ReactNode } from 'react'
import { LineIcon, type LineIconName } from '../../../../src/components/LineIcon'
import { ServiceCircle, ServicePrice, ServiceText } from '../../../../src/components/ServiceRow'
import { Banner, Button, Card, Page, Sheet, Switch } from '../../../../src/components/ui'
import { BarberPhoto } from '../../../../src/features/salon/BarberPicker'
import { StatusPill } from '../../../../src/features/bookings/StatusPill'
import { BookingServiceIcons } from '../../../../src/features/bookings/BookingServiceIcons'
import { useT } from '../../../../src/i18n'
import { clock12, dateTimeIst } from '../../../../src/lib/ist'
import { duration, rupees } from '../../../../src/lib/money'
import { serviceName } from '../../../../src/lib/serviceName'
import { ADDRESS, PEOPLE, PHONE, SERVICES } from '../data'
import { CopyButton, Note, PinIcon, Quiet, TextButton } from '../parts'
import { useW } from '../words'
import type { Scene } from '../main'

export const LANDMARK = 'Opposite the water tank, above the medical shop'
export type Lost = 'ready' | 'sending' | 'sent' | 'seen' | 'coming' | 'willCall' | 'noAnswer' | 'noAnswerCounts' | 'offline' | 'overProtected' | 'overCounts'
const LOOK: Partial<Record<Lost, { icon: LineIconName; tone: string; step: number }>> = {
  sent: { icon: 'send', tone: 'bg-raised text-link', step: 1 }, seen: { icon: 'checks', tone: 'bg-raised text-link', step: 2 },
  coming: { icon: 'you', tone: 'bg-good text-brand-ink', step: 3 }, willCall: { icon: 'phone', tone: 'bg-good text-brand-ink', step: 3 },
  noAnswer: { icon: 'clock', tone: 'bg-warn text-brand-ink', step: 1 }, noAnswerCounts: { icon: 'clock', tone: 'bg-warn text-brand-ink', step: 1 },
}
export const PhoneLine = ({ big = false }: { big?: boolean }) => { const w = useW(); return <div><p className="text-sm text-muted">{w('page.phone')}</p><p className={`font-semibold tracking-wide whitespace-nowrap select-all ${big ? 'text-2xl' : 'text-lg'}`}>{PHONE}</p></div> }
export const Landmark = () => <p className="flex items-start gap-2 text-[0.9375rem]"><span className="text-link"><PinIcon /></span><span className="min-w-0 break-words">{LANDMARK}</span></p>

/** C9. "I can't find the salon": the button, then one card that changes in place (its words are read out). */
export function LostCard({ state, quiet = false }: { state: Lost; /** Where the address, number and copy button already stand just above */ quiet?: boolean }) {
  const t = useT(), w = useW()
  const until = clock12('17:10')
  if (state === 'ready' || state === 'sending') return <div className="flex flex-col gap-1.5"><Quiet icon="help" className="w-full">{w('lost.button')}</Quiet><p className="text-center text-sm text-muted">{w('lost.under', { time: until })}</p></div>
  if (state === 'offline') return <Card className="flex flex-col gap-3 border-bad/40!"><div role="alert" className="flex items-center gap-3 font-semibold text-bad"><LineIcon name="wifi" />{w('lost.notSent')}</div>{!quiet && <><Landmark /><PhoneLine big /><CopyButton big>{t('bookings.copyAddress')}</CopyButton></>}<Button>{w('lost.sendAgain')}</Button></Card>
  if (state === 'overProtected') return <Card className="flex flex-col gap-3"><p role="status" className="leading-snug font-semibold">{w('lost.overProtected')}</p><Button>{w('lost.bookAnother')}</Button></Card>
  if (state === 'overCounts') return <Card className="flex flex-col gap-1"><p role="status" className="leading-snug font-semibold">{w('lost.overCounts')}</p><p className="text-sm text-muted">{w('lost.somethingWrong')} <TextButton>{w('lost.tellUsChat')}</TextButton></p><Button className="mt-2">{w('lost.bookAnother')}</Button></Card>
  const look = LOOK[state]!
  const no = state === 'noAnswer' || state === 'noAnswerCounts'
  const big = state === 'coming' || state === 'willCall'
  const title = w({ sent: 'lost.sent', seen: 'lost.seen', coming: 'lost.comingOut', willCall: 'lost.willCall', noAnswer: 'lost.noAnswer', noAnswerCounts: 'lost.noAnswer' }[state as 'sent'])
  return (
    <section className={`flex flex-col gap-3 rounded-2xl border p-4 ${big ? 'border-good/50 bg-good/10' : no ? 'border-warn/45 bg-surface' : 'border-brand/40 bg-surface'}`}>
      <div role="status" className="flex items-center gap-3">
        <span aria-hidden className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${look.tone}`}><LineIcon name={look.icon} size={26} /></span>
        <div className="min-w-0"><p className={`leading-snug font-semibold ${big ? 'font-display text-lg' : ''}`}>{title}</p>{big ? <p className="mt-0.5">{w(state === 'coming' ? 'lost.comingOutDo' : 'lost.willCallDo')}</p> : <p className="mt-0.5 text-sm text-muted">{w('lost.keptUntil', { time: until })}</p>}</div>
      </div>
      {!no && !big && <span aria-hidden className="grid grid-cols-3 gap-1.5">{[1, 2, 3].map((i) => <span key={i} className={`h-1.5 rounded-full ${i <= look.step ? 'bg-brand' : 'bg-raised'} ${i === look.step + 1 ? 'animate-pulse bg-line! motion-reduce:animate-none' : ''}`} />)}</span>}
      {no && <>
        {!quiet && <><Landmark /><PhoneLine big /><CopyButton big>{t('bookings.copyAddress')}</CopyButton></>}
        <Button>{w('lost.moveLater')}</Button>
        <Button variant="secondary">{w('lost.sendAgain')}</Button>
        <p className="text-center text-sm text-muted">{w(state === 'noAnswer' ? 'lost.wontCount' : 'lost.willCount')}</p>
      </>}
    </section>
  )
}

const b = { status: 'CONFIRMED', cancelReasonCode: null } as const
/** C7. Your booking (bookings/BookingDetail.tsx): the way and the help at the door right under the code. */
export function Booking({ when = '2026-12-26T17:00:00+05:30', lost, just, over, sheet, offline, gone }: { when?: string; lost?: Lost; just?: boolean; over?: boolean; sheet?: ReactNode; offline?: boolean; gone?: boolean }) {
  const t = useT(), w = useW()
  const lines = [SERVICES[0], SERVICES[1]]
  // Nothing says "go" while the salon says "stay", or when moving is the next step
  const quiet = over || ['noAnswer', 'noAnswerCounts', 'offline', 'coming', 'willCall'].includes(lost ?? '')
  return (
    <Page back="/bookings" title={t('bookings.bookingNo', { no: 'K7M2QX' })}>
      {offline && <Note icon="wifi" tone="warn">{w('list.offline', { time: clock12('16:41') })}</Note>}
      {just && <Banner tone="good">{t('bookings.justBooked', { time: clock12('17:00') })}</Banner>}
      <Card className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3"><p className="min-w-0 text-lg font-semibold break-words">Sree Style Salon</p><StatusPill booking={b as never} /></div>
        <p className="text-xl font-bold text-link">{dateTimeIst(when)}</p>
        <div className="flex items-center gap-4 border-t border-line pt-3"><BarberPhoto name="Ravi" url={PEOPLE[1].photo} className="h-14 w-14 shrink-0 rounded-2xl" /><p className="min-w-0 text-lg leading-snug font-semibold break-words">{t('barber.with', { name: 'Ravi' })}</p></div>
      </Card>
      <Card className="flex flex-col items-center gap-1.5 text-center">
        <p className="text-sm text-muted">{t('bookings.showCode')}</p><p className="font-mono text-5xl font-bold tracking-[0.3em] pl-[0.3em]">4821</p>
        <p className="text-sm text-muted">{over ? t('bookings.heldOver', { time: clock12('17:10') }) : lost === 'noAnswer' ? w('lost.keptUntil', { time: clock12('17:10') }) : t('bookings.arriveBy', { time: clock12('17:10') })}</p>
        {when > '2026-12-27' && <TextButton className="text-sm">{t('bookings.runningLate')}</TextButton>}
      </Card>
      {over && lost && <LostCard state={lost} />}
      <Card className="flex flex-col gap-3">
        <button type="button" aria-label={`${ADDRESS}. ${w('way.showLarge')}`} className="-m-1 flex min-h-12 items-center gap-3 rounded-xl p-1 text-left active:bg-raised"><span className="min-w-0 flex-1 break-words">{ADDRESS}</span><span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-raised font-display text-link"><span className="text-xs">A</span><span className="text-lg leading-none">A</span></span></button>
        <Landmark />
        {quiet ? <Quiet icon="pin">{t('bookings.getDirections')}</Quiet> : <Button><PinIcon />{t('bookings.getDirections')}</Button>}
        <div className="border-t border-line pt-3"><PhoneLine /></div>
        <CopyButton big>{t('bookings.copyAddress')}</CopyButton>
      </Card>
      {!over && lost && <LostCard state={lost} quiet />}
      <Card className="flex flex-col gap-2">
        <ul className="flex flex-col gap-2">{lines.map((s) => <li key={s.name} className="flex items-center gap-3"><ServiceCircle service={s} /><ServiceText name={serviceName(s.name)}>{duration(s.min)}</ServiceText><ServicePrice>{rupees(s.paise)}</ServicePrice></li>)}</ul>
        <div className="flex justify-between gap-3 border-t border-line pt-2 font-bold"><span>{t('bookings.totalAbout', { duration: duration(50) })}</span><span>{rupees(40000)}</span></div>
        <p className="text-sm text-muted">{t('bookings.payAtSalon')}</p>
      </Card>
      {when > '2026-12-27' && <Card><Switch label={t('bookings.earlierAlert')} hint={t('bookings.earlierAlertHint')} on={false} onChange={() => {}} /></Card>}
      {!over && <div className="flex flex-col gap-2">{when > '2026-12-27' ? <Button variant="secondary">{t('bookings.moveToAnother')}</Button> : !['noAnswer', 'noAnswerCounts'].includes(lost ?? '') && <p className="text-center text-sm text-muted">{t('bookings.noMoveWithinHour')}</p>}{when > '2026-12-27' && <p className="text-center text-sm text-muted">{t('bookings.freeToCancel', { when: dateTimeIst('2026-12-28T16:00:00+05:30') })}</p>}<Button variant="danger">{t('bookings.cancelBooking')}</Button></div>}
      <p className="text-center text-sm text-muted"><a href="#again" className="inline-flex min-h-11 items-center underline">{t('bookings.bookAgain', { salon: 'Sree Style Salon' })}</a></p>
      <div className="-mt-3 flex justify-center"><TextButton className="gap-2"><LineIcon name="chat" size={20} />{w('page.tellUsChat')}</TextButton></div>
      {sheet}{gone}
    </Page>
  )
}
/** The address for an auto driver: large, and nothing else. */
const Large = () => { const t = useT(); return <Sheet open title="Sree Style Salon" onClose={() => {}}><div className="flex flex-col gap-5"><p className="font-display text-[1.75rem] leading-snug font-semibold break-words">{ADDRESS}</p><p className="text-xl leading-snug">{LANDMARK}</p><PhoneLine big /><div className="flex flex-col gap-2"><CopyButton big>{t('bookings.copyAddress')}</CopyButton><Button variant="secondary">{t('common.close')}</Button></div></div></Sheet> }
const CancelSheet = ({ counts }: { counts: boolean }) => { const t = useT(), w = useW(); return <Sheet open title={t('bookings.cancelTitle')} onClose={() => {}}><div className="flex flex-col gap-4">{counts ? <Banner tone="warn">{w('lost.cancelCounts')}</Banner> : <Banner tone="good">{w('lost.cancelFree')}</Banner>}<Button variant="danger">{t('bookings.yesCancel')}</Button><Button variant="secondary">{t('bookings.keepIt')}</Button></div></Sheet> }

/** Home's "Your booking" (home/YourBooking.tsx). */
function HomeBooking({ lost, later }: { lost?: Lost; later?: boolean }) {
  const t = useT()
  const [before, after = ''] = t('home.startCode').split('{code}')
  const no = lost === 'noAnswer' || lost === 'coming'
  return (
    <Page>
      <div className="flex flex-col gap-0.5"><h1 className="font-display text-xl font-bold">{t('home.greetingWithName', { greeting: t('misc.greetingAfternoon'), name: 'Kiran' })}</h1><p className="text-muted">{t('home.subtitle')}</p></div>
      <section aria-labelledby="your-booking" className="flex flex-col gap-3">
        <h2 id="your-booking" className="font-display text-lg font-semibold">{t('home.yourBooking')}</h2>
        <a href="#b" className="flex flex-col gap-1.5 rounded-2xl border border-brand/40 bg-brand/10 p-4"><span className="flex items-start justify-between gap-3"><span className="min-w-0 font-semibold break-words">Sree Style Salon</span><StatusPill booking={b as never} /></span><span className="font-semibold text-link">{t('home.bookingWhen', { day: t(later ? 'misc.dayTomorrow' : 'misc.dayToday'), start: clock12('17:00'), end: clock12('17:50') })}</span><BookingServiceIcons services={[SERVICES[0], SERVICES[1]] as never} /><span className="text-sm text-muted">{serviceName('Haircut')}, {serviceName('Beard trim')} · {rupees(40000)}</span><span className="text-sm">{before}<span className="text-2xl font-bold tracking-widest">4821</span>{after}</span></a>
        {no && <LostCard state={lost} />}
        {!later && !no && <p className="text-sm break-words text-muted">{ADDRESS}</p>}
        {later ? <TextButton className="gap-2 self-start"><PinIcon />{t('bookings.getDirections')}</TextButton> : <div className="flex flex-wrap gap-2">{no ? <Quiet icon="pin" className="flex-1">{t('bookings.getDirections')}</Quiet> : <Button className="flex-1 px-3!"><PinIcon />{t('bookings.getDirections')}</Button>}{!no && <CopyButton>{t('bookings.copyAddress')}</CopyButton>}</div>}
        {lost && !no && <LostCard state={lost} />}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4"><div className="min-w-0 flex-1 basis-40"><p className="font-semibold">{t('home.bookAgainTitle')}</p><p className="text-sm text-muted">Sree Style Salon · {serviceName('Haircut')}, {serviceName('Beard trim')}</p></div><Quiet className="ml-auto whitespace-nowrap">{t('home.bookNow')}</Quiet></div>
      </section>
    </Page>
  )
}
const at = '/bookings/b1', L = ['te', 'hi']
export const lostScenes: Scene[] = [
  { id: 'c7-01-another-day', at, el: <Booking when="2026-12-28T17:00:00+05:30" just />, tall: true, langs: ['te'] },
  { id: 'c7-02-on-the-day', at, el: <Booking />, tall: true },
  { id: 'c7-03-last-30-minutes', at, el: <Booking lost="ready" />, tall: true, langs: L },
  { id: 'c7-04-address-in-large-letters', at, el: <Booking sheet={<Large />} /> },
  { id: 'c7-05-offline', at, el: <Booking offline lost="ready" />, tall: true },
  { id: 'c7-06-home-on-the-day', at: '/', tab: true, el: <HomeBooking lost="ready" />, langs: L },
  { id: 'c7-07-home-another-day', at: '/', tab: true, el: <HomeBooking later /> },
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
  { id: 'c9-11-home-no-answer', at: '/', tab: true, el: <HomeBooking lost="noAnswer" /> },
  { id: 'c9-14-home-coming-out', at: '/', tab: true, el: <HomeBooking lost="coming" /> },
  { id: 'c9-12-cancel-does-not-count', at, el: <Booking lost="noAnswer" sheet={<CancelSheet counts={false} />} /> },
  { id: 'c9-13-cancel-counts', at, el: <Booking lost="noAnswerCounts" sheet={<CancelSheet counts />} /> },
]
