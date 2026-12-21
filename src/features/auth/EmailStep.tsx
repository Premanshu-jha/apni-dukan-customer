import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { authApi } from '../../api/auth'
import { messageOf } from '../../api/errors'
import { LineIcon } from '../../components/LineIcon'
import { CodeInput } from '../../components/CodeInput'
import { Banner, Button, Field, Page } from '../../components/ui'
import { looksLikeEmail } from '../../lib/phone'
import { useT } from '../../i18n'
import { useSession } from '../../store/session'
import { SUPPORT_EMAIL } from '../../lib/config'
import { CallUs } from '../help/CallUs'
import { GoogleChoice, type GoogleProblem } from './GoogleChoice'
import { signOutHere } from '../profile/signOut'
import { emailReason, forgetAfterEmail, takeAfterEmail } from './flow'

/**
 * /verify-email: an email we can reach, for support replies and for getting the account back if the phone is lost.
 * Not part of sign-up any more: Home's banner opens it, and so does the first thing the person does that needs it
 * (booking, saving a place, changing the profile, asking for help). Once verified it goes on to where they were
 * going (the booking they started, still filled in); Back leaves it for later.
 */
export function EmailStep() {
  const t = useT()
  const navigate = useNavigate()
  // Nothing in this app to go back to (opened from a link, a reload, the installed app's start): Back goes Home
  const first = ((window.history.state as { idx?: number } | null)?.idx ?? 0) === 0
  const userId = useSession((s) => s.user?.id)
  const setUser = useSession((s) => s.setUser)
  const current = useSession((s) => s.user?.email) ?? ''
  const [email, setEmail] = useState(current)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [wait, setWait] = useState(0)
  // Continue with Google: what happened, and whether its work is going on (the typed email and code stay either way)
  const [googleProblem, setGoogleProblem] = useState<GoogleProblem | null>(null)
  const [googleOn, setGoogleOn] = useState(false)
  const qc = useQueryClient()
  // Sent here by Pick a time / Confirm, Write to us or Edit name: say why, and that it carries on after
  const [reason] = useState(() => emailReason(userId))

  useEffect(() => {
    if (wait <= 0) return
    const timer = setTimeout(() => setWait((w) => w - 1), 1000)
    return () => clearTimeout(timer)
  }, [wait])

  async function send(e?: React.FormEvent) {
    e?.preventDefault()
    if (busy) return
    const address = email.trim()
    if (!looksLikeEmail(address)) {
      setError(t('auth.emailInvalid'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      await authApi.sendEmailCode(address)
      setSentTo(address)
      setCode('')
      setWait(30)
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  async function verify(value: string) {
    if (!sentTo || value.length !== 6 || busy) return
    setBusy(true)
    setError(null)
    try {
      const user = await authApi.verifyEmail(sentTo, value)
      setUser(user)
      navigate(takeAfterEmail(userId), { replace: true, state: { emailVerified: true } })
    } catch (err) {
      setError(messageOf(err))
      setCode('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Page title={t('auth.emailTitle')} back={first ? '/' : true} onBack={forgetAfterEmail}>
      {reason === 'booking' ? (
        <Banner tone="info">
          <span className="font-semibold">{t('auth.emailForBookingLead')}</span> {t('auth.emailForBookingBody')}
        </Banner>
      ) : reason === 'name' ? (
        <Banner tone="info">
          <span className="font-semibold">{t('auth.emailForNameLead')}</span>{' '}
          {t('auth.emailComesBack')}
        </Banner>
      ) : (
        <p className="text-muted">
          {t('auth.emailIntro')}
        </p>
      )}
      {!sentTo && googleProblem && (
        <GoogleNote
          problem={googleProblem}
          onGetBack={async () => {
            // The address is another account's: this phone's own session ends, and the way back to that account opens
            await signOutHere(qc, { everywhere: false }).catch(() => {})
            navigate('/signin/recover', { replace: true })
          }}
        />
      )}
      {!sentTo && (
        <GoogleChoice
          onDone={(user) => {
            setUser(user)
            navigate(takeAfterEmail(userId), { replace: true, state: { emailVerified: true, googleEmail: user.email } })
          }}
          onProblem={setGoogleProblem}
          onShown={setGoogleOn}
        />
      )}
      {!sentTo && googleOn && (
        <p className="flex items-center gap-3 text-sm text-muted">
          <span className="h-px flex-1 bg-line" />
          {t('google.or')}
          <span className="h-px flex-1 bg-line" />
        </p>
      )}
      {!sentTo ? (
        <form onSubmit={send} className="flex flex-col gap-4" noValidate>
          <Field
            id="email"
            label={t('auth.emailLabel')}
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder={t('auth.emailPlaceholder')}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          {error && <Banner tone="bad">{error}</Banner>}
          <Button type="submit" busy={busy} disabled={!looksLikeEmail(email)}>
            {t('auth.sendCode')}
          </Button>
        </form>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-muted">
            {t('auth.emailSentBefore')}
            <span className="text-ink [overflow-wrap:anywhere]">{sentTo}</span>
            {t('auth.emailSentAfter')}
          </p>
          <CodeInput
            id="email-code"
            label={t('auth.codeLabel')}
            value={code}
            onChange={(v) => {
              setCode(v)
              if (v.length === 6) void verify(v)
            }}
          />
          {error && <Banner tone="bad">{error}</Banner>}
          <Button busy={busy} disabled={code.length !== 6} onClick={() => verify(code)}>
            {t('auth.verify')}
          </Button>
          <div className="flex justify-between">
            <Button variant="ghost" onClick={() => send()} disabled={busy || wait > 0}>
              {wait > 0 ? t('auth.emailSendAgainIn', { seconds: wait }) : t('auth.emailSendAgain')}
            </Button>
            <Button variant="ghost" onClick={() => setSentTo(null)}>
              {t('auth.emailChange')}
            </Button>
          </div>
          <p className="text-center text-sm text-muted">
            {t('auth.emailNoCode')}{' '}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="text-link underline [overflow-wrap:anywhere]">
              {SUPPORT_EMAIL}
            </a>
          </p>
        </div>
      )}
      {!sentTo && googleOn && (
        <div className="flex items-start gap-3">
          <span className="mt-0.5 text-link">
            <LineIcon name="lock" size={22} />
          </span>
          <div className="min-w-0">
            <p className="font-semibold">{t('google.why')}</p>
            <p className="text-sm text-muted">{t('google.whyBody')}</p>
            <p className="mt-1 text-sm text-muted">{t('google.stays')}</p>
          </div>
        </div>
      )}
      {/* Stuck here (no code, no email app): a person, without an email */}
      <p className="pt-2 text-sm text-muted">{t('auth.emailStuck')}</p>
      <CallUs about={t('guide.aboutVerifyEmail')} />
    </Page>
  )
}

/** What happened with Google, above the two ways (google.json): a calm line for a closed window, a warning for the rest. */
function GoogleNote({ problem, onGetBack }: { problem: GoogleProblem; onGetBack: () => void }) {
  const t = useT()
  if (problem.kind === 'closed') return <Banner tone="info">{t('google.closed')}</Banner>
  if (problem.kind === 'failed') return <Banner tone="warn">{t('google.failed')}</Banner>
  if (problem.kind === 'notProven') return <Banner tone="info">{t('google.notProven')}</Banner>
  if (problem.kind === 'taken') {
    return (
      <div className="flex flex-col gap-2">
        <Banner tone="warn">
          <p className="font-semibold [overflow-wrap:anywhere]">{t('google.taken', { email: problem.email })}</p>
          <p className="text-muted">{t('google.takenDo')}</p>
        </Banner>
        <Button variant="ghost" onClick={onGetBack}>
          <span className="underline">{t('google.getBack')}</span>
        </Button>
      </div>
    )
  }
  return <Banner tone="bad">{messageOf((problem as { error: unknown }).error)}</Banner>
}
