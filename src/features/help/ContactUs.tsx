import { Link } from 'react-router'
import { TEXT_LINK } from '../../components/look'
import { useT } from '../../i18n'
import { BUSINESS } from '../../lib/business'

/** "Contact us": the page with our number and email, for someone who can't sign in or is stuck before they could. Back returns. */
export function ContactUs({ className = '' }: { className?: string }) {
  const t = useT()
  return (
    <Link to="/contact" className={`${TEXT_LINK} self-start ${className}`}>
      {t('legal.contactUs')}
    </Link>
  )
}

/** Our number and email to read, where no link can be trusted to work (the crash screen, the update screens). Never links. */
export function ContactLines() {
  const t = useT()
  return (
    <div className="flex w-full flex-col items-center gap-1.5 text-center">
      <p className="text-xl font-semibold tracking-wide whitespace-nowrap select-all">{BUSINESS.phone}</p>
      <p className="-mt-1 text-sm text-muted">{t('legal.hours')}</p>
      <p className="break-all select-all">{BUSINESS.email}</p>
    </div>
  )
}
