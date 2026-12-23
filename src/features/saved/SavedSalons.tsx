import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { messageOf } from '../../api/errors'
import { useSaveSalon, useSavedSalons, type SavedSalon } from '../../api/saved'
import { Button, ErrorState, Loading, Page } from '../../components/ui'
import { useT } from '../../i18n'
import { firstLetter } from '../../lib/firstLetter'
import { dateTimeIst } from '../../lib/ist'
import { uniqueById } from '../../api/pages'
import { openText, ratingText } from '../../lib/salonCard'
import { useLocation as useLocationStore } from '../../store/location'
import { BusyLabel } from '../salon/busy'
import { LevelAndKind, SalonPhoto } from '../salon/SalonList'
import { Heart } from './Heart'
import { useSaveFailure } from './saving'
import { Toast } from './Toast'

type Note = { row: SavedSalon; failed?: { text: string; retry: boolean; wanted: boolean } }

/** "Saved salons": the last saved first. The heart takes one off; Undo puts it back in its place. */
export function SavedSalons() {
  const t = useT()
  const chosen = useLocationStore((s) => s.chosen)
  const here = useLocationStore((s) => s.place)
  const saved = useSavedSalons({ point: chosen ?? here, screen: true })
  const save = useSaveSalon()
  const failure = useSaveFailure()
  const [note, setNote] = useState<Note | null>(null)
  const undo = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  // The row whose heart gets the focus back once Undo has put it there
  const back = useRef<string | null>(null)
  useEffect(() => {
    if (note) undo.current?.focus()
  }, [note])

  const change = (row: SavedSalon, wanted: boolean) => {
    setNote(wanted ? null : { row })
    if (wanted) back.current = row.id
    save.mutateAsync({ id: row.id, saved: wanted }).catch((e) => setNote({ row, failed: { ...failure(e, wanted), wanted } }))
  }

  const all = uniqueById(saved.data?.pages.map((p) => p.salons) ?? [])
  const shown = all.filter((x) => !x.off)
  const total = saved.data?.pages[0]?.total ?? 0
  const readAt = saved.data?.pages[0]?.readAt ?? saved.dataUpdatedAt

  useEffect(() => {
    if (!back.current) return
    const el = list.current?.querySelector<HTMLButtonElement>(`[data-heart="${back.current}"]`)
    if (el) {
      el.focus()
      back.current = null
    }
  })

  const footer = note && (
    <div className="sticky bottom-0 bg-bg/95 pt-2">
      <Toast
        actRef={undo}
        text={note.failed ? note.failed.text : t('saved.takenOff', { name: note.row.name })}
        act={!note.failed ? t('saved.undo') : note.failed.retry ? t('common.retry') : undefined}
        onAct={() => change(note.row, note.failed ? note.failed.wanted : true)}
      />
    </div>
  )

  return (
    <Page back="/" title={t('saved.title')}>
      {saved.isPending ? (
        saved.fetchStatus === 'paused' ? <ErrorState message={t('error.NETWORK')} onRetry={() => saved.refetch()} /> : <Loading />
      ) : saved.isError && !saved.data ? (
        <ErrorState message={messageOf(saved.error)} onRetry={() => saved.refetch()} />
      ) : shown.length === 0 && total === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <span aria-hidden className="flex h-24 w-24 items-center justify-center rounded-full bg-raised text-link">
            <Heart size={46} />
          </span>
          <h2 className="font-display text-xl font-semibold text-balance">{t('saved.emptyTitle')}</h2>
          <p className="text-balance text-muted">{t('saved.emptyBody')}</p>
          <Link to="/" className="flex min-h-12 w-full items-center justify-center rounded-xl bg-action px-5 font-semibold text-action-ink active:bg-action-deep">
            {t('saved.seeNearby')}
          </Link>
        </div>
      ) : (
        <>
          {saved.isRefetchError && <p role="alert" className="text-sm text-bad">{messageOf(saved.error)}</p>}
          <ul ref={list} className="flex flex-col gap-3">
            {shown.map((x) => (
              <SavedCard key={x.id} row={x} readAt={readAt} onTakeOff={() => change(x, false)} />
            ))}
          </ul>
          {saved.isFetchNextPageError && <p role="alert" className="text-sm text-bad">{messageOf(saved.error)}</p>}
          {saved.hasNextPage && (
            <Button variant="secondary" busy={saved.isFetchingNextPage} onClick={() => void saved.fetchNextPage()}>
              {t('saved.showMore')}
            </Button>
          )}
          <p className="text-sm text-muted">{t('saved.privacyNote')}</p>
        </>
      )}
      {footer}
    </Page>
  )
}

function SavedCard({ row, readAt, onTakeOff }: { row: SavedSalon; readAt: number; onTakeOff: () => void }) {
  const t = useT()
  const s = row.salon
  if (!s || row.state === 'NOT_ON_CLOZEST') {
    return (
      <li className="flex flex-wrap items-center gap-3 rounded-2xl border border-line p-3">
        <span aria-hidden className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-raised font-display text-2xl font-bold text-muted">
          {firstLetter(row.name)}
        </span>
        <p className="min-w-32 flex-1">
          <span className="block font-semibold break-words">{row.name}</span>
          <span className="block text-sm text-muted">{t('saved.notOnClozest')}</span>
        </p>
        <button type="button" data-heart={row.id} aria-label={t('saved.takeOffNamed', { name: row.name })} onClick={onTakeOff} className="ml-auto min-h-12 px-2 text-sm font-semibold text-link">
          {t('saved.takeOff')}
        </button>
      </li>
    )
  }
  const open = row.state === 'BOOKABLE' ? openText(s, new Date(readAt + 5.5 * 3600_000).toISOString().slice(11, 16)) : null
  return (
    <li className="flex gap-1 rounded-2xl border border-line bg-surface p-3">
      <Link to={`/salons/${row.id}`} className="flex min-w-0 flex-1 gap-3">
        <SalonPhoto url={s.photoUrl} name={row.name} />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="line-clamp-2 font-semibold break-words">{row.name}</span>
          <span className="truncate text-sm text-muted">{s.addressLine ? `${s.addressLine}, ` : ''}{s.area}</span>
          {row.state === 'PAUSED' && row.pausedUntil && <span className="text-sm text-warn">{t('salon.pausedUntil', { time: dateTimeIst(row.pausedUntil) })}</span>}
          {row.state === 'NOT_TAKING_BOOKINGS' && <span className="text-sm text-warn">{t('salon.notTakingOnline')}</span>}
          {row.state === 'BOOKABLE' && s.load && <BusyLabel load={s.load} now={new Date(readAt)} />}
          <span className="flex flex-wrap items-baseline gap-x-2">
            {s.rating && <span className={`text-sm ${s.rating.average !== null ? 'font-semibold text-accent' : 'text-muted'}`}>{ratingText(s.rating)}</span>}
            <LevelAndKind level={s.level} category={s.category} inline />
          </span>
          {(row.distanceKm !== null || open) && (
            <span className="text-sm">
              {row.distanceKm !== null && <span className="text-link">{t('salon.kmAway', { km: row.distanceKm.toFixed(1) })}</span>}
              {row.distanceKm !== null && open && ' · '}
              {open && <span className={s.openNow ? 'text-good' : 'text-muted'}>{open}</span>}
            </span>
          )}
        </span>
      </Link>
      <button type="button" data-heart={row.id} aria-pressed="true" aria-label={t('saved.saveNamed', { name: row.name })} onClick={onTakeOff} className="-m-1 flex h-12 w-12 shrink-0 items-center justify-center self-start text-link">
        <Heart on size={24} />
      </button>
    </li>
  )
}
