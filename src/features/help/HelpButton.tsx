import { Link, useLocation } from 'react-router'
import { useChatState } from '../../api/chat'
import { useT } from '../../i18n'
import { signUpSteps, useSession } from '../../store/session'
import { screenSubject, useHelpLink } from './helpLink'

function HelpIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9.5" />
      <path d="M9.4 9.3a2.7 2.7 0 0 1 5.2 1c0 1.8-2.6 2.4-2.6 4" />
      <circle cx="12" cy="17.4" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  )
}

/**
 * The Help button at the top right of every screen ("?" and the word, so it is found without reading English): to
 * Help, or signed out to Contact. How many of support's answers they haven't read stands on it. `compact` for the tab screens' top bar: a round "?", the word read out but not shown.
 */
export function HelpButton({
  about,
  text,
  screen,
  compact = false,
  iconOnly = false,
  wordFrom390 = false,
}: {
  about?: string
  text?: string
  /** The screen's item as a key ("bookings/sb7k3q9x"), so support sees which one */
  screen?: string
  /** The tab screens' top bar: no border, a round "?" (the word read out) */
  compact?: boolean
  /** An inner screen whose title needs the room: the same button without its word (still read out) */
  iconOnly?: boolean
  /** With `compact`: the word shows beside the "?" from 390 px wide at the usual text size (the bar must be an @container) */
  wordFrom390?: boolean
}) {
  const t = useT()
  const { pathname } = useLocation()
  const to = useHelpLink(about ?? screenSubject(pathname, t), text, screen)
  const user = useSession((s) => (s.status === 'signedIn' ? s.user : null))
  return (
    <Link
      to={to}
      className={`relative inline-flex shrink-0 items-center rounded-full text-sm font-medium text-link hover:bg-raised ${
        compact
          ? `h-[48px] min-w-[48px] justify-center gap-[4px] ${wordFrom390 ? '@min-[22.375rem]:px-[8px]' : ''}`
          : iconOnly
            ? 'h-12 w-12 justify-center border border-line bg-surface'
            : 'h-12 gap-1 border border-line bg-surface px-3'
      }`}
    >
      <HelpIcon />
      {/* wordFrom390: when the bar's inside (its container query, less the side padding) is 22.375rem: a 390 px bar at
          the usual text size; with the phone's text larger the word needs more room, so it shows on a wider bar only
          (the "?" alone otherwise, the word still read out) */}
      <span className={compact ? (wordFrom390 ? 'sr-only @min-[22.375rem]:not-sr-only' : 'sr-only') : iconOnly ? 'sr-only' : undefined}>{t('ui.help')}</span>
      {user !== null && signUpSteps(user).length === 0 && <Unread userId={user.id} />}
    </Link>
  )
}

/** Its own component: the chat is asked for only by someone signed in and set up (never on signed-out screens). */
function Unread({ userId }: { userId: string }) {
  const t = useT()
  const unread = useChatState(userId).data?.unread ?? 0
  if (unread === 0) return null
  const shown = unread > 99 ? '99+' : String(unread)
  return (
    <>
      <span
        aria-hidden
        className="absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[11px] leading-none font-bold text-bg"
      >
        {shown}
      </span>
      <span className="sr-only">
        {t('ui.helpReplied')} ({shown})
      </span>
    </>
  )
}
