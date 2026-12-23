import { Link } from 'react-router'
import { useSavedSalons } from '../../api/saved'
import { useT } from '../../i18n'
import { firstLetter } from '../../lib/firstLetter'
import { Heart } from './Heart'

/**
 * Home's one slim row of saved salons: "Saved (3)" opens them all, each name its page. `skip`: the salon already named
 * above. Nothing while none is saved, loading, or with a backend that can't save.
 */
export function SavedRow({ skip }: { skip?: string }) {
  const t = useT()
  const saved = useSavedSalons()
  const first = saved.data?.pages[0]
  if (!first || first.total === 0) return null
  // One that left Clozest has no page: it is said plainly in the list, not here
  const chips = first.salons.filter((x) => !x.off && x.state !== 'NOT_ON_CLOZEST' && x.id !== skip)
  return (
    <nav aria-label={t('saved.rowLabel')} className="flex items-center gap-2">
      <Link to="/saved" className="flex min-h-12 shrink-0 items-center gap-1.5 text-sm font-semibold text-link">
        <Heart on size={20} />
        {t('saved.rowCount', { count: first.total })}
      </Link>
      <span className="-mr-4 flex min-w-0 flex-1 gap-2 overflow-x-auto pr-4">
        {chips.map((x) => (
          <Link key={x.id} to={`/salons/${x.id}`} className="flex min-h-12 max-w-52 shrink-0 items-center gap-2 rounded-full border border-line bg-surface py-1 pr-3.5 pl-1.5 text-sm font-medium">
            {x.salon?.photoUrl ? (
              <img src={x.salon.photoUrl} alt="" loading="lazy" className="h-9 w-9 shrink-0 rounded-full object-cover" />
            ) : (
              <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-raised font-semibold text-muted">{firstLetter(x.name)}</span>
            )}
            <span className="truncate">{x.name}</span>
          </Link>
        ))}
      </span>
    </nav>
  )
}
