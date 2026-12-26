import { useState } from 'react'
import { LineIcon } from '../../../../src/components/LineIcon'
import { Button, Page, Sheet } from '../../../../src/components/ui'
import { useT } from '../../../../src/i18n'
import { ADDRESS, front } from '../data'
import { CopyButton, Note, PinIcon, Quiet } from '../parts'
import { useW } from '../words'
import { Landmark, LostCard, PhoneLine, type Lost } from './lost'
import type { Scene } from '../main'

/** NOT a map: a marked place for Google's map. What stands on it is ours (the pin, the dot, the line); the dashed boxes are Google's. */
function MapPlace({ me = true, line = true, loading, large, off }: { me?: boolean; line?: boolean; loading?: boolean; large?: boolean; off?: boolean }) {
  const w = useW()
  return (
    <div className={`relative -mx-4 overflow-hidden bg-[#1b3158] ${large ? 'h-[46dvh]' : 'h-[38dvh]'} min-h-[230px] ${loading ? 'animate-pulse motion-reduce:animate-none' : ''}`}>
      {!loading && <>
        <span aria-hidden className="absolute inset-0 bg-[repeating-linear-gradient(135deg,rgb(255_255_255/0.035)_0_14px,transparent_14px_28px)]" />
        <svg viewBox="0 0 360 280" preserveAspectRatio="xMidYMid slice" aria-hidden className="absolute inset-0 h-full w-full"><g transform="translate(0 4)">
          {line && <><path d={off ? 'M96 214C96 180 150 190 150 158S 240 150 240 116V74' : 'M96 214V170Q96 158 108 158H228Q240 158 240 146V74'} fill="none" stroke="#0a1f44" strokeWidth="11" strokeLinecap="round" /><path d={off ? 'M96 214C96 180 150 190 150 158S 240 150 240 116V74' : 'M96 214V170Q96 158 108 158H228Q240 158 240 146V74'} fill="none" stroke="#6fb2ff" strokeWidth="6" strokeLinecap="round" /></>}
          {me && <g transform={off ? 'translate(52 150)' : 'translate(96 214)'}><circle r="24" fill="#3d9bff" opacity=".25" /><circle r="10" fill="#fff" /><circle r="7" fill="#3d9bff" /></g>}
          <g transform="translate(240 74)"><path d="M0 2C-9-12-20-20-20-34a20 20 0 1 1 40 0C20-20 9-12 0 2z" fill="#ffe2c2" stroke="#0a1f44" strokeWidth="2.500" /><g transform="translate(-10.500 -45) scale(.875)" fill="none" stroke="#0a1f44" strokeWidth="2" strokeLinecap="round"><circle cx="6.500" cy="6.500" r="2.750" /><circle cx="6.500" cy="17.500" r="2.750" /><path d="M8.600 8.300 20 19M8.600 15.700 20 5" /></g></g></g>
        </svg>
        <span className="absolute top-2 left-1/2 -translate-x-1/2 rounded-md border border-dashed border-muted/70 bg-bg/80 px-2 py-0.5 text-[11px] whitespace-nowrap text-muted">PLACEHOLDER: Google's map goes here</span>
        <span className="absolute bottom-1.5 left-2 flex h-6 w-[84px] items-center justify-center rounded border border-dashed border-muted/70 bg-bg/80 text-[10px] text-muted">Google's logo</span>
        <span className="absolute right-2 bottom-1.5 flex h-5 w-[126px] items-center justify-center rounded border border-dashed border-muted/70 bg-bg/80 text-[10px] text-muted">Google's map terms</span>
      </>}
      {loading && <span role="status" className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-ink">{w('way.loading')}</span>}
      {!loading && me && <button type="button" aria-label={w('way.centre')} className="absolute right-3 bottom-9 flex h-12 w-12 items-center justify-center rounded-full bg-surface text-link shadow-bar"><svg aria-hidden viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round"><circle cx="12" cy="12" r="6.500" /><circle cx="12" cy="12" r="2" fill="currentColor" /><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3" /></svg></button>}
    </div>
  )
}
type State = 'walk' | 'ride' | 'loading' | 'consent' | 'addressOnly' | 'locationOff' | 'rough' | 'failed' | 'offline' | 'here' | 'noPin' | 'offWay'
const Act = ({ k }: { k: string }) => <button type="button" className="min-h-11 shrink-0 px-1 font-semibold text-link">{useW()(k)}</button>
/** C8. The way there (new screen, /salons/:id/way and /bookings/:id/way). */
function Way({ state, lost, name = 'Sree Style Salon', address = ADDRESS, landmark = true }: { state: State; lost?: Lost; name?: string; address?: string; landmark?: boolean }) {
  const t = useT(), w = useW()
  const [s, setS] = useState(state)
  const far = s === 'ride' || s === 'failed' || s === 'offline' || s === 'rough' || s === 'offWay'
  const distance = far ? w('way.km', { km: '1.2' }) : w('way.metres', { metres: 400 })
  const map = !['consent', 'addressOnly', 'failed', 'offline', 'here', 'noPin'].includes(s)
  const top = s === 'failed' || s === 'offline' ? w('way.direction', { distance, direction: w('way.northEast') }) : s === 'here' ? null : ['walk', 'ride', 'rough', 'offWay'].includes(s) ? w(far ? 'way.byTwoWheeler' : 'way.byWalk', { distance, minutes: far ? 6 : 5 }) : null
  const [first, rest] = top ? [top.split(/ · |, /)[0], top.slice(top.split(/ · |, /)[0].length).replace(/^( · |, )/, '')] : [null, null]
  return (
    <Page back title={name}>
      {top && <p role="status" className="-my-1 flex flex-wrap items-baseline gap-x-2 leading-snug"><span className="font-display text-xl font-bold">{first}</span><span className="text-muted">{rest}</span></p>}
      {(s === 'failed' || s === 'offline') && <div className="flex flex-col gap-3"><Note icon={s === 'offline' ? 'wifi' : 'warn'} tone="warn">{w(s === 'offline' ? 'way.offline' : 'way.failed')}</Note></div>}
      {s === 'here' && <><p role="status" className="-my-1 font-display text-xl leading-snug font-bold">{w('way.here')}</p><img src={front.sree} alt={name} className="-mx-4 h-[38dvh] w-[calc(100%+2rem)] max-w-none object-cover" /></>}
      {s === 'locationOff' ? <Note act={<Act k="way.turnOn" />}>{w('way.locationOff')}</Note> : s === 'rough' ? <Note icon="warn">{w('way.rough')}</Note> : s === 'offWay' ? <Note act={<Act k="way.again" />}>{w('way.leftWay')}</Note> : undefined}
      {map && <MapPlace me={!['locationOff'].includes(s)} line={!['locationOff', 'loading'].includes(s)} loading={s === 'loading'} off={s === 'offWay'} large={!lost && s !== 'locationOff'} />}
      {map && <p className={`-my-1 flex items-center gap-2.5 text-sm font-semibold ${s === 'loading' ? 'invisible' : ''}`}><span className="text-warn"><LineIcon name="warn" size={20} /></span>{w('way.riding')}</p>}
      <div className={`flex flex-col gap-3 ${map ? 'border-t border-line pt-3' : ''}`}>
        <p className={`break-words select-all ${map ? '' : 'font-display text-xl leading-snug font-semibold'}`}>{address}</p>
        {landmark && <Landmark />}
        {(s === 'failed' || s === 'offline') && <Button>{t('common.retry')}</Button>}
        {s === 'addressOnly' && <Quiet icon="pin">{w('way.show')}</Quiet>}
        <PhoneLine />
        <CopyButton big>{t('bookings.copyAddress')}</CopyButton>
        {lost && <LostCard state={lost} quiet />}
      </div>
      {map && <p className="rounded border border-dashed border-muted/50 px-2 py-1.5 text-center text-[11px] text-muted">Room for Google's own walking or two-wheeler warning (its exact words)</p>}
      {s === 'consent' && <Sheet open title={w('way.consentTitle')} onClose={() => {}}><div className="flex flex-col gap-4"><p>{w('way.consent')}</p><div className="flex flex-col gap-2"><Button onClick={() => setS('walk')}><PinIcon />{w('way.show')}</Button><Button variant="secondary" onClick={() => setS('addressOnly')}>{w('way.onlyAddress')}</Button></div></div></Sheet>}
    </Page>
  )
}
const at = '/bookings/b1/way', L = ['te', 'hi']
export const wayScenes: Scene[] = [
  { id: 'c8-01-first-tap', at, el: <Way state="consent" />, langs: L },
  { id: 'c8-02-walking', at, el: <Way state="walk" />, langs: L, tall: true },
  { id: 'c8-03-two-wheeler', at, el: <Way state="ride" />, langs: L, tall: true },
  { id: 'c8-04-last-30-minutes', at, el: <Way state="walk" lost="ready" />, langs: L, tall: true },
  { id: 'c8-05-loading', at, el: <Way state="loading" />, langs: ['te'] },
  { id: 'c8-06-only-the-address', at, el: <Way state="addressOnly" />, langs: L },
  { id: 'c8-07-location-off', at, el: <Way state="locationOff" />, langs: L },
  { id: 'c8-08-rough-location', at, el: <Way state="rough" /> },
  { id: 'c8-09-google-fails', at, el: <Way state="failed" />, langs: L },
  { id: 'c8-10-offline', at, el: <Way state="offline" /> },
  { id: 'c8-11-you-are-here', at, el: <Way state="here" lost="ready" />, langs: L, tall: true },
  { id: 'c8-12-no-pin', at, el: <Way state="noPin" /> },
  { id: 'c8-13-left-the-way', at, el: <Way state="offWay" />, langs: ['te'] },
  { id: 'c8-14-long-name-and-address', at, el: <Way state="ride" name="Sri Venkateswara Unisex Hair and Beauty Salon, Yapral Main Road Branch" address="Shop 12-13-1098/A, Ground Floor, Sri Lakshmi Narasimha Complex, GK Colony Main Road, Yapral, Secunderabad 500087" />, langs: L, tall: true },
  { id: 'c8-16-no-answer', at, el: <Way state="walk" lost="noAnswer" />, tall: true },
  { id: 'c8-15-coming-out', at, el: <Way state="walk" lost="coming" />, tall: true },
]
