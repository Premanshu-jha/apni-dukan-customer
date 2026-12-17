import { Link } from 'react-router'
import { useUnreadCount } from '../../api/notifications'
import { LineIcon } from '../../components/LineIcon'
import { useT } from '../../i18n'

/** The bell in the top bar of the tab screens, with the number of unread messages. */
export function Bell() {
  const t = useT()
  const unread = useUnreadCount().data ?? 0
  // The backend counts up to 100 (NotificationStore.UNREAD_CAP): 100 means "100 or more"
  const label = unread
    ? unread > 99
      ? t('notifications.bellUnreadMany')
      : t('notifications.bellUnread', { count: unread })
    : t('notifications.messages')
  return (
    <Link
      to="/notifications"
      aria-label={label}
      className="relative flex h-[44px] w-[44px] items-center justify-center rounded-full text-link hover:bg-raised"
    >
      <LineIcon name="bell" />
      {unread > 0 && (
        <span
          aria-hidden
          className="absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[11px] leading-none font-bold text-bg"
        >
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </Link>
  )
}
