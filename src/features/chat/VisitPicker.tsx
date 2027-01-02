import { useState } from 'react'
import { messageOf } from '../../api/errors'
import { usePastBookings, useUpcomingBookings } from '../../api/bookings'
import type { Booking } from '../../api/types'
import { LineIcon } from '../../components/LineIcon'
import { LOADER, STEP_BACK } from '../../components/movements'
import { Button, ErrorState, Loading, Sheet } from '../../components/ui'
import { useT } from '../../i18n'
import { dateTimeIst } from '../../lib/ist'
import { serviceName } from '../../lib/serviceName'
import { StatusPill } from '../bookings/StatusPill'

/** Past visits shown before "Show older visits". */
const FIRST = 5

/** Whether this person has any booking at all; null until that is known. */
export function useHasVisits(): boolean | null {
  const upcoming = useUpcomingBookings({ staleTime: 30_000 })
  const past = usePastBookings()
  if (upcoming.data?.length || past.data?.pages[0]?.length) return true
  return upcoming.data && past.data ? false : null
}

/** "Which visit?": the ones to come first, then the latest, older ones on a tap, or "It's not about a visit". */
export function VisitPicker({ open, onPick, onNone, onClose }: {
  open: boolean
  onPick: (b: Booking) => void
  onNone: () => void
  onClose: () => void
}) {
  const t = useT()
  return (
    <Sheet stepBack={STEP_BACK} open={open} title={t('chat.whichVisit')} onClose={onClose}>
      <p className="-mt-2 mb-3 text-muted">{t('chat.whichVisitHint')}</p>
      <Visits onPick={onPick} />
      <div className="mt-3 flex flex-col gap-2">
        <button type="button" onClick={onNone} className="min-h-12 text-center font-semibold text-link underline underline-offset-4">
          {t('chat.notAVisit')}
        </button>
        <Button variant="secondary" onClick={onClose}>
          {t('common.cancel')}
        </Button>
      </div>
    </Sheet>
  )
}

function Visits({ onPick }: { onPick: (b: Booking) => void }) {
  const t = useT()
  const upcoming = useUpcomingBookings({ staleTime: 30_000 })
  const past = usePastBookings()
  const [all, setAll] = useState(false)
  if (upcoming.isPending || past.isPending) return <Loading />
  const before = past.data?.pages.flat() ?? []
  const shown = [...(upcoming.data ?? []), ...(all ? before : before.slice(0, FIRST))]
  if (shown.length === 0) {
    const error = past.error ?? upcoming.error
    return (
      <ErrorState
        message={error ? messageOf(error) : t('error.NETWORK')}
        onRetry={() => {
          void upcoming.refetch()
          void past.refetch()
        }}
      />
    )
  }
  const more = (!all && before.length > FIRST) || past.hasNextPage
  return (
    <div className="flex max-h-[46dvh] flex-col gap-2 overflow-y-auto">
      {shown.map((b) => (
        <button key={b.id} type="button" onClick={() => onPick(b)} className="flex min-h-20 shrink-0 items-center gap-3 rounded-2xl border border-line bg-bg p-3 text-left">
          <SalonThumb url={b.salonPhotoUrl} />
          <span className="flex min-w-0 flex-1 flex-col break-words">
            <span className="font-semibold">{b.salonName}</span>
            <span className="text-sm text-muted">{dateTimeIst(b.startsAt)}</span>
            <span className="text-sm text-muted">{b.services.map((s) => serviceName(s.name)).join(', ')}</span>
            {b.status !== 'COMPLETED' && (
              <span className="mt-1">
                <StatusPill booking={b} />
              </span>
            )}
          </span>
          <span aria-hidden className="text-xl text-muted">›</span>
        </button>
      ))}
      {past.isFetchNextPageError && <p role="alert" className="text-sm text-bad">{messageOf(past.error)}</p>}
      {more && (
        <Button
          variant="secondary"
          className="shrink-0"
          progress={LOADER} busy={past.isFetchingNextPage}
          onClick={() => {
            if (all) void past.fetchNextPage()
            else setAll(true)
          }}
        >
          {t('chat.olderVisits')}
        </Button>
      )}
    </div>
  )
}

/** The salon's photo, small; none: the scissors. */
export function SalonThumb({ url }: { url: string | null | undefined }) {
  const [failed, setFailed] = useState(false)
  return (
    <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-brand/15 text-link">
      {url && !failed ? <img src={url} alt="" onError={() => setFailed(true)} className="h-full w-full object-cover" /> : <LineIcon name="salon" size={24} />}
    </span>
  )
}
