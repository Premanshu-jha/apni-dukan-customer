import { useEffect, useRef, type KeyboardEvent } from 'react'
import type { PriceGroup } from '../../api/types'
import { useT } from '../../i18n'
import { GROUPS } from '../../lib/salonFilters'

/**
 * All, then the price groups the city has: one row that slides, the open one underlined as in the bottom tab bar. It stays
 * under the top bar while the salons scroll. The arrow keys move along it.
 */
export function PriceTabs({ on, tabs, onTab }: { on: PriceGroup | null; tabs: PriceGroup[]; onTab: (g: PriceGroup | null) => void }) {
  const t = useT()
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = row.current
    const tab = box?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (box && tab) box.scrollLeft = Math.max(0, tab.offsetLeft - (box.clientWidth - tab.offsetWidth) / 2)
  }, [on])
  const all: { code: PriceGroup | null; key: string }[] = [{ code: null, key: 'list.tabAll' }, ...GROUPS.filter((g) => tabs.includes(g.code))]
  const move = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const at = (all.findIndex((g) => g.code === on) + step + all.length) % all.length
    row.current?.querySelectorAll<HTMLElement>('[role="tab"]')[at]?.focus()
    onTab(all[at].code)
  }
  return (
    <div className="sticky top-[56px] z-10 -mx-4 -mt-1.5 bg-bg min-[390px]:top-[60px]">
      <div ref={row} role="tablist" aria-label={t('list.tabsLabel')} onKeyDown={move} className="relative flex overflow-x-auto border-b border-line px-2 [scrollbar-width:none]">
        {all.map((g) => {
          const open = on === g.code
          return (
            <button
              key={g.key}
              type="button"
              role="tab"
              aria-selected={open}
              aria-controls="salon-list"
              tabIndex={open ? 0 : -1}
              onClick={() => onTab(g.code)}
              className={`relative min-h-12 min-w-12 shrink-0 px-3 text-[0.9375rem] whitespace-nowrap transition-colors ${open ? 'font-semibold text-link' : 'text-muted'}`}
            >
              <span className={`pillword ${open ? 'font-semibold' : ''}`}>{t(g.key)}</span>
              <span aria-hidden className={`absolute inset-x-3 bottom-0 h-[3px] rounded-t-full transition-transform duration-200 motion-reduce:transition-none ${open ? 'scale-x-100 bg-link' : 'scale-x-0'}`} />
            </button>
          )
        })}
      </div>
    </div>
  )
}
