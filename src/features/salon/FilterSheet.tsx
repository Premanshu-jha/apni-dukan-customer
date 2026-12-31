import { useEffect, useRef, useState } from 'react'
import { useCityCount, type CityAsk } from '../../api/cityList'
import { LineIcon } from '../../components/LineIcon'
import { TEXT_LINK } from '../../components/look'
import { STEP_BACK } from '../../components/movements'
import { Button, Sheet } from '../../components/ui'
import { useT } from '../../i18n'
import { KINDS, NO_FILTERS, filtersOn, toggle, type Filters } from '../../lib/salonFilters'

/** How long the choices wait for a pause before the number on the button is asked again. */
const COUNT_PAUSE_MS = 350

function Chip({ on, onClick, children, describedBy }: { on: boolean; onClick: () => void; children: string; describedBy?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-describedby={describedBy}
      onClick={onClick}
      className={`min-h-12 rounded-xl border px-4 text-base transition ${on ? 'border-brand bg-brand-deep font-semibold text-brand-deep-ink' : 'border-line bg-surface text-ink hover:bg-raised'}`}
    >
      <span className={`pillword ${on ? 'font-semibold' : ''}`}>{children}</span>
    </button>
  )
}

/**
 * Filter: the kind of salon, more than one if they like, and "Women staff". The button says how many salons that gives in the
 * open tab before anyone taps it, so nobody lands on an empty list by surprise; Clear all starts again. Nothing is applied
 * until the button is tapped.
 */
export function FilterSheet({
  open,
  filters,
  ask,
  onApply,
  onClose,
}: {
  open: boolean
  filters: Filters
  /** What the list shows now (the point, the words, the tab) */
  ask: CityAsk
  onApply: (f: Filters) => void
  onClose: () => void
}) {
  const t = useT()
  const [draft, setDraft] = useState(filters)
  // What is asked about is the choices after a pause, so tapping three chips quickly asks once
  const [asked, setAsked] = useState(filters)
  useEffect(() => {
    if (open) {
      setDraft(filters)
      setAsked(filters)
    }
    // only when the sheet opens: what is applied meanwhile is this sheet's own doing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  useEffect(() => {
    if (!open) return
    const id = window.setTimeout(() => setAsked(draft), COUNT_PAUSE_MS)
    return () => window.clearTimeout(id)
  }, [open, draft])
  const count = useCityCount({ ...ask, filters: asked }, open)
  const settled = asked === draft || JSON.stringify(asked) === JSON.stringify(draft)
  const known = Boolean(count.data && settled && !count.isError)
  const label = !known || !count.data ? t('look.showSome') : count.data.more ? t('look.showMany') : t('look.show', { count: count.data.count })
  const none = known && count.data?.count === 0
  const apply = useRef<HTMLButtonElement>(null)

  return (
    <Sheet stepBack={STEP_BACK} open={open} title={t('look.filterTitle')} onClose={onClose}>
      <div className="flex flex-col gap-5">
        <section>
          <p className="mb-2 text-sm font-medium text-muted">{t('look.kind')}</p>
          <div role="group" aria-label={t('look.kind')} className="flex flex-wrap gap-2">
            {KINDS.map((k) => (
              <Chip key={k.code} on={draft.kinds.includes(k.code)} onClick={() => setDraft({ ...draft, kinds: toggle(draft.kinds, k.code) })}>
                {t(`kind.${k.key}`)}
              </Chip>
            ))}
          </div>
        </section>
        <section>
          <p className="mb-2 text-sm font-medium text-muted">{t('look.whoServes')}</p>
          <Chip on={draft.women} describedBy="women-means" onClick={() => setDraft({ ...draft, women: !draft.women })}>
            {t('look.womenStaff')}
          </Chip>
          <p id="women-means" className="mt-2 text-sm text-muted">
            {t('look.womenStaffMeans')}
          </p>
        </section>
        {/* The new number is read out when a choice changes it (the button's own words change silently) */}
        <p role="status" className="sr-only">
          {none ? t('look.showNone') : known ? label : ''}
        </p>
        <div className="flex flex-col gap-2">
          {/* None: said in words, never a button that leads to an empty list */}
          {none ? (
            <p aria-hidden className="flex min-h-12 items-center justify-center text-center font-semibold">{t('look.showNone')}</p>
          ) : (
            <Button ref={apply} onClick={() => onApply(draft)}>{label}</Button>
          )}
          {filtersOn(draft) > 0 && (
            <button
              type="button"
              className={`${TEXT_LINK} self-center px-4`}
              onClick={() => {
                setDraft(NO_FILTERS)
                // Clear all goes away once nothing is on: the focus stays in the sheet, on its main button
                requestAnimationFrame(() => apply.current?.focus())
              }}
            >
              {t('look.clear')}
            </button>
          )}
        </div>
      </div>
    </Sheet>
  )
}

/** What is on, one tap to take each off: shown under the search box while a filter is on. */
export function FilterChips({ filters, onChange }: { filters: Filters; onChange: (f: Filters) => void }) {
  const t = useT()
  const row = useRef<HTMLDivElement>(null)
  const on = [
    ...KINDS.filter((k) => filters.kinds.includes(k.code)).map((k) => ({ code: k.code as string, words: `kind.${k.key}`, without: { ...filters, kinds: filters.kinds.filter((c) => c !== k.code) } })),
    ...(filters.women ? [{ code: 'women', words: 'look.womenStaff', without: { ...filters, women: false } }] : []),
  ]
  if (on.length === 0) return null
  return (
    <div ref={row} className="flex flex-wrap gap-2">
      {on.map((f, n) => (
        <button
          key={f.code}
          type="button"
          data-filter-chip
          aria-label={t('look.removeFilter', { name: t(f.words) })}
          onClick={() => {
            onChange(f.without)
            // This chip goes away: the focus moves to the next one, or the Filter button when it was the last
            requestAnimationFrame(() => {
              const left = row.current?.querySelectorAll<HTMLElement>('[data-filter-chip]') ?? []
              const next = left.length > 0 ? left[Math.min(n, left.length - 1)] : document.querySelector<HTMLElement>('[data-filter-button]')
              next?.focus()
            })
          }}
          className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-brand bg-brand-deep px-4 text-sm font-semibold text-brand-deep-ink"
        >
          {t(f.words)}
          <LineIcon name="x" size={18} />
        </button>
      ))}
    </div>
  )
}
