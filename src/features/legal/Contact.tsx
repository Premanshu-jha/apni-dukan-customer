import { Link } from 'react-router'
import { LineIcon } from '../../components/LineIcon'
import { TEXT_LINK, useCopy } from '../../components/look'
import { spaceBefore, useT } from '../../i18n'
import { BUSINESS } from '../../lib/business'
import { useSession } from '../../store/session'
import { chatLink } from '../help/helpLink'
import { LegalPage, Section } from './LegalPage'

/**
 * How to reach Clozest, open to everyone: the number, the email and who we are (also the grievance contact under the privacy
 * policy), as plain text with Copy: nothing here calls or opens another app. The words are in the reader's language; the
 * email, phone and address are data, the same in every language.
 */
export function Contact() {
  const t = useT()
  const signedIn = useSession((s) => s.status === 'signedIn')
  const list = 'rounded-2xl border border-line bg-surface px-4 py-1'
  return (
    <LegalPage path="/contact" title={t('legal.contactTitle')}>
      {signedIn ? (
        // The link on its own line: 48 px high inside the sentence, it would push the lines apart
        <div className="flex flex-col items-start">
          <p>{t('legal.contactSignedIn')}</p>
          <Link to={chatLink()} className={TEXT_LINK}>
            {t('page.tellUsChat')}
          </Link>
        </div>
      ) : (
        <p>{t('legal.contactNoSignIn')}</p>
      )}
      <dl className={list}>
        <Row label={t('legal.contactCare')} value={BUSINESS.phone} copy under={t('legal.hours')} />
        <Row label={t('legal.contactEmail')} value={BUSINESS.email} copy />
      </dl>
      <dl className={list}>
        <Row label={t('legal.contactCompany')} value={BUSINESS.operator} />
        <Row label={t('legal.contactAddress')} value={BUSINESS.address} copy />
        <Row label={t('legal.contactWebsite')} value={new URL(BUSINESS.website).host} />
        <Row label={t('legal.contactCin')} value={BUSINESS.cin} />
        <Row label={t('legal.contactRegisteredOffice')} value={BUSINESS.registeredOffice} />
      </dl>

      <Section title={t('legal.contactGrievanceTitle')}>
        <p>
          {t('legal.contactGrievanceBefore')}{' '}
          <Link to="/privacy" className="text-link underline">
            {t('legal.contactGrievanceLink')}
          </Link>
          {spaceBefore(t('legal.contactGrievanceMiddle', { officer: BUSINESS.grievanceOfficer }))}
          {t('legal.contactGrievanceMiddle', { officer: BUSINESS.grievanceOfficer })}{' '}
          <span className="text-ink select-all [overflow-wrap:anywhere]">{BUSINESS.email}</span>
          {spaceBefore(t('legal.contactGrievanceOr'))}
          {t('legal.contactGrievanceOr')} <span className="whitespace-nowrap text-ink select-all">{BUSINESS.phone}</span>
          {spaceBefore(t('legal.contactGrievanceAfter'))}
          {t('legal.contactGrievanceAfter')}
        </p>
        <p className="mt-2">{t('legal.contactGrievanceTimes')}</p>
      </Section>
    </LegalPage>
  )
}

function Row({ label, value, copy = false, under }: { label: string; value: string; copy?: boolean; under?: string }) {
  return (
    <div className="flex items-center gap-3 border-b border-line py-2.5 last:border-0">
      <div className="min-w-0 flex-1">
        <dt className="text-sm text-muted">{label}</dt>
        <dd className="text-ink select-all [overflow-wrap:anywhere]">{value}</dd>
        {under && <dd className="text-sm text-muted">{under}</dd>}
      </div>
      {copy && <Copy label={label} value={value} />}
    </div>
  )
}

function Copy({ label, value }: { label: string; value: string }) {
  const t = useT()
  const { copied, copy } = useCopy(value)
  return (
    <button type="button" aria-label={copied === 'yes' ? t('legal.copied') : `${t('legal.copy')}: ${label}`} onClick={copy} className="inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-link">
      <LineIcon name={copied === 'yes' ? 'check' : 'copy'} size={20} />
      <span aria-live="polite">{t(copied === 'yes' ? 'legal.copied' : 'legal.copy')}</span>
    </button>
  )
}
