import { useEffect, useRef, type ReactNode } from 'react'
import { LineIcon, type LineIconName } from '../../../src/components/LineIcon'
import { Button } from '../../../src/components/ui'
import { ServiceIcon } from '../../../src/components/ServiceIcon'
import { SEARCH_CHIPS } from '../../../src/lib/salonSearch'
import { PHONE } from './data'
import { useT } from '../../../src/i18n'
import type { Group } from './data'
import { useW } from './words'

export const GROUPS: { code: Group; key: string }[] = [{ code: 'POCKET', key: 'list.tabPocket' }, { code: 'MID', key: 'list.tabMid' }, { code: 'HIGHER', key: 'list.tabHigher' }]
export const groupKey = (g: Group) => GROUPS.find((x) => x.code === g)!.key

/** The map pin of features/bookings/Directions.tsx. */
export function PinIcon({ size = 20 }: { size?: number }) {
  return <svg viewBox="0 0 24 24" aria-hidden width={size} height={size} className="shrink-0" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11z" strokeLinejoin="round" /><circle cx="12" cy="10" r="2.5" /></svg>
}
/** As features/guide/Hint.tsx draws it. */
export function HintNote({ children }: { children: ReactNode }) {
  const t = useT()
  return (
    <div role="note" className="flex items-center gap-3 rounded-xl border border-brand/40 bg-brand/10 px-3 py-2 text-sm">
      <span className="text-link"><svg aria-hidden viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="shrink-0"><circle cx="12" cy="12" r="9.5" /><path d="M12 11v5.5" /><circle cx="12" cy="7.6" r="0.6" fill="currentColor" stroke="none" /></svg></span>
      <p className="min-w-0 flex-1">{children}</p>
      <button type="button" className="min-h-11 shrink-0 rounded-lg px-2 font-semibold text-link">{t('guide.gotIt')}</button>
    </div>
  )
}
/** A button with its icon, outlined in the brand's blue (today's quiet "Get directions"). */
export function Quiet({ icon, children, className = '', onClick, pressed }: { icon?: LineIconName | 'pin'; children: ReactNode; className?: string; onClick?: () => void; pressed?: boolean }) {
  return (
    <button type="button" aria-pressed={pressed} onClick={onClick} className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-brand px-4 font-semibold text-link active:bg-raised ${className}`}>
      {icon === 'pin' ? <PinIcon /> : icon && <LineIcon name={icon} size={20} />}
      <span className="min-w-0 break-words">{children}</span>
    </button>
  )
}
/** Two overlapping sheets: "Copy" (new, in the style of components/LineIcon.tsx). */
export function CopyIcon({ size = 20 }: { size?: number }) {
  return <svg aria-hidden viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><rect x="8.5" y="8.5" width="12" height="12" rx="2" /><path d="M15.500 5.500v-1a1 1 0 0 0-1-1h-10a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h1" /></svg>
}
export function CopyButton({ children, big = false }: { children: ReactNode; big?: boolean }) {
  return <Button variant="secondary" className={`${big ? 'w-full' : 'flex-1'} px-2! ${big ? 'font-semibold' : 'text-sm! font-semibold'}`}><CopyIcon />{children}</Button>
}
/** One line in words for a screen's own message, above what it is about. */
export function Note({ icon, children, tone = 'info', act }: { icon?: LineIconName; children: ReactNode; tone?: 'info' | 'warn'; act?: ReactNode }) {
  return (
    <div role="status" className={`flex min-h-12 items-center gap-3 rounded-xl border px-3 py-1.5 text-sm ${tone === 'warn' ? 'border-warn/40 bg-warn/10 text-warn' : 'border-line bg-raised text-ink'}`}>
      {icon && <LineIcon name={icon} size={20} />}
      <p className="min-w-0 flex-1 break-words">{children}</p>
      {act}
    </div>
  )
}
export function TextButton({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <button type="button" className={`inline-flex min-h-11 items-center font-semibold text-link underline underline-offset-4 ${className}`}>{children}</button>
}
/** The bottom panel (components/ui.tsx's Sheet), with a grab bar, and the first focus on its title: a screen reader hears what it is, and no choice looks chosen. */
export function Sheet({ title, onClose = () => {}, children }: { open?: boolean; title: string; onClose?: () => void; children: ReactNode }) {
  const head = useRef<HTMLHeadingElement>(null)
  useEffect(() => { head.current?.focus() }, [])
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-scrim/60" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} className="max-h-[calc(100dvh-0.5rem)] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-3xl border-t border-line bg-surface px-5 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <span aria-hidden className="mx-auto mb-3 block h-1 w-10 rounded-full bg-edge" />
        <h2 ref={head} tabIndex={-1} className="mb-3 font-display text-lg font-semibold outline-none!">{title}</h2>
        {children}
      </div>
    </div>
  )
}

/** The front photo's place when there is none: the brand's blue and the salon's first letters. Never a typed symbol. */
export const initials = (name: string) => name.replace(/[^\p{L}\p{N}\s]/gu, '').split(/\s+/).filter(Boolean).slice(0, 2).map((x) => [...x][0].toUpperCase()).join('')
export function NoPhoto({ name, inset = false }: { name: string; /** Room for the heart */ inset?: boolean }) {
  return <span aria-hidden className={`flex h-24 w-full items-center justify-end bg-linear-165 from-brand-deep to-raised font-display text-[3rem] leading-none font-bold text-ink ${inset ? 'pr-[4.75rem]' : 'pr-4'}`}>{initials(name)}</span>
}
export function Star({ size = 16 }: { size?: number }) {
  return <svg aria-hidden viewBox="0 0 24 24" width={size} height={size} fill="currentColor" className="shrink-0"><path d="m12 2.600 2.900 6 6.600.900-4.800 4.600 1.200 6.500L12 17.500l-5.900 3.100 1.200-6.500L2.500 9.500l6.600-.900z" /></svg>
}
export function Heart({ on = false, size = 22 }: { on?: boolean; size?: number }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" className="shrink-0"><path d="M12 20.300 4.600 13a4.900 4.900 0 0 1 7.400-6.400A4.900 4.900 0 0 1 19.400 13z" /></svg>
}
/** Share the row equally, one under the other when the words need it. */
export function Copies({ children }: { children: ReactNode }) { return <div className="flex flex-wrap gap-2 *:grow *:basis-[8.75rem]">{children}</div> }
/** "Copy address" and "Copy number", always together (K13). */
export function CopyBoth() { const t = useT(), w = useW(); return <Copies><CopyButton>{t('bookings.copyAddress')}</CopyButton><CopyButton>{w('page.copyNumber')}</CopyButton></Copies> }
export const Phone = ({ className = '' }: { className?: string }) => <span className={`font-semibold tracking-wide whitespace-nowrap select-all ${className}`}>{PHONE}</span>

/** The services people look for most: 40 px cream circles with their names, one row that slides. */
export function ServicePicks({ on = null, onPick }: { on?: string | null; onPick?: (q: string | null) => void }) {
  const t = useT()
  return (
    <div role="group" aria-label={t('salon.searchChipsLabel')} className="-mx-4 flex gap-1 overflow-x-auto px-3 pt-1.5 pb-1 [scrollbar-width:none]">
      {SEARCH_CHIPS.map((c) => (
        <button key={c.q} type="button" aria-pressed={on === c.q} onClick={() => onPick?.(on === c.q ? null : c.q)} className={`flex min-h-16 min-w-[4.25rem] shrink-0 flex-col items-center gap-1 px-1.5 text-[0.8125rem] leading-snug whitespace-nowrap ${on === c.q ? 'font-semibold text-link' : 'text-ink'}`}>
          <span className={`flex h-10 w-10 items-center justify-center rounded-full bg-service text-service-ink ${on === c.q ? 'ring-[3px] ring-brand ring-offset-2 ring-offset-bg' : ''}`}><ServiceIcon icon={c.icon} size={22} /></span>
          <span className="pillword">{t(c.label)}</span>
        </button>
      ))}
    </div>
  )
}
/** "Show where I am" */
export function TargetIcon({ size = 22 }: { size?: number }) {
  return <svg aria-hidden viewBox="0 0 24 24" width={size} height={size} className="shrink-0" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round"><circle cx="12" cy="12" r="6.500" /><circle cx="12" cy="12" r="2" fill="currentColor" /><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3" /></svg>
}
/** Facts on one line with dots between; when they need a second line, no dot is left hanging at either end. */
export function Facts({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <p className={`overflow-hidden ${className}`}><span className="-ml-3.5 flex flex-wrap *:relative *:pl-3.5 *:whitespace-nowrap *:before:absolute *:before:left-[0.3rem] *:before:font-normal *:before:text-muted *:before:content-['·']">{children}</span></p>
}
