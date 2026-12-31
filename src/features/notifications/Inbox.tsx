import { useNavigate } from 'react-router'
import { INBOX_MAX_PAGES, useInbox, useMarkRead, useUnreadByBell, type InboxItem } from '../../api/notifications'
import { messageOf } from '../../api/errors'
import { LOADER } from '../../components/movements'
import { Button, EmptyState, ErrorState, Page } from '../../components/ui'
import { ShapesSwap } from '../../components/motion/ShapesSwap'
import { CardShapes, LineShape } from '../../components/Shapes'
import { t, useT, wholeTimes } from '../../i18n'
import { titleOf } from './titleOf'
import { dateTimeIst, minutesUntil } from '../../lib/ist'
import { useOpensAtTopUnlessBack } from '../../lib/nav'
import { NeedOlder } from '../help/NeedOlder'
import { SmallCard } from '../cards/Picture'

/** "Just now", "12 min ago", "3 h ago", else the date and time. */
function when(sentAt: string): string {
  const ago = -minutesUntil(sentAt)
  if (ago < 1) return t('notifications.justNow')
  if (ago < 60) return t('notifications.minAgo', { count: ago })
  if (ago < 24 * 60) return t('notifications.hoursAgo', { count: Math.floor(ago / 60) })
  return dateTimeIst(sentAt)
}

const icons: Record<string, string> = {
  BOOKING_CONFIRMED: '✓',
  BOOKING_REMINDER: '⏰',
  BOOKING_RESCHEDULED: '↻',
  BOOKING_CANCELLED: '✕',
  BOOKING_CANCELLED_BY_SALON: '!',
  BOOKING_NO_SHOW: '!',
  BOOKING_YOUR_BARBER_CHANGED: '!',
  BOOKING_LOYALTY_ENDS: '%',
  CUSTOMERHELP_REPLIED: '✉',
  CANT_FIND_NO_ANSWER: '!',
  CANT_FIND_ANSWERED: '✓',
  CANT_FIND_NOT_COUNTED: '✓',
  STRIKE_REMOVED: '✓',
  ACCOUNT_MOVED: '!',
  EMAIL_ADDED: '✉',
}

/** Messages the server sends without a page of their own: where the number and the email stand. */
const places: Record<string, string> = { ACCOUNT_MOVED: '/profile', EMAIL_ADDED: '/profile' }

/** Only this app's own pages are opened from a message. */
function safePath(url: string | null): string | null {
  return url && url.startsWith('/') && !url.startsWith('//') ? url : null
}

export function Inbox() {
  const t = useT()
  useOpensAtTopUnlessBack()
  const navigate = useNavigate()
  const inbox = useInbox()
  const unreadByBell = useUnreadByBell()
  const markRead = useMarkRead()
  const items = inbox.data?.pages.flatMap((p) => p.items) ?? []
  const unread = inbox.data?.pages[0]?.unread ?? 0

  function open(item: InboxItem) {
    if (!item.read) markRead.mutate([item.id])
    const path = safePath(item.url) ?? places[item.type]
    // Told that it came from here: a wish opens large at once, and its Close comes back to the messages
    if (path) navigate(path, item.card ? { state: { fromMessage: true } } : undefined)
  }

  return (
    <Page back="/" title={t('notifications.messages')}>
      <ShapesSwap
        loading={inbox.isPending}
        className="flex flex-col gap-4"
        shapes={
          <>
            {/* The bell has said already that some are unread: the place of the line that says so */}
            {unreadByBell > 0 && <LineShape />}
            <CardShapes count={4} height="7.4rem" gap="gap-2" round />
          </>
        }
      >
      {unread > 0 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted">{t('notifications.unreadCount', { n: unread > 99 ? '99+' : unread })}</p>
          <button
            type="button"
            className="min-h-12 text-sm font-semibold text-link disabled:opacity-50"
            disabled={markRead.isPending}
            // Up to the newest message on screen (the server's own time): one that came after stays unread
            onClick={() => (items[0] ? markRead.mutate({ upTo: items[0].sentAt }) : void inbox.refetch())}
          >
            {t('notifications.markAllRead')}
          </button>
        </div>
      )}
      {inbox.isPending ? null : inbox.isError && !inbox.data ? (
        // Only when nothing is on screen yet: a failed "Show older" or refresh keeps the messages and says so below
        <ErrorState message={messageOf(inbox.error)} onRetry={() => inbox.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title={t('notifications.noMessages')} body={t('notifications.noMessagesBody')} />
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                onClick={() => open(m)}
                className={`flex w-full gap-3 rounded-2xl border p-4 text-left transition hover:bg-raised ${m.read ? 'border-line bg-surface' : 'border-accent/45 border-l-4 border-l-accent bg-surface'}`}
              >
                <span
                  aria-hidden
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base font-bold ${m.type === 'BOOKING_CANCELLED_BY_SALON' || m.type === 'BOOKING_NO_SHOW' ? 'bg-bad/15 text-bad' : 'bg-brand/15 text-link'}`}
                >
                  {icons[m.type] ?? '•'}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex items-start justify-between gap-2">
                    <span className={m.read ? 'font-medium' : 'font-semibold'}>{titleOf(m)}</span>
                    {!m.read && (
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent">
                        <span className="sr-only">{t('notifications.unread')}</span>
                      </span>
                    )}
                  </span>
                  <span className="text-sm text-muted">{wholeTimes(m.body)}</span>
                  <span className="text-xs text-muted">{when(m.sentAt)}</span>
                </span>
                {m.card && <SmallCard card={m.card} />}
              </button>
            </li>
          ))}
        </ul>
      )}
      </ShapesSwap>
      {inbox.data && (inbox.isError || markRead.isError) && (
        <p role="alert" className="text-sm text-bad">
          {markRead.isError
            ? t('notifications.markFailed')
            : inbox.isFetchNextPageError ? t('notifications.olderFailed') : t('notifications.refreshFailed')}
        </p>
      )}
      {inbox.hasNextPage && (
        <Button variant="secondary" progress={LOADER} busy={inbox.isFetchingNextPage} onClick={() => inbox.fetchNextPage()}>
          {t('notifications.showOlder')}
        </Button>
      )}
      {inbox.data && inbox.data.pages.length >= INBOX_MAX_PAGES && inbox.data.pages[inbox.data.pages.length - 1].next && (
        <NeedOlder note={t('notifications.showingLatest', { count: items.length })} about={t('notifications.messages')} />
      )}
      <p className="text-center text-xs text-muted">{t('notifications.keptFor')}</p>
    </Page>
  )
}
