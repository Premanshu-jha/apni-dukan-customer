import { Link } from 'react-router'
import { useSavedSalons } from '../../api/saved'
import { Photo } from '../../components/look'
import { useT } from '../../i18n'
import { firstLetter } from '../../lib/firstLetter'
import { Heart } from './Heart'

/** The saved salons the row can name: those with a page, without the one already named above. */
export function useSavedChips(skip?: string) {
  const first = useSavedSalons().data?.pages[0]
  // One that left Clozest has no page: it is said plainly in the list, not here
  return first?.salons.filter((x) => !x.off && x.state !== 'NOT_ON_CLOZEST' && x.id !== skip) ?? []
}

/**
 * Home's one slim row of saved salons: "Saved (3)" opens them all, each name its page. `skip`: the salon already named
 * above. Nothing while none is saved, loading, or with a backend that can't save.
 */
export function SavedRow({ skip }: { skip?: string }) {
  const t = useT()
  const saved = useSavedSalons()
  const first = saved.data?.pages[0]
  const chips = useSavedChips(skip)
  if (!first || first.total === 0) return null
  return (
    <nav aria-label={t('saved.rowLabel')} className="flex items-center gap-2">
      <Link to="/saved" className="flex min-h-12 shrink-0 items-center gap-1.5 text-sm font-semibold text-link">
        <Heart on size={20} />
        {t('saved.rowCount', { count: first.total })}
      </Link>
      <span className="-mr-4 flex min-w-0 flex-1 gap-2 overflow-x-auto pr-4">
        {chips.map((x) => (
          <Link key={x.id} to={`/salons/${x.id}`} className="flex min-h-12 max-w-52 shrink-0 items-center gap-2 rounded-full border border-line bg-surface py-1 pr-3.5 pl-1.5 text-sm font-medium">
            <Photo
              urls={[x.card?.photoSmallUrl, x.card?.photoUrl]}
              className="h-9 w-9 shrink-0 rounded-full object-cover"
              instead={<span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-raised font-semibold text-muted">{firstLetter(x.name)}</span>}
            />
            <span className="truncate">{x.name}</span>
          </Link>
        ))}
      </span>
    </nav>
  )
}
