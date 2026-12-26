import type { ReactNode } from 'react'
import { LineIcon, type LineIconName } from '../../../src/components/LineIcon'
import { Button } from '../../../src/components/ui'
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
  return <Button variant="secondary" className={`${big ? 'w-full' : 'flex-1'} px-3! ${big ? 'font-semibold' : 'text-sm! font-semibold'}`}><CopyIcon />{children}</Button>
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
/** Salon photo pills (features/saved/saving.tsx's SavePill), with Share beside it. */
export function PhotoPills({ saved = false }: { saved?: boolean }) {
  const t = useT(), w = useW()
  const pill = 'flex min-h-12 items-center gap-2 rounded-full bg-scrim/85 px-4 text-sm font-semibold text-ink'
  return (
    <div className="absolute -top-1 -right-1 z-[1] flex gap-2">
      <button type="button" className={pill}><LineIcon name="share" size={20} />{w('page.share')}</button>
      <button type="button" aria-pressed={saved} className={pill}><span className={saved ? 'text-link' : ''}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round"><path d="M12 20.300 4.600 13a4.900 4.900 0 0 1 7.400-6.400A4.900 4.900 0 0 1 19.400 13z" /></svg></span>{t(saved ? 'saved.saved' : 'saved.save')}</button>
    </div>
  )
}
