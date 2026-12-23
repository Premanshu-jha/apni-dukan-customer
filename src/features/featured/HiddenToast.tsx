import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { featuredApi, featuredKeys } from '../../api/featured'
import { messageOf } from '../../api/errors'
import { useT } from '../../i18n'
import { Toast } from '../saved/Toast'
import { useHiddenAds } from './hidden'

/** "You won't see ads from {salon} again." with Undo, above the tabs, until Undo or leaving the screen. */
export function HiddenToast() {
  const t = useT()
  const qc = useQueryClient()
  const { undo, name, show, done } = useHiddenAds()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => () => done(), [done])

  async function bringBack(salonId: string) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await featuredApi.unhide(salonId)
      show(salonId)
      await qc.invalidateQueries({ queryKey: featuredKeys.all })
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-20 mx-auto max-w-lg px-4">
      <div className="pointer-events-auto">
        <Toast
          className="shadow-lg"
          text={undo ? (error ?? t('featured.hidden', { salon: name })) : null}
          act={t('cards.undo')}
          onAct={() => undo && void bringBack(undo)}
        />
      </div>
    </div>
  )
}
