import { useEffect, useRef, useState } from 'react'
import { messageOf } from '../../api/errors'
import { startingPoint } from '../salon/place'
import { useSaveSalon, useSavedSalons, type SavedSalon } from '../../api/saved'
import { EmptyScreen } from '../../components/EmptyScreen'
import { LOADER } from '../../components/movements'
import { Button, ErrorState, Page } from '../../components/ui'
import { ShapesSwap } from '../../components/motion/ShapesSwap'
import { LoadingSaid } from '../../components/Shapes'
import { useT } from '../../i18n'
import { firstLetter } from '../../lib/firstLetter'
import { dateTimeIst } from '../../lib/ist'
import { useOpensAtTopUnlessBack } from '../../lib/nav'
import { useOld } from '../../lib/useOld'
import { useOnline } from '../../lib/useOnline'
import { uniqueById } from '../../api/pages'
import { useLocation as useLocationStore } from '../../store/location'
import { ReadAtNote } from '../salon/ListStates'
import { GreyCard, SalonCard } from '../salon/SalonCard'
import { Heart } from './Heart'
import { useSaveFailure } from './saving'
import { Toast } from './Toast'
import { onServerClock } from '../../lib/serverClock'

type Note = { row: SavedSalon; failed?: { text: string; retry: boolean; wanted: boolean } }

/** "Saved salons": the last saved first. The heart takes one off; Undo puts it back in its place. */
export function SavedSalons() {
  const t = useT()
  useOpensAtTopUnlessBack()
  const chosen = useLocationStore((s) => s.chosen)
  const here = useLocationStore((s) => s.place)
  // From the same point as the city's list: the same distances, and a few steps don't read it again
  const at = chosen ?? here
  const saved = useSavedSalons({ point: at && startingPoint(at), screen: true })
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
  const readAt = saved.data?.pages[0]?.readAt ?? onServerClock(saved.dataUpdatedAt)
  const online = useOnline()
  // As on Home: left open for a while, the list says from when it is
  const old = useOld(saved.data ? readAt : null)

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
      <ShapesSwap grow loading={saved.isPending} shapes={<SavedShapes />} className="flex flex-1 flex-col gap-4">
      {saved.isPending ? null : saved.isError && !saved.data ? (
        <ErrorState message={messageOf(saved.error)} onRetry={() => saved.refetch()} />
      ) : shown.length === 0 && total === 0 ? (
        <EmptyScreen picture={<Heart size={46} />} title={t('saved.emptyTitle')} body={t('saved.emptyBody')} to="/" action={t('saved.seeNearby')} />
      ) : (
        <>
          {shown.length > 0 && (
            <ReadAtNote readAt={readAt} online={online} old={old && !saved.isFetching} onRefresh={() => void saved.refetch()} />
          )}
          {online && saved.isRefetchError && <p role="alert" className="text-sm text-bad">{messageOf(saved.error)}</p>}
          <ul ref={list} className="flex flex-col gap-3">
            {shown.map((x) => (
              <SavedCard key={x.id} row={x} readAt={readAt} onTakeOff={() => change(x, false)} />
            ))}
          </ul>
          {saved.isFetchNextPageError && <p role="alert" className="text-sm text-bad">{messageOf(saved.error)}</p>}
          {saved.hasNextPage && (
            <Button variant="secondary" progress={LOADER} busy={saved.isFetchingNextPage} onClick={() => void saved.fetchNextPage()}>
              {t('saved.showMore')}
            </Button>
          )}
          <p className="text-sm text-muted">{t('saved.privacyNote')}</p>
        </>
      )}
      </ShapesSwap>
      {footer}
    </Page>
  )
}

function SavedShapes() {
  return (
    <>
      <LoadingSaid />
      <div className="flex flex-col gap-3">
        {[0, 1, 2].map((i) => (
          <GreyCard key={i} />
        ))}
      </div>
    </>
  )
}

function SavedCard({ row, readAt, onTakeOff }: { row: SavedSalon; readAt: number; onTakeOff: () => void }) {
  const t = useT()
  const s = row.card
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
  // One that takes no bookings now says so in place of its next free time; its page still opens
  const noBooking =
    row.state === 'PAUSED' && row.pausedUntil ? t('salon.pausedUntil', { time: dateTimeIst(row.pausedUntil) }) : row.state === 'BOOKABLE' ? null : t('salon.notTakingOnline')
  return (
    <li>
      <SalonCard
        salon={s}
        readAt={readAt}
        km={row.distanceKm}
        noBooking={noBooking}
        onPhoto={
          <button type="button" data-heart={row.id} aria-pressed="true" aria-label={t('saved.saveNamed', { name: row.name })} onClick={onTakeOff} className="flex h-12 w-12 items-center justify-center rounded-full bg-scrim/85 text-link">
            <Heart on size={24} />
          </button>
        }
      />
    </li>
  )
}
