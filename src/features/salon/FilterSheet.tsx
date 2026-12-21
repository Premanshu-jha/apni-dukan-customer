import { useEffect, useRef, useState } from 'react'
import { useSalonCount } from '../../api/salons'
import { Button, Sheet } from '../../components/ui'
import { useT } from '../../i18n'
import { KINDS, LEVELS, NO_FILTERS, filtersOn, toggle, type Filters } from '../../lib/salonFilters'

/** How long the choices wait for a pause before the number on the button is asked again. */
const COUNT_PAUSE_MS = 350

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`min-h-12 rounded-xl border px-4 text-base transition ${on ? 'border-brand bg-brand-deep font-semibold text-brand-deep-ink' : 'border-line bg-surface text-ink hover:bg-raised'}`}
    >
      {children}
    </button>
  )
}

/**
 * Filter: the kind of salon and its level, more than one of each. The button says how many salons that gives before
 * anyone taps it, so nobody lands on an empty list by surprise; Clear all starts again. Nothing is applied until the
 * button is tapped.
 */
export function FilterSheet({
  open,
  filters,
  lat,
  lng,
  q,
  onApply,
  onClose,
}: {
  open: boolean
  filters: Filters
  lat: number
  lng: number
  q: string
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
  const count = useSalonCount(lat, lng, q, asked, open)
  const settled = asked === draft || JSON.stringify(asked) === JSON.stringify(draft)
  const known = Boolean(count.data && settled && !count.data.more && !count.isError)
  const label = known && count.data ? t('look.show', { count: count.data.count }) : t('look.showSome')
  const apply = useRef<HTMLButtonElement>(null)

  return (
    <Sheet open={open} title={t('look.filterTitle')} onClose={onClose}>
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
          <p className="mb-2 text-sm font-medium text-muted">{t('look.level')}</p>
          <div role="group" aria-label={t('look.level')} className="flex flex-wrap gap-2">
            {LEVELS.map((l) => (
              <Chip key={l.code} on={draft.levels.includes(l.code)} onClick={() => setDraft({ ...draft, levels: toggle(draft.levels, l.code) })}>
                {t(`level.${l.key}`)}
              </Chip>
            ))}
          </div>
        </section>
        {/* The new number is read out when a choice changes it (the button's own words change silently) */}
        <p role="status" className="sr-only">
          {known ? label : ''}
        </p>
        <div className="flex flex-col gap-2">
          <Button ref={apply} onClick={() => onApply(draft)}>{label}</Button>
          {filtersOn(draft) > 0 && (
            <Button
              variant="secondary"
              onClick={() => {
                setDraft(NO_FILTERS)
                // Clear all goes away once nothing is on: the focus stays in the sheet, on its main button
                apply.current?.focus()
              }}
            >
              {t('look.clear')}
            </Button>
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
    ...KINDS.filter((k) => filters.kinds.includes(k.code)).map((k) => ({ code: k.code, words: `kind.${k.key}`, of: 'kinds' as const })),
    ...LEVELS.filter((l) => filters.levels.includes(l.code)).map((l) => ({ code: l.code, words: `level.${l.key}`, of: 'levels' as const })),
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
            onChange({ ...filters, [f.of]: filters[f.of].filter((c) => c !== f.code) })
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
          <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      ))}
    </div>
  )
}
