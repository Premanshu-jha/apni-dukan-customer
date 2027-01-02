import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { authApi } from '../../api/auth'
import { messageOf } from '../../api/errors'
import { CodeInput } from '../../components/CodeInput'
import { LOADER } from '../../components/movements'
import { Banner, Button, Page } from '../../components/ui'
import { formatPhone } from '../../lib/phone'
import { wholeDate } from '../../lib/salonCard'
import { listenForSmsCode, useSmsCode } from '../../lib/smsCode'
import { useSession } from '../../store/session'
import { useT } from '../../i18n'
import { signOutHere } from './signOut'

/** The code waits at most this long for whether the number is paused, when that couldn't be read. */
const ASKED_AGAIN_MS = 3000

/**
 * Deleting the account: a code to their own number, then the end. A pause of online booking for missed bookings stays on the number, and
 * only our team can look into a mistake while there is an account: so that is said first.
 */
export function DeleteAccount() {
  const t = useT()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const phone = useSession((s) => s.user?.phone)
  const userId = useSession((s) => s.user?.id)
  // Asked each time the screen opens, never kept. Not read: asked again before the code goes out
  const before = useQuery({ queryKey: ['before-delete', userId], queryFn: ({ signal }) => authApi.beforeDelete(signal), staleTime: 0, gcTime: 0, retry: false })
  const pausedUntil = before.data?.bookingPausedUntilDay
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // The Android app: the code from the SMS goes into the box; deleting still needs the tap. A full code typed stays
  useSmsCode(6, (sms) => setCode((typed) => (typed.length === 6 ? typed : sms)))

  async function send() {
    setBusy(true)
    setError(null)
    try {
      // (An answer that doesn't come stops nobody from deleting)
      if (!before.data) await Promise.race([before.refetch(), new Promise((r) => setTimeout(r, ASKED_AGAIN_MS))])
      await listenForSmsCode()
      await authApi.sendDeleteCode()
      setSent(true)
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    setBusy(true)
    setError(null)
    try {
      await authApi.deleteAccount(code)
      // The backend has already ended every session; just forget everything here.
      await signOutHere(qc, { skipBackend: true })
      navigate('/signin', { replace: true, state: { deleted: true } })
    } catch (e) {
      setError(messageOf(e))
      setBusy(false)
    }
  }

  return (
    <Page back="/profile" title={t('profile.deleteTitle')}>
      <Banner tone="warn">
        {t('profile.deleteWarning')}
      </Banner>
      {pausedUntil && <Banner tone="warn">{t('profile.deletePauseStays', { day: wholeDate(pausedUntil) })}</Banner>}
      {!sent ? (
        <Button variant="danger" progress={LOADER} busy={busy} onClick={send}>
          {t('profile.sendDeleteCode', { phone: formatPhone(phone) })}
        </Button>
      ) : (
        <div className="flex flex-col gap-4">
          <CodeInput id="delete-code" label={t('profile.smsCode')} value={code} onChange={setCode} />
          <Button variant="danger" progress={LOADER} busy={busy} disabled={code.length !== 6} onClick={remove}>
            {t('profile.deleteAccount')}
          </Button>
        </div>
      )}
      {error && <Banner tone="bad">{error}</Banner>}
      <Button variant="secondary" onClick={() => navigate('/profile')}>
        {t('profile.keepAccount')}
      </Button>
    </Page>
  )
}
