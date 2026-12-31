import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { api } from '../../api/client'
import type { Offer, Slot, Slots } from '../../api/types'
import { tick } from '../../lib/tick'
import { SlotGrid } from './SlotGrid'

vi.mock('../../api/client', () => ({ api: vi.fn() }))
vi.mock('../../lib/tick', () => ({ tick: vi.fn() }))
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
    const ten = screen.getByRole('button', { name: /^10:00\sAM\s*to 10:30\sAM, ₹100 with your reward, instead of ₹200$/ })
    expect(within(ten).getByText('₹200').tagName).toBe('S')
    expect(within(ten).getByText('₹100')).toBeInTheDocument()
    // The offer is lower here: the reward lowers nothing, so no reward price on this time (no mark on an offer time either: it is a plain price)
    const two = screen.getByRole('button', { name: /^2:00\sPM\s*to 2:30\sPM$/ })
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
    expect(await screen.findByRole('button', { name: /^10:00\sAM\s*to 10:30\sAM$/ })).toBeInTheDocument()
    expect(screen.queryByText(/loyalty reward/)).toBeNull()
    expect(screen.queryByText(/₹/)).toBeNull()
  })

  it('a reward that lowers nothing at any time shown: no line naming it (the confirm screen says it is kept)', async () => {
    answer({ reward: { percent: 10 }, starts: [slot('14:00', 15000, null, 20000)] })
    show()
    expect(await screen.findByRole('button', { name: /^2:00\sPM/ })).toBeInTheDocument()
    expect(screen.queryByText(/loyalty reward/)).toBeNull()
  })

  it("moving a booking: the backend sends both as null and nothing of the reward shows", async () => {
    answer({ reward: null, starts: [slot('10:00', 20000, null)] })
    show({ moving: 'b1' })
    expect(await screen.findByRole('button', { name: /^10:00\sAM/ })).toBeInTheDocument()
    expect(mocked.mock.calls.some((c) => String(c[1] ?? '').includes('moving=b1'))).toBe(true)
    expect(screen.queryByText(/loyalty reward|₹/)).toBeNull()
  })
})

describe("the free times in an offer's hours", () => {
  beforeEach(() => mocked.mockReset())

  const offer = (id: string, from: string, until: string): Offer => ({ id, percentOff: 20, allServices: true, serviceIds: [], startsOn: '2030-01-10', endsOn: '2030-01-10', from, until })
  const at = (time: string, pricePaise: number, offerIds: string[], more: Partial<Slot> = {}): Slot => ({ ...slot(time, pricePaise, null), rewardServiceIds: [], offerIds, ...more })

  function showWith(offers: Offer[], starts: Slot[], reward: { percent: number } | null = null) {
    answer({ reward, starts })
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <SlotGrid salonId="s1" serviceIds={['v1', 'v2']} date="2030-01-10" selected={null} onPick={vi.fn()} offers={offers} />
        </MemoryRouter>
      </QueryClientProvider>,
    )
  }

  it('says no price for hours whose times cost differently (two offers in one day)', async () => {
    showWith([offer('a', '10:00', '16:00'), offer('b', '13:00', '18:00')], [at('10:00', 26000, ['a']), at('14:00', 25000, ['a', 'b']), at('17:00', 29000, ['b'])])
    expect(await screen.findByRole('button', { name: /^10:00\sAM/ })).toBeInTheDocument()
    expect(screen.queryByText(/: ₹/)).toBeNull()
  })

  it('says the amount with the reward, and crosses out no offer total on a time', async () => {
    showWith([offer('a', '13:00', '16:00')], [at('14:00', 18000, ['a'], { rewardTotalPaise: 13000, lowestTotalPaise: 25000 })], { percent: 50 })
    expect(await screen.findByText('1:00 PM to 4:00 PM: ₹130.')).toBeInTheDocument()
    expect(document.querySelector('s')).toBeNull()
    expect(within(screen.getByRole('button', { name: /^2:00\sPM/ })).getByText('₹130')).toBeInTheDocument()
  })

  it("crosses out nothing when the reward beats the offer on every service (the time's price is the offer's)", async () => {
    showWith([offer('a', '13:00', '16:00')], [at('14:00', 24000, [], { listPricePaise: 30000, rewardTotalPaise: 15000 })], { percent: 50 })
    expect(within(await screen.findByRole('button', { name: /^2:00\sPM/ })).getByText('₹150')).toBeInTheDocument()
    expect(document.querySelector('s')).toBeNull()
  })
})

it('the light tick: for another time than the one picked, after it is picked; not for the same one, nor when the screen opens', async () => {
  answer({ starts: [slot('10:00', 20000, null), slot('11:00', 20000, null)] })
  const onPick = show({ selected: '2030-01-10T10:00:00+05:30' })
  const ten = await screen.findByRole('button', { name: /^10:00/ })
  expect(tick).not.toHaveBeenCalled()
  fireEvent.click(ten)
  expect(tick).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: /^11:00/ }))
  expect(tick).toHaveBeenCalledTimes(1)
  expect(onPick.mock.invocationCallOrder.at(-1)).toBeLessThan(vi.mocked(tick).mock.invocationCallOrder[0])
})
