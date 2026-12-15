import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import type { HelpTicket, MyRequest, MyRequestDetail } from './types'

export const helpKeys = {
  mine: ['help', 'mine'] as const,
  /** Every open request of theirs (Write to us's picker). */
  open: ['help', 'open'] as const,
  one: (id: string) => ['help', 'one', id] as const,
}

/** "Need help": a support ticket from this customer (403 PROFILE_INCOMPLETE until the email is verified). */
export const helpApi = {
  /** A new request; `about` is the screen it was written from (a key such as "bookings"), or null. */
  ask: (message: string, subject?: string, fileIds: string[] = [], about: string | null = null) =>
    api<HelpTicket>('POST', '/api/v1/helpdesk/tickets', { body: { app: 'CUSTOMER', subject: subject?.trim() || null, message, fileIds, about } }),
  /** Every open request of theirs, newest first (up to 100), from any app, WhatsApp, email or our team. */
  openMine: (signal?: AbortSignal) => api<MyRequest[]>('GET', '/api/v1/helpdesk/tickets?open=true', { signal }),
  /** My requests, newest activity first (the latest 30). */
  mine: () => api<MyRequest[]>('GET', '/api/v1/helpdesk/tickets'),
  /** One of my requests with its messages. 404 when it isn't mine. */
  one: (id: string, signal?: AbortSignal) => api<MyRequestDetail>('GET', `/api/v1/helpdesk/tickets/${encodeURIComponent(id)}`, { signal }),
  /**
   * Adds to my request (2 to 5,000 characters, or none with files); it goes back to support, reopened if resolved.
   * 429 TOO_MANY_MESSAGES; 400 FILE_NOT_FOUND / 409 FILE_ALREADY_SENT for a file that must be added again.
   */
  /** `app`: which app the screen (`about`) is in, so support sees the right one (backend V116). */
  add: (id: string, message: string, fileIds: string[] = [], about: string | null = null) =>
    api<MyRequestDetail>('POST', `/api/v1/helpdesk/tickets/${encodeURIComponent(id)}/messages`, { body: { message, fileIds, about, app: 'CUSTOMER' } }),
}

/**
 * Write to us's picker: every open request, read when the form opens (never polled; again when the app comes back to
 * the front). The form doesn't wait for it longer than a moment (openRequests.CHECKING_MS).
 */
export function useOpenRequests(enabled: boolean) {
  return useQuery({ queryKey: helpKeys.open, queryFn: ({ signal }) => helpApi.openMine(signal), enabled, staleTime: 30_000 })
}

export function useMyRequests() {
  return useQuery({ queryKey: helpKeys.mine, queryFn: helpApi.mine })
}

/** How long the Help button's "we replied" dot trusts the list it read (it is read again after that, on focus). */
export const GLANCE_STALE_MS = 2 * 60_000

/**
 * The same list as My requests (one cache entry, one request), read for the Help button's dot and Need help's counts.
 * Never polled: read when a screen with the button opens and the copy is over 2 minutes old, or the app comes back
 * to the front (the default refetch on focus, which also honours the 2 minutes). Off while signed out or with the
 * email pending (no requests can exist then), so those screens never ask.
 */
export function useMyRequestsGlance(enabled: boolean) {
  return useQuery({ queryKey: helpKeys.mine, queryFn: helpApi.mine, enabled, staleTime: GLANCE_STALE_MS })
}

/**
 * Re-read every 30 s while open and not resolved, so support's reply shows without leaving the page. A resolved one
 * isn't polled (thousands of open pages would otherwise keep asking); it is read again when you come back to the tab.
 * A tab in the background never polls.
 */
export function useMyRequest(id: string) {
  return useQuery({
    queryKey: helpKeys.one(id),
    queryFn: () => helpApi.one(id),
    refetchInterval: (q) => (q.state.data?.ticket.status === 'RESOLVED' ? false : 30_000),
    refetchIntervalInBackground: false,
  })
}

export function useAddToRequest(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ message, fileIds }: { message: string; fileIds: string[] }) => helpApi.add(id, message, fileIds),
    // A 30 s re-read started before the send must not land after it and hide the message just sent
    onMutate: () => qc.cancelQueries({ queryKey: helpKeys.one(id) }),
    onSuccess: (detail) => {
      void qc.cancelQueries({ queryKey: helpKeys.one(id) })
      qc.setQueryData(helpKeys.one(id), detail)
      void qc.invalidateQueries({ queryKey: helpKeys.mine })
      void qc.invalidateQueries({ queryKey: helpKeys.open })
    },
  })
}
