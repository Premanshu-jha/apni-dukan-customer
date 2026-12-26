import { useDirectionsYes, useSetDirectionsYes } from '../../api/directions'
import { messageOf } from '../../api/errors'
import { Banner, Card, Switch } from '../../components/ui'
import { useT } from '../../i18n'
import { GOOGLE_MAPS_KEY } from '../../lib/config'
import { useSession } from '../../store/session'
import { markGuideDone } from '../guide/once'

/** The yes to Google for "Directions", taken back (or given) at any time. Nothing where there is no Google map at all. */
export function DirectionsSwitch() {
  const t = useT()
  const user = useSession((s) => s.user?.id)
  const yes = useDirectionsYes(GOOGLE_MAPS_KEY !== '')
  const set = useSetDirectionsYes()
  if (!GOOGLE_MAPS_KEY) return null
  // Not read: neither on nor off is claimed
  const unknown = !yes.data
  return (
    <Card id="directions" className="flex scroll-mt-20 flex-col gap-3">
      <Switch
        label={t('way.switch')}
        hint={t('way.switchHint')}
        on={yes.data?.allowed ?? false}
        busy={set.isPending}
        disabled={unknown}
        onChange={(on) => {
          // Switched off here is a "no": Directions doesn't ask again by itself
          if (!on) markGuideDone(user, 'addressOnly')
          set.mutate(on)
        }}
      />
      {(set.isError || (yes.isError && unknown)) && <Banner tone="bad">{messageOf(set.error ?? yes.error)}</Banner>}
      {yes.isError && unknown && (
        <button type="button" className="min-h-11 self-start text-sm text-link underline" onClick={() => void yes.refetch()}>
          {t('common.retry')}
        </button>
      )}
    </Card>
  )
}
