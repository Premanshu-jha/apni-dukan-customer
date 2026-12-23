import { useState } from 'react'
import { Link } from 'react-router'
import { isApiError, messageOf } from '../../api/errors'
import { uniqueById } from '../../api/pages'
import { useSalonMessages, useStoppedSalons } from '../../api/saved'
import { Banner, Button, ErrorState, Loading, Page } from '../../components/ui'
import { useT } from '../../i18n'
import { firstLetter } from '../../lib/firstLetter'

/** "Salons whose messages you stopped": each opens its page (while it has one), or starts again from here. */
export function StoppedSalons() {
  const t = useT()
  const stopped = useStoppedSalons({ screen: true })
  const messages = useSalonMessages()
  const [started, setStarted] = useState<string | null>(null)
  // Which rows are on their way (each has its own button)
  const [going, setGoing] = useState<string[]>([])
  const rows = uniqueById(stopped.data?.pages.map((p) => p.salons) ?? []).filter((x) => !x.off)
  const total = stopped.data?.pages[0]?.total ?? 0
  const start = (id: string, name: string) => {
    if (going.includes(id)) return
    setGoing((g) => [...g, id])
    setStarted(null)
    messages
      .mutateAsync({ id, on: true })
      .then(() => setStarted(name))
      .catch(() => {})
      .finally(() => setGoing((g) => g.filter((x) => x !== id)))
  }
  return (
    <Page back="/profile" title={t('saved.listTitle')}>
      {stopped.isPending ? (
        stopped.fetchStatus === 'paused' ? <ErrorState message={t('error.NETWORK')} onRetry={() => stopped.refetch()} /> : <Loading />
      ) : stopped.isError && !stopped.data ? (
        <ErrorState message={messageOf(stopped.error)} onRetry={() => stopped.refetch()} />
      ) : (
        <>
          <p className="text-sm text-muted">{t('saved.listIntro')}</p>
          <div role="status" className="empty:hidden">
            {started && <p className="rounded-2xl border border-good/40 bg-good/10 px-4 py-3 text-sm text-good">{t('saved.startedNamed', { name: started })}</p>}
          </div>
          {messages.isError && <Banner tone="bad">{isApiError(messages.error, 'NETWORK') ? t('saved.startFailed') : messageOf(messages.error)}</Banner>}
          {rows.length === 0 && total === 0 && <p className="py-8 text-center font-semibold">{t('saved.listEmpty')}</p>}
          <ul className="flex flex-col gap-3">
            {rows.map((x) => {
              const words = (
                <>
                  {x.photoUrl ? (
                    <img src={x.photoUrl} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
                  ) : (
                    <span aria-hidden className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-raised font-display text-2xl font-bold text-muted">{firstLetter(x.name)}</span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold break-words">{x.name}</span>
                    {!x.live && <span className="block text-sm text-muted">{t('saved.notOnClozest')}</span>}
                  </span>
                </>
              )
              return (
                <li key={x.id} className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-3">
                  {x.live ? (
                    <Link to={`/salons/${x.id}`} className="flex items-center gap-3">
                      {words}
                      <span aria-hidden className="text-muted">›</span>
                    </Link>
                  ) : (
                    <div className="flex items-center gap-3">{words}</div>
                  )}
                  <Button variant="secondary" aria-label={t('saved.startNamed', { name: x.name })} busy={going.includes(x.id)} onClick={() => start(x.id, x.name)}>
                    {t('saved.startAgain')}
                  </Button>
                </li>
              )
            })}
          </ul>
          {stopped.isFetchNextPageError && <p role="alert" className="text-sm text-bad">{messageOf(stopped.error)}</p>}
          {stopped.hasNextPage && (
            <Button variant="secondary" busy={stopped.isFetchingNextPage} onClick={() => void stopped.fetchNextPage()}>
              {t('saved.showMore')}
            </Button>
          )}
        </>
      )}
    </Page>
  )
}
