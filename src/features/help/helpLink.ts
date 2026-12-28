import { useLocation } from 'react-router'
import { plainSpaces } from '../../i18n'
import { signUpSteps, useSession } from '../../store/session'
import type { ChatTopic } from '../../api/chat'
import { screenKey, validKey } from './screenKey'

/** The screens that are themselves the help: no Help button there (it would only open the same page again). */
export function isHelpScreen(pathname: string): boolean {
  return pathname === '/help' || pathname.startsWith('/help/') || pathname === '/contact'
}

/**
 * The chat with support, opened ready: what it is about (`topic`, with one of their `booking`s), words to start with
 * (`text`, never over what they already typed) and the screen it came from (a key).
 * `tell`: the place where they want to be told when a salon opens (features/chat/tellMe.ts); its words are never lost under theirs.
 */
export function chatLink({ topic, booking, text, from, tell }: { topic?: ChatTopic | string | null; booking?: string | null; text?: string | null; from?: string | null; tell?: string | null } = {}): string {
  const params = new URLSearchParams()
  if (topic) params.set('topic', topic)
  if (booking) params.set('booking', booking)
  if (text) params.set('text', plainSpaces(text))
  if (from) params.set('from', from)
  if (tell) params.set('tell', tell)
  const query = params.toString()
  return query ? `/help/chat?${query}` : '/help/chat'
}

/**
 * What the screen is about, as "WhatsApp us" starts with it when Help was opened from that screen (a screen that knows more,
 * such as a salon or a booking, says so itself). In the chat the screen goes along as a key instead.
 */
export function screenSubject(pathname: string, t: (key: string) => string): string | undefined {
  if (pathname === '/') return t('guide.aboutHome')
  if (pathname === '/bookings') return t('guide.aboutBookings')
  if (pathname === '/places' || pathname.startsWith('/places/')) return t('guide.aboutPlaces')
  if (pathname === '/profile/phone') return t('guide.aboutPhone')
  if (pathname === '/profile/email') return t('guide.aboutEmail')
  if (pathname === '/profile/delete') return t('guide.aboutDelete')
  if (pathname === '/profile') return t('guide.aboutAccount')
  if (pathname === '/notifications') return t('guide.aboutMessages')
  if (pathname === '/verify-email') return t('guide.aboutVerifyEmail')
  return undefined
}

/**
 * Where help is for this person: signed in with the profile done, Help (the chat, and its answers); signed
 * out or still giving the name, the public Contact page (Need help needs an account to reply to).
 */
export function useHelpLink(about?: string, text?: string, screen?: string): string {
  const ready = useSession((s) => s.status === 'signedIn' && s.user !== null && signUpSteps(s.user).length === 0)
  // The screen it was opened from, as a key ("bookings/:id", or the item itself when the screen says it:
  // "bookings/sb7k3q9x"): it goes with the message as `about`, never as words
  const path = useLocation().pathname
  const from = validKey(screen) ?? screenKey(path)
  if (!ready) return '/contact'
  const params = new URLSearchParams()
  if (about) params.set('about', about)
  if (text) params.set('text', plainSpaces(text))
  if (from) params.set('from', from)
  const query = params.toString()
  return query ? `/help?${query}` : '/help'
}
