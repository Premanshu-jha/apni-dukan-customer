import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import type { MessageCard } from './cards'

/** One message in the app's list (backend: GET /me/notifications?app=customer). */
export interface InboxItem {
  id: string
  type: string
  title: string
  body: string
  /** The screen it is about, for example /bookings/{id}. */
  url: string | null
  sentAt: string
  read: boolean
  /** The salon's card that came with it; missing from an older server */
  card?: MessageCard | null
}

export interface InboxPage {
  items: InboxItem[]
  unread: number
  next: string | null
}

const APP = 'customer'

export const inboxKeys = {
  all: ['inbox'] as const,
  list: ['inbox', 'list'] as const,
  unread: ['inbox', 'unread'] as const,
}

/**
 * At most this many pages of 30 are loaded (300 messages; the backend keeps 90 days). A refresh of the list (marking
 * read, a push, coming back to the app) asks every loaded page again, one after the other, so the cap bounds both
 * the memory and each refresh to 10 small calls (each answered 304 when unchanged). TanStack's own `maxPages` would
 * drop the newest page from the top instead, and the backend has no "page before" to fetch it back.
 */
export const INBOX_MAX_PAGES = 10

export function useInbox() {
  return useInfiniteQuery({
    queryKey: inboxKeys.list,
    queryFn: ({ pageParam }) =>
      api<InboxPage>(
        'GET',
        `/api/v1/me/notifications?app=${APP}${pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ''}`,
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (last, all) => (all.length >= INBOX_MAX_PAGES ? undefined : last.next),
  })
}

/** The number on the bell. Checked every minute and whenever the app comes back into view. */
export function useUnreadCount() {
  return useQuery({
    queryKey: inboxKeys.unread,
    queryFn: () => api<{ unread: number }>('GET', `/api/v1/me/notifications/unread-count?app=${APP}`),
    select: (r) => r.unread,
    // Every minute while the app is in view; never while it is hidden (the bell is in the top bar of every tab)
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  })
}

/** What the bell said last, without asking; 0 when it hasn't yet (the app opened right on the messages). */
export function useUnreadByBell(): number {
  return useQueryClient().getQueryData<{ unread: number }>(inboxKeys.unread)?.unread ?? 0
}

/** Marks these read, or everything when ids is empty. */
export function useMarkRead() {
  const qc = useQueryClient()
  return useMutation({
    // ids: these; { upTo }: every message sent up to then (Mark all read: older pages too; one that came after the
    // list was read stays unread)
    mutationFn: (what: string[] | { upTo: string }) =>
      api<void>('POST', `/api/v1/me/notifications/read?app=${APP}`, {
        body: Array.isArray(what) ? (what.length ? { ids: what } : {}) : { upTo: what.upTo },
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: inboxKeys.all }),
  })
}
