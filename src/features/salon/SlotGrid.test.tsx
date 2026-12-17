import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { api } from '../../api/client'
import type { Slot, Slots } from '../../api/types'
import { SlotGrid } from './SlotGrid'

vi.mock('../../api/client', () => ({ api: vi.fn() }))
const mocked = vi.mocked(api)
// jsdom joins the time and its end without the space a browser reads between them: names are matched with \s*

const slot = (time: string, pricePaise: number, rewardTotalPaise: number | null, listPricePaise: number | null = null): Slot => ({
  startAt: `2030-01-10T${time}:00+05:30`,
  time,
  lateCancelFrom: new Date(Date.parse(`2030-01-10T${time}:00+05:30`) - 3600_000).toISOString(),
  pricePaise,
  listPricePaise,
  rewardTotalPaise,
})

/** The free times answer, as BookingResponses.Slots sends it; every other read (my bookings) is empty. */
function answer(slots: Partial<Slots>) {
  mocked.mockImplementation((_m: string, path: string) =>
    Promise.resolve(String(path ?? '').includes('/availability')
      ? { date: '2030-01-10', durationMinutes: 30, freeCancelMinutes: 10, starts: [], days: [], reward: null, ...slots }
      : []) as never)
}

function show(props: { moving?: string; selected?: string | null } = {}) {
  const onPick = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <SlotGrid salonId="s1" serviceIds={['v1']} date="2030-01-10" selected={props.selected ?? null} onPick={onPick} moving={props.moving} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return onPick
}

describe('the free times with a loyalty reward', () => {
  beforeEach(() => mocked.mockReset())

  it("shows the time's price struck and the backend's total with the reward beside it, only at the times it lowers", async () => {
    answer({
      reward: { percent: 50 },
      starts: [slot('10:00', 20000, 10000), slot('14:00', 15000, null, 20000)],
    })
    const onPick = show()
    expect(await screen.findByText('Your loyalty reward: 50% off')).toBeInTheDocument()
    const ten = screen.getByRole('button', { name: /^10:00 AM\s*to 10:30 AM, ₹100 with your reward, instead of ₹200$/ })
    expect(within(ten).getByText('₹200').tagName).toBe('S')
    expect(within(ten).getByText('₹100')).toBeInTheDocument()
    // The offer is lower here: the reward lowers nothing, so no reward price on this time (the offer's % mark stays)
    const two = screen.getByRole('button', { name: /^2:00 PM\s*to 2:30 PM, offer price$/ })
    expect(within(two).queryByText(/₹/)).toBeNull()
    // Picking a time carries the backend's figures exactly, nothing worked out
    ten.click()
    expect(onPick).toHaveBeenCalledWith(expect.any(String), expect.anything(), {
      startAt: '2030-01-10T10:00:00+05:30', pricePaise: 20000, listPricePaise: null, rewardTotalPaise: 10000, rewardPercent: 50,
    })
  })

  it('no reward: no line and no prices on the times', async () => {
    answer({ starts: [slot('10:00', 20000, null)] })
    show()
    expect(await screen.findByRole('button', { name: /^10:00 AM\s*to 10:30 AM$/ })).toBeInTheDocument()
    expect(screen.queryByText(/loyalty reward/)).toBeNull()
    expect(screen.queryByText(/₹/)).toBeNull()
  })

  it('a reward that lowers nothing at any time shown: no line naming it (the confirm screen says it is kept)', async () => {
    answer({ reward: { percent: 10 }, starts: [slot('14:00', 15000, null, 20000)] })
    show()
    expect(await screen.findByRole('button', { name: /^2:00 PM/ })).toBeInTheDocument()
    expect(screen.queryByText(/loyalty reward/)).toBeNull()
  })

  it("moving a booking: the backend sends both as null and nothing of the reward shows", async () => {
    answer({ reward: null, starts: [slot('10:00', 20000, null)] })
    show({ moving: 'b1' })
    expect(await screen.findByRole('button', { name: /^10:00 AM/ })).toBeInTheDocument()
    expect(mocked.mock.calls.some((c) => String(c[1] ?? '').includes('moving=b1'))).toBe(true)
    expect(screen.queryByText(/loyalty reward|₹/)).toBeNull()
  })
})
