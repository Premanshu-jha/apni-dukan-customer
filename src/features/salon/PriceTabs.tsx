import { useLayoutEffect, useRef, type KeyboardEvent } from 'react'
import type { PriceGroup } from '../../api/types'
import { move as glide, shiftX } from '../../components/motion/move'
import { ShapesSwap } from '../../components/motion/ShapesSwap'
import { TabMarker } from '../../components/motion/TabMarker'
import { MARKER_MS } from '../../components/movements'
import { TabShapes } from '../../components/Shapes'
import { useT } from '../../i18n'
import { GROUPS } from '../../lib/salonFilters'

/**
 * All, then the price groups the city has: one row that slides, the open one underlined as in the bottom tab bar. It stays
 * under the top bar while the salons scroll. The arrow keys move along it. The row glides to the open one together with the line,
 * which stands in it. `loading`: which groups the city has isn't known yet, grey words stand there.
 */
export function PriceTabs({ loading = false, on, tabs, onTab }: { loading?: boolean; on: PriceGroup | null; tabs: PriceGroup[]; onTab: (g: PriceGroup | null) => void }) {
  const t = useT()
  const row = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const drawn = useRef(false)
  useLayoutEffect(() => {
    const box = row.current
    const tab = box?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (!box || !tab || !inner.current) return
    const before = box.scrollLeft
    box.scrollLeft = Math.max(0, tab.offsetLeft - (box.clientWidth - tab.offsetWidth) / 2)
    // The row is there at once and only looks as if it still came: from where it is, a glide before this one counted in
    const by = box.scrollLeft - before
    if (drawn.current && by) void glide(inner.current, { transform: 'none' }, MARKER_MS, { from: { transform: `translateX(${by + shiftX(inner.current)}px)` } })
    drawn.current = true
  }, [on, loading])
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
    <div data-bar="top" className="sticky top-[56px] z-10 -mx-4 -mt-1.5 bg-bg min-[390px]:top-[60px]">
      <ShapesSwap loading={loading} shapes={<div className="border-b border-line"><TabShapes /></div>}>
      <div ref={row} role="tablist" aria-label={t('list.tabsLabel')} onKeyDown={move} className="overflow-x-auto border-b border-line [scrollbar-width:none]">
        <div ref={inner} className="relative flex w-max min-w-full px-2">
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
              {/* The line's place */}
              <span aria-hidden data-mark={g.key} className="absolute inset-x-3 bottom-0 h-[3px]" />
            </button>
          )
        })}
        <TabMarker at={(all.find((g) => g.code === on) ?? all[0]).key} ms={MARKER_MS} className="rounded-t-full" />
        </div>
      </div>
      </ShapesSwap>
    </div>
  )
}
