import { useState } from 'react'
import { useNavigate } from 'react-router'
import { authApi } from '../../api/auth'
import { isApiError, messageOf } from '../../api/errors'
import { CodeInput } from '../../components/CodeInput'
import { Turnstile } from '../../components/Turnstile'
import { TURNSTILE_SITE_KEY } from '../../lib/config'
import { LOADER } from '../../components/movements'
import { Banner, Button, Field, Page } from '../../components/ui'
import { formatPhone, looksLikeEmail, normalizePhone } from '../../lib/phone'
import { listenForSmsCode, useSmsCode } from '../../lib/smsCode'
import { keepShownLanguage, useT } from '../../i18n'
import { ContactUs } from '../help/ContactUs'
import { useNumberSeen } from '../../lib/numberSeen'
import { useSession } from '../../store/session'
import { nextAfterSignIn } from './flow'

/**
 * Lost the old phone number: prove the account's email, prove the new number, and the account moves to it.
 * The backend sends one code to the email and one by SMS to the new number.
 */
export function RecoverStep() {
  const t = useT()
  const navigate = useNavigate()
  const signIn = useSession((s) => s.signIn)
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [captcha, setCaptcha] = useState<string | null>(null)
  const [resetKey, setResetKey] = useState(0)
  const [started, setStarted] = useState<{ email: string; phone: string } | null>(null)
  const [emailCode, setEmailCode] = useState('')
  const [phoneCode, setPhoneCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const newPhone = normalizePhone(phone)
  const canStart = looksLikeEmail(email) && Boolean(newPhone) && (!TURNSTILE_SITE_KEY || Boolean(captcha))

  // The Android app: the SMS code from the SMS (when the new number's SIM is in this phone); a full code typed stays
  useSmsCode(6, (sms) => setPhoneCode((typed) => (typed.length === 6 ? typed : sms)))

  async function start(e: React.FormEvent) {
    e.preventDefault()
    if (!canStart || !newPhone) return
    setBusy(true)
    setError(null)
    try {
      await listenForSmsCode()
      await authApi.startRecovery(email.trim(), newPhone, captcha)
      setStarted({ email: email.trim(), phone: newPhone })
    } catch (err) {
      setError(messageOf(err))
      if (TURNSTILE_SITE_KEY || isApiError(err, 'CAPTCHA_FAILED') || isApiError(err, 'CAPTCHA_REQUIRED')) setResetKey((k) => k + 1)
    } finally {
      setBusy(false)
    }
  }

  async function complete() {
    if (!started) return
    setBusy(true)
    setError(null)
    try {
      const tokens = await authApi.completeRecovery(started.email, emailCode, started.phone, phoneCode)
      // Signing in with the language on screen keeps it (as on the phone-number screen)
      keepShownLanguage()
      signIn(tokens)
      // Not before the codes: he isn't signed in then, and it would tell a stranger whose number it is
      if (tokens.user.customersSeePhone) useNumberSeen.getState().tell(tokens.user.id)
      navigate(nextAfterSignIn(tokens.user), { replace: true })
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Page title={t('auth.recoverTitle')} back="/signin" backFixed>
      {!started ? (
        <form onSubmit={start} className="flex flex-col gap-4" noValidate>
          <p className="text-muted">
            {t('auth.recoverIntro')}
          </p>
          <p className="text-sm text-muted">{t('auth.recoverOnlyVerified')}</p>
          <Field
            id="recover-email"
            label={t('auth.recoverEmailLabel')}
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Field
            id="recover-phone"
            label={t('auth.recoverPhoneLabel')}
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <Turnstile onToken={setCaptcha} resetKey={resetKey} />
          {error && <Banner tone="bad">{error}</Banner>}
          <Button type="submit" progress={LOADER} busy={busy} disabled={!canStart}>
            {t('auth.recoverSendCodes')}
          </Button>
        </form>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-muted">
            {t('auth.recoverSentBefore')}
            <span className="text-ink">{started.email}</span>
            {t('auth.recoverSentMiddle')}
            <span className="text-ink">{t('auth.codeSentNumber', { phone: formatPhone(started.phone) })}</span>
            {t('auth.recoverSentAfter')}
          </p>
          <CodeInput id="recover-email-code" label={t('auth.recoverEmailCode')} value={emailCode} onChange={setEmailCode} />
          <CodeInput id="recover-phone-code" label={t('auth.recoverSmsCode')} value={phoneCode} onChange={setPhoneCode} autoFocus={false} />
          {error && <Banner tone="bad">{error}</Banner>}
          <Button progress={LOADER} busy={busy} disabled={emailCode.length !== 6 || phoneCode.length !== 6} onClick={complete}>
            {t('auth.recoverSubmit')}
          </Button>
          <Button variant="ghost" onClick={() => setStarted(null)}>
            {t('auth.recoverStartAgain')}
          </Button>
          {/* The email code only comes to an email verified on that account: say so, and who can help instead */}
          <p className="text-sm text-muted">{t('auth.recoverNoEmailCode')}</p>
        </div>
      )}
      <ContactUs />
    </Page>
  )
}
