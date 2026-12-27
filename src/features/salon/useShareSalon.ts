import { useState } from 'react'
import { useT } from '../../i18n'
import { salonLink, shareText } from '../../lib/shareLink'

/** Sharing a salon's page: 'copied' where the browser has no share menu, 'failed' when it couldn't; both go after 3 seconds. */
export function useShareSalon(salon: { id: string; name: string }) {
  const t = useT()
  const [shared, setShared] = useState<'copied' | 'failed' | null>(null)
  const share = async () => {
    const came = await shareText(salon.name, t('page.shareText', { salon: salon.name, link: salonLink(salon.id) }))
    setShared(came === 'done' ? null : came)
    if (came !== 'done') window.setTimeout(() => setShared(null), 3000)
  }
  return { shared, share: () => void share() }
}
