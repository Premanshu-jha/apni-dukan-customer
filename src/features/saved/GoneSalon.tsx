import { Link, useNavigate } from 'react-router'
import type { ReactNode } from 'react'
import { useSaveSalon, useSavedSalons } from '../../api/saved'
import { Page } from '../../components/ui'
import { useT } from '../../i18n'
import { firstLetter } from '../../lib/firstLetter'
import { useSaveFailure } from './saving'

/**
 * An old link to a salon that left Clozest: for one they saved, said plainly, with the way to take it off; for any
 * other, `children` (the page's usual "couldn't open this").
 */
export function GoneSalon({ id, children }: { id: string; children: ReactNode }) {
  const t = useT()
  const navigate = useNavigate()
  const saved = useSavedSalons()
  const save = useSaveSalon()
  const failure = useSaveFailure()
  const row = saved.data?.pages.flatMap((p) => p.salons).find((x) => x.id === id && (!x.off || save.isPending))
  if (!row) return children
  return (
    <Page back="/" title={row.name}>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <span aria-hidden className="flex h-24 w-24 items-center justify-center rounded-full bg-raised font-display text-5xl font-bold text-link">
          {firstLetter(row.name)}
        </span>
        <h2 className="font-display text-xl font-semibold text-balance">{t('saved.goneTitle')}</h2>
        <p className="text-muted">{t('saved.goneBody')}</p>
        <Link to="/" className="flex min-h-12 w-full items-center justify-center rounded-xl bg-action px-5 font-semibold text-action-ink active:bg-action-deep">
          {t('saved.seeNearby')}
        </Link>
        {save.isError && <p role="alert" className="text-sm text-bad">{failure(save.error, false).text}</p>}
        <button
          type="button"
          aria-busy={save.isPending || undefined}
          className="min-h-12 font-semibold text-link"
          onClick={() => {
            if (!save.isPending) save.mutate({ id, saved: false }, { onSuccess: () => navigate('/saved', { replace: true }) })
          }}
        >
          {t('saved.goneTakeOff')}
        </button>
      </div>
    </Page>
  )
}
