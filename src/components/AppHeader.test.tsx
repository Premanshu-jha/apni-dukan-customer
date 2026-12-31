import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { Bare, Shell } from '../app/Shell'
import { useSession } from '../store/session'
import { Page } from './ui'

function at(path: string) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<Shell />}>
            <Route index element={<p>Home screen</p>} />
            <Route path="/bookings" element={<p>Bookings screen</p>} />
            <Route path="/profile" element={<p>Profile screen</p>} />
          </Route>
          <Route element={<Bare />}>
            <Route path="/salons/:id" element={<p>Salon screen</p>} />
            <Route path="/bookings/:id" element={<Page title="Booking K7M2QX" back>Booking screen</Page>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('AppHeader, the top bar of the tab screens', () => {
  beforeEach(() => {
    // The bell asks for the unread count: never answered here
    vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise(() => {}))
    useSession.setState({ status: 'signedIn', user: { id: 'u1', name: 'riya Sharma' } } as never)
  })
  afterEach(() => vi.restoreAllMocks())

  it.each(['/', '/bookings', '/profile'])('is on the tab screen %s', (path) => {
    at(path)
    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByText('Near You. For You.')).toBeVisible()
  })

  it('is not on inner screens (they keep their own bar)', () => {
    at('/salons/s1')
    expect(screen.getByText('Salon screen')).toBeInTheDocument()
    expect(screen.queryByText('Near You. For You.')).not.toBeInTheDocument()
  })

  it('has the language, Help and the bell, each named for screen readers', () => {
    at('/bookings')
    const bar = screen.getByRole('banner')
    expect(bar.querySelector('img[src="/brand/logo-on-dark.svg"]')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Language: English' })).toHaveTextContent('EN')
    expect(screen.getByRole('link', { name: 'Help' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Messages' })).toHaveAttribute('href', '/notifications')
  })

  it('the logo opens Home', async () => {
    at('/bookings')
    await userEvent.click(screen.getByRole('link', { name: /Clozest/ }))
    expect(screen.getByText('Home screen')).toBeInTheDocument()
  })

  it.each([
    ['no name yet', null, ''],
    ['a blank name', '   ', ''],
    ['a very long name', 'Venkata Satyanarayana Murthy Garu Of Kondapur', 'V'],
    ['a name in Telugu', 'వెంకట', 'వ'],
    ['a name starting with an emoji', '😀 Riya', '😀'],
  ])('the initial with %s', (_, name, initial) => {
    useSession.setState({ status: 'signedIn', user: { id: 'u1', name } } as never)
    const { container } = at('/')
    expect(container.querySelector('header a[href="/profile"]')).toHaveTextContent(initial)
    // No letter to show: the person's icon, never an empty circle
    if (!initial) expect(container.querySelector('header a[href="/profile"] svg')).not.toBeNull()
  })

  it('an inner screen keeps its own bar with Help, and no top bar', () => {
    at('/bookings/b1')
    expect(screen.getByRole('heading', { name: 'Booking K7M2QX' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Help' })).toHaveLength(1)
    expect(screen.queryByText('Near You. For You.')).not.toBeInTheDocument()
  })

  it('one Help and one bell on a tab screen (none left in the screen itself)', () => {
    at('/')
    expect(screen.getAllByRole('link', { name: 'Help' })).toHaveLength(1)
    expect(screen.getAllByRole('link', { name: 'Messages' })).toHaveLength(1)
  })

  it('shows the initial of the name, a shortcut to You that screen readers skip (the You tab is theirs)', () => {
    const { container } = at('/')
    const avatar = container.querySelector('header a[href="/profile"]')!
    expect(avatar).toHaveTextContent(/^R$/)
    expect(avatar).toHaveAttribute('aria-hidden', 'true')
    expect(avatar).toHaveAttribute('tabindex', '-1')
    expect(screen.getByRole('link', { name: 'You' })).toBeInTheDocument()
  })

  it('the active tab is underlined and in bold', () => {
    at('/bookings')
    const active = screen.getByRole('link', { name: 'Bookings' })
    expect(active).toHaveClass('font-semibold', 'text-link')
    // One line for the whole bar, at the active tab's place
    const lines = document.querySelectorAll('nav .bg-link')
    expect(lines).toHaveLength(1)
    expect(lines[0]).toHaveAttribute('data-marker', active.querySelector('[data-mark]')!.getAttribute('data-mark'))
    expect(lines[0]).not.toHaveAttribute('data-marker', screen.getByRole('link', { name: 'Home' }).querySelector('[data-mark]')!.getAttribute('data-mark'))
    expect(lines[0]).toBeVisible()
  })
})
