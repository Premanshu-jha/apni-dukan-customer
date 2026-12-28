import type { Lang } from '../i18n'
import { deviceName } from '../lib/device'
import { api } from './client'
import type { Tokens, User } from './types'

const A = '/api/v1/auth'

/** Where a phone change's second code went: the verified email, or (without one) the number the account has now. */
export interface PhoneChangeSent {
  secondCodeTo: 'EMAIL' | 'PHONE'
  /** Masked: "r***@gmail.com", "ending 2345". */
  sentTo: string
}

export const authApi = {
  sendCode: (phone: string, captchaToken: string | null) =>
    // app: the backend sends the SMS with this app's hash, so Android's SMS Retriever fills the code in (backend
    // 3861623; an older backend ignores it and sends the plain SMS)
    api<void>('POST', `${A}/otp/send`, { body: { phone, captchaToken, app: 'CUSTOMER' }, auth: false }),
  verifyCode: (phone: string, code: string) =>
    api<Tokens>('POST', `${A}/otp/verify`, { body: { phone, code, device: deviceName() }, auth: false }),
  logout: (refreshToken: string) => api<void>('POST', `${A}/logout`, { body: { refreshToken }, auth: false }),
  logoutAll: () => api<void>('POST', `${A}/logout-all`),
  me: () => api<User>('GET', `${A}/me`),
  /**
   * Agree to the privacy policy (and confirm 18 or over), version as the backend gave it: the answer has
   * consentNeeded false. 409 POLICY_CHANGED: the policy changed meanwhile (read /me again and ask again).
   */
  agree: (version: string) => api<User>('POST', `${A}/me/consent`, { body: { version, adult: true } }),
  rename: (name: string) => api<User>('PATCH', `${A}/me`, { body: { name } }),
  /** The account's language (its messages come in it); the rest of the profile stays as it is. */
  saveLanguage: (language: Lang) => api<User>('PATCH', `${A}/me`, { body: { language } }),
  /** phoneCode is needed only when replacing an email that is already verified. */
  sendEmailCode: (email: string, phoneCode?: string) =>
    api<void>('POST', `${A}/email/send-code`, { body: { email, phoneCode: phoneCode || null } }),
  /** Continue with Google: a one-time number for this person (10 minutes); 503 GOOGLE_SIGN_IN_OFF while the server has no client id. */
  googleStart: () => api<{ nonce: string; expiresAt: string }>('POST', `${A}/email/google/start`),
  /** Google's idToken (made for that number) proves the email of the person signed in; the answer is as verifyEmail's. */
  googleVerify: (idToken: string, phoneCode?: string) =>
    api<User>('POST', `${A}/email/google`, { body: phoneCode ? { idToken, phoneCode } : { idToken } }),
  verifyEmail: (email: string, code: string) => api<User>('POST', `${A}/email/verify`, { body: { email, code } }),
  /** Sends a code to the person's phone, needed before changing a verified email. */
  sendChangeEmailPhoneCode: () => api<void>('POST', `${A}/email/change-phone-code`),
  /** Before deleting: until when online booking stays paused for the number (null: it isn't paused), and that day in India. */
  beforeDelete: (signal?: AbortSignal) => api<{ bookingPausedUntil: string | null; bookingPausedUntilDay: string | null }>('GET', `${A}/me/delete`, { signal }),
  sendDeleteCode: () => api<void>('POST', `${A}/me/delete-code`),
  deleteAccount: (code: string) => api<void>('POST', `${A}/me/delete`, { body: { code } }),
  /** Changing the phone number: a code to the new number, and a second code (the answer says where it went). */
  sendPhoneChangeCode: (newPhone: string) => api<PhoneChangeSent>('POST', `${A}/me/phone/send-code`, { body: { newPhone } }),
  /** Both codes right: the account moves to the new number; every other device is signed out, this one gets new tokens. */
  changePhone: (newPhone: string, phoneCode: string, secondCode: string) =>
    api<Tokens>('POST', `${A}/me/phone`, { body: { newPhone, phoneCode, secondCode, device: deviceName() } }),
  startRecovery: (email: string, newPhone: string, captchaToken: string | null) =>
    api<void>('POST', `${A}/recover/start`, { body: { email, newPhone, captchaToken }, auth: false }),
  completeRecovery: (email: string, emailCode: string, newPhone: string, phoneCode: string) =>
    api<Tokens>('POST', `${A}/recover/complete`, {
      body: { email, emailCode, newPhone, phoneCode, device: deviceName() },
      auth: false,
    }),
}
