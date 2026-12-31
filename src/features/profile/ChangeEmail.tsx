import { useState } from 'react'
import { useNavigate } from 'react-router'
import { authApi } from '../../api/auth'
import { isApiError, messageOf } from '../../api/errors'
import { CodeInput } from '../../components/CodeInput'
import { LOADER } from '../../components/movements'
import { Banner, Button, Field, Page } from '../../components/ui'
import { formatPhone, looksLikeEmail } from '../../lib/phone'
import { listenForSmsCode, useSmsCode } from '../../lib/smsCode'
import { useT } from '../../i18n'
import { useSession } from '../../store/session'
import { GoogleChoice, type GoogleProblem } from '../auth/GoogleChoice'
import { GoogleNote } from '../auth/GoogleNote'
import { PHONE_CODE_ERRORS } from '../auth/phoneCodeErrors'

/**
 * A verified email is how a lost phone is recovered, so replacing it needs proof of the phone first:
 * 1) SMS code to the phone, 2) new email + that code, 3) the code sent to the new email.
 */

export function ChangeEmail() {
  const t = useT()
  const navigate = useNavigate()
  const user = useSession((s) => s.user)!
  const setUser = useSession((s) => s.setUser)
  const needsPhone = user.emailVerified
  const [step, setStep] = useState<'phone' | 'email' | 'code'>(needsPhone ? 'phone' : 'email')
  const [phoneSent, setPhoneSent] = useState(false)
  const [phoneCode, setPhoneCode] = useState('')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // Continue with Google, beside typing the email: what happened, and whether the button is there at all
  const [googleProblem, setGoogleProblem] = useState<GoogleProblem | null>(null)
  const [googleOn, setGoogleOn] = useState(false)
  // The Android app: the SMS code from the SMS (the email codes are typed); a full code typed stays
  useSmsCode(6, (sms) => setPhoneCode((typed) => (typed.length === 6 ? typed : sms)))

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }

  /** The SMS code was not taken (wrong, used up, or missing): back to the phone step for a new one, as the typed way does. */
  function phoneStepAgain(e: { code: string }) {
    setPhoneCode('')
    setPhoneSent(e.code !== 'TOO_MANY_ATTEMPTS' && e.code !== 'CODE_EXPIRED')
    setStep('phone')
  }

  return (
    <Page back="/profile" title={t('profile.changeEmailTitle')}>
      <p className="text-muted">
        {t('profile.now')} <span className="text-ink">{user.email}</span>
      </p>
      {step === 'phone' && (
        <div className="flex flex-col gap-4">
          <p className="text-muted">{t('profile.changeEmailPhoneFirst', { phone: formatPhone(user.phone) })}</p>
          {phoneSent && <CodeInput id="change-phone-code" label={t('profile.smsCode')} value={phoneCode} onChange={setPhoneCode} />}
          {error && <Banner tone="bad">{error}</Banner>}
          {!phoneSent ? (
            <Button progress={LOADER} busy={busy} onClick={() => run(async () => { await listenForSmsCode(); await authApi.sendChangeEmailPhoneCode(); setPhoneSent(true) })}>
              {t('profile.sendSmsCode')}
            </Button>
          ) : (
            <Button disabled={phoneCode.length !== 6} onClick={() => setStep('email')}>
              {t('common.continue')}
            </Button>
          )}
        </div>
      )}
      {step === 'email' && (
        <div className="flex flex-col gap-4">
          {googleProblem && <GoogleNote problem={googleProblem} />}
          <GoogleChoice
            // The SMS code goes with Google's token, as it goes with the typed email
            phoneCode={needsPhone ? phoneCode : undefined}
            onDone={(person) => {
              setUser(person)
              navigate('/profile', { replace: true, state: { emailVerified: true, googleEmail: person.email } })
            }}
            onProblem={(p) => {
              if (p?.kind === 'phone') {
                // The phone step says what it needs; a wrong or used-up code says so as it does for the typed email
                setGoogleProblem(null)
                phoneStepAgain(p.error)
                if (p.error.code !== 'PHONE_CODE_REQUIRED') setError(messageOf(p.error))
              } else setGoogleProblem(p)
            }}
            onShown={setGoogleOn}
          />
          {googleOn && (
            <p className="flex items-center gap-3 text-sm text-muted">
              <span className="h-px flex-1 bg-line" />
              {t('google.or')}
              <span className="h-px flex-1 bg-line" />
            </p>
          )}
          <Field
            id="new-email"
            label={t('profile.newEmail')}
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          {error && <Banner tone="bad">{error}</Banner>}
          <Button
            progress={LOADER} busy={busy}
            disabled={!looksLikeEmail(email)}
            onClick={() =>
              run(async () => {
                try {
                  await authApi.sendEmailCode(email.trim(), needsPhone ? phoneCode : undefined)
                  setStep('code')
                } catch (e) {
                  // The SMS code is only checked here: if it was wrong or used up, go back and get a new one
                  if (needsPhone && isApiError(e) && PHONE_CODE_ERRORS.has(e.code)) phoneStepAgain(e)
                  throw e
                }
              })
            }
          >
            {t('profile.sendEmailCode')}
          </Button>
        </div>
      )}
      {step === 'code' && (
        <div className="flex flex-col gap-4">
          <p className="text-muted">
            {t('profile.emailCodeSentBefore')} <span className="text-ink">{email.trim()}</span>{t('profile.emailCodeSentAfter')}
          </p>
          <CodeInput id="new-email-code" label={t('profile.emailCode')} value={code} onChange={setCode} />
          {error && <Banner tone="bad">{error}</Banner>}
          <Button
            progress={LOADER} busy={busy}
            disabled={code.length !== 6}
            onClick={() =>
              run(async () => {
                setUser(await authApi.verifyEmail(email.trim(), code))
                navigate('/profile', { replace: true })
              })
            }
          >
            {t('profile.verify')}
          </Button>
        </div>
      )}
    </Page>
  )
}
