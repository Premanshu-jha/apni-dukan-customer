import { useQuery } from '@tanstack/react-query'
import { api } from './client'
import { isApiError } from './errors'

/** A salon's card as it came with a message (backend: GET /me/notifications, `card`). */
export interface MessageCard {
  id: string
  kind: 'NEXT_VISIT' | 'BIRTHDAY'
  /** false: the card can't be shown any more (design, words and photo are then null); only the message stands */
  available: boolean
  design: number | null
  line: string | null
  words: string | null
  /** The salon's top services, as the salon named them */
  services: string[]
  photoUrl: string | null
  madeWithAi: boolean
  salon: { id: string; name: string; area: string | null; city: string | null }
}

export interface CardLink {
  site: string
  page: 'VIDEO' | 'POST' | 'PAGE'
  url: string
}

/** GET /me/cards/{id}: the card, and what may change after it was sent. */
export interface OpenCard extends MessageCard {
  link: CardLink | null
  phone: string | null
  reported: boolean
}

export type ReportReason = 'NOT_RIGHT' | 'SOMETHING_ELSE'

export const cardsApi = {
  seen: (cards: { id: string; what: string }[]) => api<void>('POST', '/api/v1/me/cards/seen', { body: { cards } }),
  report: (id: string, reason: ReportReason) =>
    api<{ reported: boolean }>('POST', `/api/v1/me/cards/${encodeURIComponent(id)}/report`, { body: { reason } }),
}

export const cardKey = (id: string) => ['card', id] as const

/** Always read again when it is opened: the link and the number may have gone, and photo links run out. */
export function useCard(id: string | null) {
  return useQuery({
    queryKey: cardKey(id ?? ''),
    // null: no such card (or a server without cards): the salon's page shows as it did before
    queryFn: async () => {
      try {
        return (await api<OpenCard | null | undefined>('GET', `/api/v1/me/cards/${encodeURIComponent(id!)}`)) ?? null
      } catch (e) {
        if (isApiError(e, 'CARD_NOT_FOUND') || isApiError(e, 'NOT_FOUND')) return null
        throw e
      }
    },
    enabled: id !== null,
    staleTime: 0,
    retry: false,
    // Without internet it fails at once (and says so) instead of waiting
    networkMode: 'always',
  })
}
