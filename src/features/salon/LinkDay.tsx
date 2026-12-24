import { Link } from 'react-router'
import { useSlots } from '../../api/salons'
import type { DayLoad, SalonDetails } from '../../api/types'
import { Button } from '../../components/ui'
import { useT } from '../../i18n'
import { addDays, dayLabel, longDay, timeIst, todayIst } from '../../lib/ist'
import { ratingText } from '../../lib/salonCard'
import { SalonPhoto } from './SalonList'

/** The salon, on top of Pick a time when a link brought them there: a tap shows its page. */
export function LinkSalonCard({ salon }: { salon: SalonDetails }) {
  return (
    <Link to={`/salons/${salon.id}`} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-2">
      <SalonPhoto url={salon.photoUrl} name={salon.name} />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold break-words">{salon.name}</span>
        <span className="block text-sm text-muted break-words">
          {salon.rating && <span className="font-semibold text-accent">{ratingText(salon.rating)}</span>}
          {salon.rating && ' · '}
          {salon.area}
        </span>
      </span>
      <span aria-hidden className="pr-1 text-xl text-muted">›</span>
    </Link>
  )
}

export type Blocked = { kind: 'paused'; until: string } | { kind: 'closed' } | { kind: 'full' }

/** The first day with free times other than this one, and its first time. */
export function useFirstFree(salonId: string, serviceIds: string[], date: string, days: DayLoad[] | undefined, wanted: boolean) {
  const day = days?.find((d) => d.date !== date && (d.level === 'MANY' || d.level === 'FILLING'))?.date
  const slots = useSlots(salonId, wanted && day ? serviceIds : [], day ?? date)
  const start = day ? slots.data?.starts[0] : undefined
  return wanted && day && start ? { day, at: start.startAt } : null
}

/** Why the day the link named has nothing to book, and when the first free time is. */
export function BlockedDay({ blocked, date, services, first }: {
  blocked: Blocked
  date: string
  services: string
  first: { day: string; at: string } | null
}) {
  const t = useT()
  const day = longDay(date)
  if (blocked.kind === 'paused') {
    const on = todayIst(new Date(blocked.until))
    const until = on === todayIst() ? timeIst(blocked.until) : `${dayLabel(on)}, ${timeIst(blocked.until)}`
    return (
      <Said title={t('salon.linkPaused', { time: until })}>
        <p>{t('salon.linkPausedBody')}</p>
      </Said>
    )
  }
  return (
    <Said title={blocked.kind === 'closed' ? t('salon.linkClosed', { day }) : t('salon.linkNoTimes', { services, day })}>
      {first && (
        <p>
          {first.day === todayIst()
            ? t('salon.linkFirstToday', { time: timeIst(first.at) })
            : first.day === addDays(todayIst(), 1)
              ? t('salon.linkFirstTomorrow', { time: timeIst(first.at) })
              : t('salon.linkFirstOn', { day: longDay(first.day), time: timeIst(first.at) })}
        </p>
      )}
    </Said>
  )
}

function Said({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div role="status" className="flex flex-col items-center gap-2 py-4 text-center">
      <p className="font-display text-lg leading-snug font-semibold">{title}</p>
      <div className="max-w-xs text-muted">{children}</div>
    </div>
  )
}

/** The footer's one button when the named day has nothing to book. */
export function SeeFree({ first, onPick }: { first: { day: string }; onPick: (day: string) => void }) {
  const t = useT()
  return (
    <Button className="w-full" onClick={() => onPick(first.day)}>
      {first.day === todayIst()
        ? t('salon.linkSeeToday')
        : first.day === addDays(todayIst(), 1)
          ? t('salon.linkSeeTomorrow')
          : t('salon.linkSeeOn', { day: dayLabel(first.day) })}
    </Button>
  )
}
