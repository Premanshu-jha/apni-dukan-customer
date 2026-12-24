import { useT } from '../../i18n'
import { BUSINESS, CALL_LINK } from '../../lib/business'
import { registrationLine } from '../../lib/registrationLine'

/**
 * The end of a salon's page (Consumer Protection (E-Commerce) Rules): where to complain, how the list is ordered, and
 * the salon's business registration, as the owner gave it (the page's last line).
 */
export function AboutSalon({ registration }: { registration?: { paper: string; number?: string | null } }) {
  const t = useT()
  return (
    <section aria-labelledby="about-salon-title" className="flex flex-col gap-2 border-t border-line pt-4 text-sm">
      <h2 id="about-salon-title" className="font-semibold">
        {t('salon.complaintTitle')}
      </h2>
      <p className="flex flex-wrap items-center gap-x-3 text-muted">
        <span>{BUSINESS.brand}:</span>
        <a href={CALL_LINK} className="inline-flex min-h-11 items-center text-link underline">
          {BUSINESS.phone}
        </a>
        <a href={`mailto:${BUSINESS.email}`} className="inline-flex min-h-11 items-center break-all text-link underline">
          {BUSINESS.email}
        </a>
      </p>
      <p className="text-muted">
        {t('salon.listOrder')} {t('featured.separate')}
      </p>
      <p className="text-muted break-words">{registrationLine(registration)}</p>
    </section>
  )
}
