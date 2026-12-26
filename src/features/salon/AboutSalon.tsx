import { Link } from 'react-router'
import { TEXT_LINK } from '../../components/look'
import { useT } from '../../i18n'
import { registrationLine } from '../../lib/registrationLine'
import { chatLink } from '../help/helpLink'

/**
 * The end of a salon's page (Consumer Protection (E-Commerce) Rules): where to complain, how the list is ordered, and
 * the salon's business registration, as the owner gave it (the page's last line).
 */
export function AboutSalon({ name, registration }: { name: string; registration?: { paper: string; number?: string | null } }) {
  const t = useT()
  return (
    <section aria-labelledby="about-salon-title" className="flex flex-col gap-1 border-t border-line pt-4 text-sm">
      <h2 id="about-salon-title" className="text-base font-semibold">
        {t('salon.complaintTitle')}
      </h2>
      <p className="flex flex-wrap gap-x-6">
        <Link to={chatLink({ topic: 'SALON_PROBLEM', text: `${t('guide.aboutSalon', { name })}\n` })} className={TEXT_LINK}>
          {t('page.tellUsChat')}
        </Link>
        <Link to="/contact" className={TEXT_LINK}>
          {t('page.contact')}
        </Link>
      </p>
      <p className="text-muted">{t('salon.listOrder')}</p>
      <p className="mt-1 break-words text-muted">{registrationLine(registration)}</p>
    </section>
  )
}
