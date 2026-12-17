import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { api } from '../../api/client'
import { ApiError } from '../../api/errors'
import { BirthdayRow } from './BirthdayRow'

vi.mock('../../api/client', () => ({ api: vi.fn() }))
const mocked = vi.mocked(api)

/** As the backend (api.md §1.7): GET the birthday or nothing, PUT → the same, DELETE 204. */
function backend(start: { month: number; day: number } | null, fail?: { method: string; error: Error }) {
  let saved = start
  mocked.mockImplementation(((method: string, _path: string, opts?: { body?: { month: number; day: number } }) => {
    if (fail && fail.method === method) return Promise.reject(fail.error)
    if (method === 'GET') return Promise.resolve(saved ?? undefined)
    if (method === 'PUT') {
      saved = opts!.body!
      return Promise.resolve(saved)
    }
    saved = null
    return Promise.resolve(undefined)
  }) as never)
}

function show() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <BirthdayRow />
    </QueryClientProvider>,
  )
  return screen.getByRole('group', { name: 'Birthday (day and month, optional)' })
}

describe('the birthday on Profile', () => {
  beforeEach(() => mocked.mockReset())

  it('loading, then none: "Not added", the policy’s line and Add (no Remove)', async () => {
    backend(null)
    const row = show()
    expect(within(row).getByText('Loading…')).toBeInTheDocument()
    expect(await within(row).findByText('Not added')).toBeInTheDocument()
    expect(within(row).getByText(/The owners of salons you visited in the last 12 months see it/)).toBeInTheDocument()
    expect(within(row).getByRole('button', { name: 'Add' })).toBeInTheDocument()
    expect(within(row).queryByRole('button', { name: 'Remove' })).toBeNull()
  })

  it('adds 29 February (February offers 29 days, a 31st picked before is cleared) and shows it', async () => {
    backend(null)
    const row = show()
    await userEvent.click(await within(row).findByRole('button', { name: 'Add' }))
    const day = within(row).getByLabelText('Day')
    const month = within(row).getByLabelText('Month')
    expect(within(row).getByRole('button', { name: 'Save' })).toBeDisabled()
    await userEvent.selectOptions(day, '31')
    await userEvent.selectOptions(month, '2')
    expect(day).toHaveValue('')
    expect(within(day).getAllByRole('option')).toHaveLength(30)
    await userEvent.selectOptions(day, '29')
    await userEvent.click(within(row).getByRole('button', { name: 'Save' }))
    expect(await within(row).findByText('29 Feb')).toBeInTheDocument()
    expect(mocked).toHaveBeenCalledWith('PUT', '/api/v1/me/birthday', { body: { month: 2, day: 29 } })
  })

  it('changes and removes one: Remove takes it away at once and says so', async () => {
    backend({ month: 7, day: 14 })
    const row = show()
    expect(await within(row).findByText('14 Jul')).toBeInTheDocument()
    await userEvent.click(within(row).getByRole('button', { name: 'Change' }))
    expect(within(row).getByLabelText('Day')).toHaveValue('14')
    expect(within(row).getByLabelText('Month')).toHaveValue('7')
    await userEvent.selectOptions(within(row).getByLabelText('Day'), '15')
    await userEvent.click(within(row).getByRole('button', { name: 'Save' }))
    expect(await within(row).findByText('15 Jul')).toBeInTheDocument()
    await userEvent.click(within(row).getByRole('button', { name: 'Remove' }))
    expect(await within(row).findByText('Birthday removed.')).toBeInTheDocument()
    expect(within(row).getByText('Not added')).toBeInTheDocument()
    expect(mocked).toHaveBeenCalledWith('DELETE', '/api/v1/me/birthday')
  })

  it('offline: saving says so and keeps the choice; removing says so and keeps the birthday', async () => {
    backend({ month: 7, day: 14 }, { method: 'PUT', error: new ApiError(0, { code: 'NETWORK', message: '' }) })
    const row = show()
    await userEvent.click(await within(row).findByRole('button', { name: 'Change' }))
    await userEvent.selectOptions(within(row).getByLabelText('Day'), '20')
    await userEvent.click(within(row).getByRole('button', { name: 'Save' }))
    expect(await within(row).findByText("You're offline or the server can't be reached. Try again.")).toBeInTheDocument()
    expect(within(row).getByLabelText('Day')).toHaveValue('20')
  })

  it('removing offline keeps it', async () => {
    backend({ month: 7, day: 14 }, { method: 'DELETE', error: new ApiError(0, { code: 'NETWORK', message: '' }) })
    const row = show()
    await userEvent.click(await within(row).findByRole('button', { name: 'Remove' }))
    expect(await within(row).findByText("You're offline or the server can't be reached. Try again.")).toBeInTheDocument()
    expect(within(row).getByText('14 Jul')).toBeInTheDocument()
  })

  it('the read failing: says so, with Try again', async () => {
    backend(null, { method: 'GET', error: new ApiError(503, { code: 'SERVICE_BUSY', message: 'Busy' }) })
    const row = show()
    expect(await within(row).findByText(/Couldn't load your birthday\./)).toBeInTheDocument()
    backend({ month: 3, day: 1 })
    await userEvent.click(within(row).getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(within(row).getByText('1 Mar')).toBeInTheDocument())
  })
})
