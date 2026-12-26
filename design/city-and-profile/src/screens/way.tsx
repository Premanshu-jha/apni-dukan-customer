import { useState } from 'react'
import { LineIcon } from '../../../../src/components/LineIcon'
import { Button, Page } from '../../../../src/components/ui'
import { useT } from '../../../../src/i18n'
import { ADDRESS, front } from '../data'
import { CopyBoth, Note, PinIcon, Quiet, Sheet, TargetIcon } from '../parts'
import { useW } from '../words'
import { Landmark, LostCard, PhoneLine, type Lost } from './lost'
import type { Scene } from '../main'

/** NOT a real map: a stand-in in Google's dark style, with invented streets, and it says so. What stands on it is ours (the pin, the dot, the line). */
const STREETS = 'M-20 158H380M96 -20V320M240 -20V320M-20 60 170 74 380 40M150 74V158M190 158V320M-20 236 200 226 380 250M300 40V250M40 158V320M240 104H380M-20 110H96'
const WAY = { on: 'M96 200V170Q96 158 108 158H228Q240 158 240 146V74', off: 'M36 208C50 188 82 200 96 186V170Q96 158 108 158H228Q240 158 240 146V74' }
function MapPlace({ me = true, line = true, loading, size = 'h-[44dvh]', off }: { me?: boolean; line?: boolean; loading?: boolean; size?: string; off?: boolean }) {
  const w = useW()
  return (
    <div className={`relative -mx-4 min-h-[210px] shrink-0 overflow-hidden bg-[#152a50] ${size} ${loading ? 'animate-pulse motion-reduce:animate-none' : ''}`}>
      {!loading && <>
        <svg viewBox="0 6 360 280" preserveAspectRatio="xMidYMin slice" aria-hidden className="absolute inset-0 h-full w-full">
          <rect x="104" y="166" width="78" height="54" rx="3" fill="#173a4a" /><path d="M300 250 380 262V320H292z" fill="#173a4a" /><path d="M-20 -20H60L30 62-20 58z" fill="#0d2347" />
          <g fill="#1b3560">{[[104, 82, 38, 28], [104, 116, 38, 34], [158, 82, 34, 30], [200, 84, 32, 66], [158, 118, 34, 32], [250, 60, 42, 36], [250, 112, 42, 40], [308, 112, 60, 40], [198, 166, 34, 52], [250, 166, 42, 60], [308, 166, 60, 70], [4, 118, 84, 32], [4, 166, 30, 60], [46, 166, 42, 60], [4, 66, 84, 36], [308, 48, 60, 48]].map(([x, y, a, b]) => <rect key={`${x}-${y}`} x={x} y={y} width={a} height={b} rx="2.500" />)}</g>
          <path d={STREETS} fill="none" stroke="#2c4a7d" strokeWidth="7" /><path d="M-20 158H380M240 -20V320" fill="none" stroke="#3a5c96" strokeWidth="11" />
          {line && [['#0a1f44', 11], ['#6fb2ff', 6]].map(([c, n]) => <path key={c} d={off ? WAY.off : WAY.on} fill="none" stroke={c as string} strokeWidth={n} strokeLinecap="round" />)}
          {me && <g transform={off ? 'translate(36 208)' : 'translate(96 200)'}><circle r="24" fill="#3d9bff" opacity=".25" /><circle r="10" fill="#fff" /><circle r="7" fill="#3d9bff" /></g>}
          <g transform="translate(240 74)"><path d="M0 2C-9-12-20-20-20-34a20 20 0 1 1 40 0C20-20 9-12 0 2z" fill="#ffe2c2" stroke="#0a1f44" strokeWidth="2.500" /><g transform="translate(-10.500 -45) scale(.875)" fill="none" stroke="#0a1f44" strokeWidth="2" strokeLinecap="round"><circle cx="6.500" cy="6.500" r="2.750" /><circle cx="6.500" cy="17.500" r="2.750" /><path d="M8.600 8.300 20 19M8.600 15.700 20 5" /></g></g>
        </svg>
        <span className="absolute top-2 left-2 rounded bg-bg/80 px-1.5 text-[11px] leading-5 text-muted">Stand-in for Google's map (dark style)</span>
        <span className="absolute bottom-1.5 left-2 rounded bg-bg/70 px-1.5 text-[10px] leading-4 text-muted">Google's logo</span>
        <span className="absolute right-2 bottom-1.5 rounded bg-bg/70 px-1.5 text-[10px] leading-4 text-muted">Google's map terms</span>
      </>}
      {loading && <span role="status" className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-ink">{w('way.loading')}</span>}
      {!loading && me && <button type="button" aria-label={w('way.centre')} className="absolute right-3 bottom-9 flex h-12 w-12 items-center justify-center rounded-full border border-edge bg-surface text-link shadow-bar"><TargetIcon size={24} /></button>}
    </div>
  )
}
type State = 'walk' | 'ride' | 'loading' | 'consent' | 'addressOnly' | 'locationOff' | 'rough' | 'failed' | 'offline' | 'here' | 'hereNoPhoto' | 'noPin' | 'offWay'
const Act = ({ k }: { k: string }) => <button type="button" className="min-h-11 shrink-0 px-1 font-semibold text-link">{useW()(k)}</button>
/** C8. The way there (new screen, /salons/:id/way and /bookings/:id/way). */
function Way({ state, lost, name = 'Sree Style Salon', address = ADDRESS, landmark = true }: { state: State; lost?: Lost; name?: string; address?: string; landmark?: boolean }) {
  const t = useT(), w = useW()
  const [s, setS] = useState(state)
  const far = s === 'ride' || s === 'failed' || s === 'offline' || s === 'rough' || s === 'offWay'
  const distance = far ? w('way.km', { km: '1.2' }) : w('way.metres', { metres: 400 })
  const map = !['consent', 'addressOnly', 'failed', 'offline', 'here', 'hereNoPhoto', 'noPin'].includes(s)
  const top = s === 'failed' || s === 'offline' ? w('way.direction', { distance, direction: w('way.northEast') }) :  ['walk', 'ride', 'rough', 'offWay'].includes(s) ? w(far ? 'way.byTwoWheeler' : 'way.byWalk', { distance, minutes: far ? 6 : 5 }) : null
  const [first, rest] = top ? [top.split(/ · |, /)[0], top.slice(top.split(/ · |, /)[0].length).replace(/^( · |, )/, '')] : [null, null]
  const near = s === 'here' || s === 'hereNoPhoto'
  return (
    <Page back title={name} tight>
      {name.length > 26 && <p className="leading-snug font-semibold break-words">{name}</p>}
      {top && <p role="status" className="-mb-0.5 flex flex-wrap items-baseline gap-x-2 leading-snug"><span className="font-display text-[1.375rem] font-bold">{first}</span><span className="text-muted">{rest}</span></p>}
      {(s === 'failed' || s === 'offline') && <Note icon={s === 'offline' ? 'wifi' : 'warn'} tone="warn">{w(s === 'offline' ? 'way.offline' : 'way.failed')}</Note>}
      {near && <><p role="status" className="font-display text-xl leading-snug font-bold">{w(s === 'here' ? 'way.here' : 'way.hereNoPhoto')}</p>{s === 'here' && <img src={front.sree} alt={name} className="-mx-4 h-[34dvh] w-[calc(100%+2rem)] max-w-none object-cover object-[50%_30%]" />}</>}
      {s === 'locationOff' && <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-2"><p className="min-w-0 flex-1 basis-36 leading-snug font-semibold">{w('way.locationOff')}</p><Button>{w('way.turnOn')}</Button></div>}
      {s === 'rough' ? <Note icon="warn">{w('way.rough')}</Note> : s === 'offWay' ? <Note act={<Act k="way.again" />}>{w('way.leftWay')}</Note> : undefined}
      {map && <MapPlace me={s !== 'locationOff'} line={!['locationOff', 'loading'].includes(s)} loading={s === 'loading'} off={s === 'offWay'} size={lost ? 'h-[31dvh]' : 'h-[44dvh]'} />}
      {map && <p className={`flex items-center gap-2.5 text-sm font-semibold ${s === 'loading' ? 'invisible' : ''}`}><span className="text-warn"><LineIcon name="warn" size={20} /></span>{w('way.riding')}</p>}
      {lost && <LostCard state={lost} />}
      <div className={`flex flex-col gap-3 ${map || lost ? 'border-t border-line pt-3' : ''}`}>
        <p className={`break-words select-all ${map || lost ? '' : 'font-display text-xl leading-snug font-semibold'}`}>{address}</p>
        {landmark && <Landmark />}
        {(s === 'failed' || s === 'offline') && <Button>{t('common.retry')}</Button>}
        {s === 'addressOnly' && <Quiet icon="pin">{w('way.show')}</Quiet>}
        <PhoneLine />
        <CopyBoth />
      </div>
      {map && <p className="rounded border border-dashed border-muted/50 px-2 py-1.5 text-center text-[11px] text-muted">Room for Google's own walking or two-wheeler warning (its exact words)</p>}
      {s === 'consent' && <Sheet title={w('way.consentTitle')}><div className="flex flex-col gap-4"><p>{w('way.consent')}</p><div className="flex flex-col gap-2"><Button onClick={() => setS('walk')}><PinIcon />{w('way.show')}</Button><Button variant="secondary" onClick={() => setS('addressOnly')}>{w('way.onlyAddress')}</Button></div></div></Sheet>}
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
  { id: 'c8-17-almost-there-no-photo', at, el: <Way state="hereNoPhoto" lost="ready" /> },
  { id: 'c8-16-no-answer', at, el: <Way state="walk" lost="noAnswer" />, tall: true, langs: L },
  { id: 'c8-15-coming-out', at, el: <Way state="walk" lost="coming" />, tall: true, langs: L },
]
