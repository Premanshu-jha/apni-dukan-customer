import { forgetAfterEmail, nextAfterSignIn, rememberAfterEmail, rememberReturn, takeAfterEmail } from '../features/auth/flow'
import { followOtherTabs, missingSteps, needsEmail, signUpSteps, useSession } from './session'

const base = { id: 'u', phone: '9848012345', admin: false }

describe('missingSteps', () => {
  it('asks for email first and name last', () => {
    expect(missingSteps({ ...base, name: null, email: null, emailVerified: false })).toEqual(['email', 'name'])
  })
  it('counts an unverified email as missing', () => {
    expect(missingSteps({ ...base, name: 'Riya', email: 'r@x.in', emailVerified: false })).toEqual(['email'])
  })
  it('is empty once everything is done', () => {
    expect(missingSteps({ ...base, name: 'Riya', email: 'r@x.in', emailVerified: true })).toEqual([])
  })
})

describe('agreeing to the privacy policy', () => {
  beforeEach(() => localStorage.clear())
  it('comes first, before the name, for a new account', () => {
    const user = { ...base, name: null, email: null, emailVerified: false, consentNeeded: true, policyVersion: '2026-12-03' }
    expect(signUpSteps(user)).toEqual(['agree', 'name'])
    expect(nextAfterSignIn(user)).toBe('/welcome/agree')
  })
  it('is asked again of someone with a name when the policy changed, and never again once agreed', () => {
    const user = { ...base, name: 'Riya', email: 'r@x.in', emailVerified: true, consentNeeded: true, policyVersion: '2026-12-03' }
    expect(signUpSteps(user)).toEqual(['agree'])
    expect(nextAfterSignIn(user)).toBe('/welcome/agree')
    expect(signUpSteps({ ...user, consentNeeded: false })).toEqual([])
    // An older backend (no consentNeeded): nothing to ask
    expect(signUpSteps({ ...base, name: 'Riya', email: null, emailVerified: false })).toEqual([])
  })
})

describe('the email after sign-up', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })
  it('sign-up asks only for the name; the email waits', () => {
    expect(signUpSteps({ ...base, name: null, email: null, emailVerified: false })).toEqual(['name'])
    expect(signUpSteps({ ...base, name: 'Riya', email: null, emailVerified: false })).toEqual([])
    expect(needsEmail({ ...base, name: 'Riya', email: 'r@x.in', emailVerified: false })).toBe(true)
    expect(needsEmail({ ...base, name: 'Riya', email: 'r@x.in', emailVerified: true })).toBe(false)
    expect(needsEmail(null)).toBe(false)
  })
  it('after the phone code: the name if missing, else where they were going, never the email', () => {
    expect(nextAfterSignIn({ ...base, name: null, email: null, emailVerified: false })).toBe('/welcome/name')
    rememberReturn('/bookings')
    expect(nextAfterSignIn({ ...base, name: 'Riya', email: null, emailVerified: false })).toBe('/bookings')
  })
  it('after verifying: where they were going, once, only for the same person; else Home', () => {
    rememberAfterEmail('/salons/s1/book', 'u1')
    expect(takeAfterEmail('u1')).toBe('/salons/s1/book')
    expect(takeAfterEmail('u1')).toBe('/')
    rememberAfterEmail('/help', 'u1')
    expect(takeAfterEmail('u2')).toBe('/')   // someone else signed in on this phone
    rememberAfterEmail('/verify-email', 'u1')
    expect(takeAfterEmail('u1')).toBe('/')
    rememberAfterEmail('//evil.example', 'u1')
    expect(takeAfterEmail('u1')).toBe('/')
    rememberAfterEmail('/places/new', 'u1')
    forgetAfterEmail()   // Back on the email screen, or Verify now from Home
    expect(takeAfterEmail('u1')).toBe('/')
  })
})

describe('another tab', () => {
  it('signing out there, or someone else signing in there, makes this tab forget the person it showed', () => {
    const gone = vi.fn()
    followOtherTabs(gone)
    const user = { ...base, id: 'u1', name: 'Riya', email: 'r@x.in', emailVerified: true }
    useSession.setState({ status: 'signedIn', user, refreshToken: 'r1' })
    const saved = (u: typeof user) => JSON.stringify({ refreshToken: 'r2', user: u })
    // The same person refreshed there: nothing to forget
    window.dispatchEvent(new StorageEvent('storage', { key: 'ad.session', newValue: saved(user) }))
    expect(gone).not.toHaveBeenCalled()
    // Someone else signed in there
    window.dispatchEvent(new StorageEvent('storage', { key: 'ad.session', newValue: saved({ ...user, id: 'u2' }) }))
    expect(gone).toHaveBeenCalledTimes(1)
    // Signed out there
    window.dispatchEvent(new StorageEvent('storage', { key: 'ad.session', newValue: null }))
    expect(gone).toHaveBeenCalledTimes(2)
    expect(useSession.getState().status).toBe('signedOut')
  })
})
