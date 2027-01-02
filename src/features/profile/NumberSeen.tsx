import { LineIcon } from '../../components/LineIcon'
import { STEP_BACK } from '../../components/movements'
import { Button, Sheet } from '../../components/ui'
import { useT } from '../../i18n'
import { useNumberSeen, useStillSeen } from '../../lib/numberSeen'
import { formatPhone } from '../../lib/phone'
import { useSession } from '../../store/session'

/**
 * After "lost phone": customers see his new number on his salon's page, and where to show another one. Over whatever screen comes next,
 * and only "Got it" ends it, or that customers no longer see it: a tap beside it, Back or closing the app doesn't.
 */
export function NumberSeen() {
  const user = useSession((s) => s.user)
  const userId = useNumberSeen((s) => s.userId)
  return user && userId === user.id ? <Told key={user.id} phone={user.phone} /> : null
}

function Told({ phone }: { phone: string | null }) {
  const t = useT()
  const done = useNumberSeen((s) => s.done)
  if (!useStillSeen()) return null
  return (
    <Sheet stepBack={STEP_BACK} open title={t('profile.numberSeenTitle')} onClose={() => {}}>
      <div className="flex flex-col gap-3">
        <p className="flex items-center gap-2 font-display text-xl font-semibold">
          <LineIcon name="phone" />
          +91 {formatPhone(phone)}
        </p>
        <p>{t('profile.numberSeenBody')}</p>
        <p>{t('profile.numberElsewhere')}</p>
        <Button onClick={done}>{t('guide.gotIt')}</Button>
      </div>
    </Sheet>
  )
}
