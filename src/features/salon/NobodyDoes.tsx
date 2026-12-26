import { Link } from 'react-router'
import { TEXT_LINK } from '../../components/look'
import { EmptyState } from '../../components/ui'
import { useT } from '../../i18n'

/** Nobody at the salon does these services (all together): said, with where to go from here. */
export function NobodyDoes({ salonId, services, moving }: { salonId: string; /** How many are asked for */ services: number; moving?: string }) {
  const t = useT()
  const one = services === 1
  return (
    <EmptyState
      title={t(one ? 'salon.nobodyTitle' : 'salon.noBarberTitle')}
      body={t(moving ? (one ? 'salon.nobodyMoveBody' : 'salon.noBarberMoveBody') : one ? 'salon.nobodyBody' : 'salon.noBarberBody')}
      action={
        <span className="flex flex-col items-center">
          {/* Services can't change on a move: the way out is the booking itself (keep it, or cancel it there) */}
          <Link to={moving ? `/bookings/${moving}` : `/salons/${salonId}`} className={TEXT_LINK}>
            {t(moving ? 'salon.backToBooking' : 'salon.changeServices')}
          </Link>
          {one && (
            <Link to="/" className={TEXT_LINK}>
              {t('salon.findAnotherSalon')}
            </Link>
          )}
        </span>
      }
    />
  )
}
