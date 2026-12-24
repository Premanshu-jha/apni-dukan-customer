/**
 * The fake backend's salon-card calls (CustomerCardController), as the contract says. A message's card is the same
 * object without the link and the number.
 */
export interface MockCard {
  id: string
  kind: 'NEXT_VISIT' | 'BIRTHDAY'
  available: boolean
  design: number | null
  line: string | null
  words: string | null
  services: string[]
  photoUrl: string | null
  madeWithAi: boolean
  salon: { id: string; name: string; area: string; city: string }
  link: { site: string; page: 'VIDEO' | 'POST' | 'PAGE'; url: string } | null
  phone: string | null
  reported: boolean
}

const SALON = { id: 's1', name: 'Shine Unisex Salon', area: 'Sector 62', city: 'Noida' }

export const visitCard = (over: Partial<MockCard> = {}): MockCard => ({
  id: 'c1', kind: 'NEXT_VISIT', available: true, design: 1, line: 'CHAIR', words: null, services: ['Haircut', 'Beard trim'],
  photoUrl: null, madeWithAi: false, salon: SALON,
  link: { site: 'YOUTUBE', page: 'VIDEO', url: 'https://youtu.be/k3XvR8mNq2s' }, phone: '+919876500000', reported: false, ...over,
})

export const birthdayCard = (over: Partial<MockCard> = {}): MockCard =>
  visitCard({ id: 'c2', kind: 'BIRTHDAY', design: 6, line: 'WARM', services: [], link: null, phone: null, ...over })

export const takenOff = (c: MockCard): MockCard => ({ ...c, available: false, design: null, line: null, words: null, services: [], photoUrl: null, link: null, phone: null })

/** What a message carries. */
export const onMessage = ({ link: _link, phone: _phone, reported: _reported, ...card }: MockCard) => card

export class CardsMock {
  cards: MockCard[] = []
  /** Every count told, in order */
  seen: { id: string; what: string }[] = []
  reports: { id: string; reason: string }[] = []

  handle(method: string, path: string, body: any): { status: number; json?: unknown } | null {
    if (path === '/me/cards/seen' && method === 'POST') {
      this.seen.push(...body.cards)
      return { status: 204 }
    }
    const report = path.match(/^\/me\/cards\/([^/]+)\/report$/)
    const one = path.match(/^\/me\/cards\/([^/]+)$/)
    const id = report?.[1] ?? one?.[1]
    if (!id) return null
    const card = this.cards.find((c) => c.id === id)
    if (!card) return { status: 404, json: { code: 'CARD_NOT_FOUND', message: 'This card is not there.', details: {} } }
    if (report && method === 'POST') {
      this.reports.push({ id, reason: body.reason })
      card.reported = true
      // Not right to show: gone for her at once
      if (body.reason === 'NOT_RIGHT') Object.assign(card, takenOff(card))
      return { status: 200, json: { reported: true } }
    }
    return { status: 200, json: card }
  }
}
