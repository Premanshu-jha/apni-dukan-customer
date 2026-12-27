import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import type { Booking, CantFind } from '../../api/types'
import { LostCard } from './LostCard'
import type { Lost } from './lost'

const START = Date.parse('2026-12-26T11:30:00Z')
const at = (minutes: number) => new Date(START + minutes * 60_000).toISOString()
const none: CantFind = { state: 'NONE', canSend: false, sendFrom: at(-30), sendUntil: at(10), sentAt: null, seenAt: null, answeredAt: null, noAnswerAt: null, canSendAgain: false, wontCount: true, canMoveLater: false }
const SILENT = "The salon didn't answer, so this doesn't count as missed."
const PLAIN = "This doesn't count as missed."

function show(cantFind: Partial<CantFind>, salonSaysYes = false) {
  const booking = { id: 'b1', salonId: 's1', status: 'NO_SHOW', salonSaysYes, cantFind: { ...none, ...cantFind } } as Booking
  const lost: Lost = { view: 'overWontCount', busy: false, problem: null, send: () => {} } as never
  render(
    <MemoryRouter>
      <LostCard booking={booking} lost={lost} now={START + 30 * 60_000} landmark={null} phone={null} />
    </MemoryRouter>,
  )
}

// R1: since our team can take a "missed" away, "it won't count" doesn't mean the salon was silent
describe('a booking that does not count as missed', () => {
  it('says the salon didn’t answer only when something was sent and nobody did', () => {
    show({ state: 'ENDED', sentAt: at(-5) })
    expect(screen.getByRole('status')).toHaveTextContent(SILENT)
  })
  it('the salon had answered: nothing is said about its answer', () => {
    show({ state: 'ENDED', sentAt: at(-5), answeredAt: at(-3) })
    expect(screen.getByRole('status')).toHaveTextContent(PLAIN)
    expect(screen.queryByText(SILENT)).toBeNull()
  })
  it('nothing was ever sent: the same', () => {
    show({})
    expect(screen.getByRole('status')).toHaveTextContent(PLAIN)
    expect(screen.queryByText(SILENT)).toBeNull()
  })
  it('given to somebody else, saying they agreed: the same, also unanswered', () => {
    show({ state: 'ENDED', sentAt: at(-5) }, true)
    expect(screen.getByRole('status')).toHaveTextContent(PLAIN)
  })
})
