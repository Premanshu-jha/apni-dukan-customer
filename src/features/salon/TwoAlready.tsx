import { Link } from 'react-router'
import { Banner } from '../../components/ui'
import { useT } from '../../i18n'

/** As many upcoming bookings as allowed: said before anything is picked, with the way to them. */
export function TwoAlready() {
  const t = useT()
  return (
    <Banner tone="warn">
      {t('error.TOO_MANY_BOOKINGS')}{' '}
      <Link to="/bookings" className="inline-flex min-h-11 items-center font-semibold underline">
        {t('salon.seeMyBookings')}
      </Link>
    </Banner>
  )
}
