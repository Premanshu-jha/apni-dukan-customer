import { useState } from 'react'
import { Link } from 'react-router'
import { LineIcon } from '../../components/LineIcon'
import { TEXT_LINK } from '../../components/look'
import { STEP_BACK } from '../../components/movements'
import { Button, Sheet } from '../../components/ui'
import { useT } from '../../i18n'
import { chatLink } from '../help/helpLink'

/** "Women staff ›" on a salon's page, only when the salon told us (never "no women"): what it means, and a way to say it is wrong. */
export function WomenStaff({ salon }: { salon: string }) {
  const t = useT()
  const [telling, setTelling] = useState(false)
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => setTelling(true)} className="-my-3 inline-flex min-h-12 items-center gap-1.5 self-start text-[0.9375rem] font-semibold text-link">
        <LineIcon name="check" size={18} />
        <span className="pillword font-semibold">{t('page.womenStaff')}</span>
        <span aria-hidden>›</span>
      </button>
      <Sheet stepBack={STEP_BACK} open={telling} title={t('page.womenStaff')} onClose={() => setTelling(false)}>
        <div className="flex flex-col gap-4">
          <p>{t('look.womenStaffMeans')}</p>
          <Link to={chatLink({ topic: 'SALON_PROBLEM', text: t('page.womenWrongText', { salon }) })} className={`${TEXT_LINK} self-start`}>
            {t('page.isWrong')}
          </Link>
          <Button variant="secondary" onClick={() => setTelling(false)}>
            {t('common.close')}
          </Button>
        </div>
      </Sheet>
    </>
  )
}
