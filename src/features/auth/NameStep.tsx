import { useState } from 'react'
import { useNavigate } from 'react-router'
import { authApi } from '../../api/auth'
import { fieldError, messageOf } from '../../api/errors'
import { LOADER } from '../../components/movements'
import { Banner, Button, Field, Page } from '../../components/ui'
import { useT } from '../../i18n'
import { useSession } from '../../store/session'
import { nextAfterSignIn } from './flow'

/** Sign-up step 3, asked last: the name salons will see on the booking. */
export function NameStep() {
  const t = useT()
  const navigate = useNavigate()
  const setUser = useSession((s) => s.setUser)
  const [name, setName] = useState(useSession.getState().user?.name ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const trimmed = name.trim()
  const valid = trimmed.length >= 2 && trimmed.length <= 60

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!valid) return
    setBusy(true)
    setError(null)
    try {
      const user = await authApi.rename(trimmed)
      setUser(user)
      navigate(nextAfterSignIn(user), { replace: true })
    } catch (err) {
      setError(fieldError(err, 'name') ?? messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Page title={t('auth.nameTitle')}>
      <p className="text-muted">{t('auth.nameIntro')}</p>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field
          id="name"
          label={t('auth.nameLabel')}
          autoComplete="name"
          placeholder={t('auth.namePlaceholder')}
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
          hint={t('auth.nameHint')}
        />
        {error && <Banner tone="bad">{error}</Banner>}
        <Button type="submit" progress={LOADER} busy={busy} disabled={!valid}>
          {t('common.done')}
        </Button>
      </form>
    </Page>
  )
}
