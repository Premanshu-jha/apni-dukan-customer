import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { authApi, type PhoneChangeSent } from '../../api/auth'
import { refreshSession, replacingSession } from '../../api/client'
import { isApiError, messageOf } from '../../api/errors'
import { claimSubscription } from '../../api/push'
import { CodeInput } from '../../components/CodeInput'
import { LOADER } from '../../components/movements'
import { Banner, Button, Field, Page } from '../../components/ui'
import { goBack } from '../../lib/nav'
import { useNumberSeen, useSeenByCustomers } from '../../lib/numberSeen'
import { formatPhone, normalizePhone } from '../../lib/phone'
import { flashPhoneChanged, rememberPhoneMove, takePhoneMove } from '../../lib/phoneMoved'
import { listenForSmsCode, stopListeningForSmsCode, useSmsCode } from '../../lib/smsCode'
import { SUPPORT_EMAIL } from '../../lib/config'
import { useSession } from '../../store/session'
import { useT } from '../../i18n'
import { dateTimeIst } from '../../lib/ist'
import { rememberAfterEmail } from '../auth/flow'

/**
 * Changing the mobile number while signed in: 1) the new number, 2) the code sent to it, and a second code (to the
 * verified email, or without one to the number the account has now: the backend says which). The same account moves
 * to the new number (bookings and history stay); every other device is signed out and this one carries on.
 */
export function ChangePhone() {
  const t = useT()
  const navigate = useNavigate()
  const user = useSession((s) => s.user)!
  // Said before the codes go out: whoever owns a salon that shows the number he signs in with changes that one too
  const seen = useSeenByCustomers()
  const [toldBefore, setToldBefore] = useState(false)
  const [step, setStep] = useState<'number' | 'codes'>('number')
  const [input, setInput] = useState('')
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [second, setSecond] = useState<PhoneChangeSent | null>(null)
  const [phoneCode, setPhoneCode] = useState('')
  const [secondCode, setSecondCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const errorRef = useRef<HTMLDivElement>(null)
  // The Android app: the new number's code from the SMS (when its SIM is in this phone); a full code typed stays
  // (one that came before the send's answer, which empties the boxes, is put back)
  const fromSms = useRef<string | null>(null)
  useSmsCode(6, (sms) => {
    fromSms.current = sms
    setPhoneCode((typed) => (typed.length === 6 ? typed : sms))
  })
  const newPhone = normalizePhone(input)
  const same = newPhone !== null && newPhone === user.phone

  // Each failure moves the focus to its message, once React has drawn it (a next-frame focus could run before the
  // message existed, and the focus was lost)
  const [failures, setFailures] = useState(0)
  useEffect(() => {
    if (failures > 0) errorRef.current?.focus()
  }, [failures])

  function fail(text: string) {
    setError(text)
    setFailures((n) => n + 1)
  }

  /**
   * 409 PHONE_CHANGE_TOO_SOON (backend 795da3f, api.md §12; Nikhil): a sign-in, or an email verified, under 24 hours
   * ago. Our own words with the time from retryAt (the later one) in India time, in the app's language, at either step;
   * no Add email (an attacker could add their own)
   */
  function failTooSoon(e: unknown) {
    const retryAt = tooSoonOf(e)
    fail(retryAt ? t('profile.phoneChangeTooSoon', { time: dateTimeIst(retryAt) }) : messageOf(e))
  }

  async function send() {
    if (!newPhone || same) return
    if (step === 'number') setToldBefore(seen === 'yes')
    setBusy(true)
    setError(null)
    try {
      fromSms.current = null
      // Only when the second code goes to the email: with two SMS (the second to the number the account has now),
      // the one offered could be either, and would land in the wrong box
      if (user.emailVerified) await listenForSmsCode()
      const sent = await authApi.sendPhoneChangeCode(newPhone)
      if (user.emailVerified && sent.secondCodeTo === 'PHONE') stopListeningForSmsCode()
      setSentTo(newPhone)
      setSecond(sent)
      setPhoneCode(sent.secondCodeTo === 'EMAIL' ? (fromSms.current ?? '') : '')
      setSecondCode('')
      setStep('codes')
    } catch (e) {
      if (tooSoonOf(e) !== null) failTooSoon(e)
      else fail(isApiError(e, 'PHONE_IN_USE') ? t('profile.phoneInUse') : messageOf(e))
    } finally {
      setBusy(false)
    }
  }

  async function change() {
    if (!sentTo) return
    setBusy(true)
    setError(null)
    try {
      const tokens = await replacingSession(() => authApi.changePhone(sentTo, phoneCode, secondCode))
      // The backend forgot this device's notification address with every other: give it again
      void claimSubscription()
      flashPhoneChanged(tokens.user.phone ?? sentTo)
      if (tokens.user.customersSeePhone && !toldBefore) useNumberSeen.getState().tell(tokens.user.id)
      goBack(navigate, '/profile')
    } catch (e) {
      if (isApiError(e) && (e.status === 0 || e.status >= 500)) {
        // The answer was lost: if the change went through, every old token has ended. Ask the backend which
        rememberPhoneMove(sentTo)
        const stillIn = await refreshSession()
        if (useSession.getState().status !== 'signedIn') return   // ended: sign-in says the number may have moved
        if (stillIn) {
          // The old tokens still work: the change didn't go through
          takePhoneMove()
          fail(t('profile.phoneNotChanged'))
        } else {
          // No answer at all (offline): not known yet; if it went through, sign-in will say so
          fail(t('profile.phoneChangeUnknown'))
        }
      } else if (tooSoonOf(e) !== null) {
        failTooSoon(e)
      } else if (isApiError(e, 'SEND_CODES_AGAIN')) {
        fail(t('profile.sendCodesAgainHint', { reason: messageOf(e) }))
      } else if (isApiError(e, 'PHONE_IN_USE')) {
        fail(t('profile.phoneTakenMeanwhile'))
        setStep('number')
      } else if (isApiError(e, 'WRONG_CODE')) {
        const left = Number(e.details.attemptsLeft)
        fail(Number.isFinite(left) ? t('profile.wrongCode', { count: left }) : messageOf(e))
      } else if (isApiError(e, 'CODE_EXPIRED') || isApiError(e, 'TOO_MANY_ATTEMPTS')) {
        fail(t('profile.sendCodesAgainHint', { reason: messageOf(e) }))
      } else {
        fail(messageOf(e))
      }
    } finally {
      setBusy(false)
    }
  }

  const secondLabel = second?.secondCodeTo === 'EMAIL' ? t('profile.codeSentToEmail', { email: second.sentTo }) : t('profile.codeSentToCurrentNumber', { number: second?.sentTo ?? '' })
  return (
    <Page back="/profile" title={t('profile.changePhoneTitle')}>
      <p className="text-muted">
        {t('profile.now')} <span className="text-ink">+91 {formatPhone(user.phone)}</span>
      </p>
      {step === 'number' ? (
        <div className="flex flex-col gap-4">
          <Field
            id="new-phone"
            label={t('profile.newMobile')}
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder="98480 12345"
            value={input}
            onChange={(e) => {
              setInput(e.target.value)
              setError(null)
            }}
            error={same ? t('profile.alreadyYourNumber') : undefined}
            hint={t('profile.newMobileHint')}
          />
          {!user.emailVerified && (
            // Said before they start: someone whose old SIM is gone learns now, not after "Send codes"
            <p className="text-sm text-muted">
              {t('profile.oldNumberBefore', { phone: formatPhone(user.phone) })}{' '}
              <Link to="/verify-email" onClick={() => rememberAfterEmail('/profile/phone', user.id)} className="text-link underline">
                {t('profile.oldNumberLink')}
              </Link>{' '}
              {t('profile.oldNumberAfter')}{' '}
              <span className="text-ink select-all [overflow-wrap:anywhere]">
                {SUPPORT_EMAIL}
              </span>
              .
            </p>
          )}
          {error && (
            <div ref={errorRef} tabIndex={-1} className="outline-none">
              <Banner tone="bad">{error}</Banner>
            </div>
          )}
          {(seen === 'yes' || seen === 'unknown') && (
            // It couldn't be read: only what is so for sure, and the change goes on
            <Banner>
              <p>{t(seen === 'yes' ? 'profile.newNumberSeen' : 'profile.newNumberMaybe')}</p>
              <p className="mt-1">{t('profile.numberElsewhere')}</p>
            </Banner>
          )}
          <Button progress={LOADER} busy={busy || (seen === 'asking' && Boolean(newPhone) && !same)} disabled={!newPhone || same} onClick={send}>
            {t('profile.sendCodes')}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-muted">
            {t('profile.codesSentBefore')} <span className="text-ink">+91 {formatPhone(sentTo)}</span> {t('profile.codesSentMiddle')}{' '}
            <span className="text-ink">{second?.secondCodeTo === 'EMAIL' ? second.sentTo : t('profile.yourCurrentNumber', { number: String(second?.sentTo) })}</span>{t('profile.codesSentAfter')}
          </p>
          <CodeInput id="new-phone-code" label={t('profile.newNumberCode')} value={phoneCode} onChange={setPhoneCode} />
          <CodeInput id="phone-change-second-code" label={secondLabel} value={secondCode} onChange={setSecondCode} autoFocus={false} />
          {error && (
            <div ref={errorRef} tabIndex={-1} className="outline-none">
              <Banner tone="bad">{error}</Banner>
            </div>
          )}
          <Button progress={LOADER} busy={busy} disabled={phoneCode.length !== 6 || secondCode.length !== 6} onClick={change}>
            {t('profile.changeNumber')}
          </Button>
          <Button variant="ghost" disabled={busy} onClick={send}>
            {t('profile.sendCodesAgain')}
          </Button>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => {
              setStep('number')
              setError(null)
            }}
          >
            {t('profile.useDifferentNumber')}
          </Button>
        </div>
      )}
    </Page>
  )
}

/** A PHONE_CHANGE_TOO_SOON refusal's retryAt (or '' when the backend didn't send one); null for any other error. */
function tooSoonOf(e: unknown): string | null {
  if (!isApiError(e, 'PHONE_CHANGE_TOO_SOON')) return null
  const at = (e.details as { retryAt?: unknown } | undefined)?.retryAt
  return typeof at === 'string' && !Number.isNaN(Date.parse(at)) ? at : ''
}
