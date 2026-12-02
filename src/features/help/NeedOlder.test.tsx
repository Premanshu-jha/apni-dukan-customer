import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { useSession } from '../../store/session'
import { NeedOlder } from './NeedOlder'

describe('NeedOlder', () => {
  it('under a list that stops at its newest items, offers to write to us with what is wanted filled in', () => {
    useSession.setState({ status: 'signedIn', user: { id: 'u1', phone: '9000000101', name: 'Riya', email: 'r@x.in', emailVerified: true, admin: false } })
    render(
      <MemoryRouter>
        <NeedOlder note="Showing your latest 300 bookings." about="Past bookings" />
      </MemoryRouter>,
    )
    expect(screen.getByText(/Showing your latest 300 bookings\. Need an older one\?/)).toBeInTheDocument()
    const link = screen.getByRole('link', { name: 'Write to us' })
    expect(link.getAttribute('href')).toMatch(/^\/help\?/)
    expect(decodeURIComponent(link.getAttribute('href')!.replace(/\+/g, ' '))).toContain('about=Past bookings')
  })

  it('signed out, it goes to Contact', () => {
    useSession.setState({ status: 'signedOut', user: null })
    render(
      <MemoryRouter>
        <NeedOlder note="Showing your latest 30 requests." about="My requests" />
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: 'Write to us' }).getAttribute('href')).toBe('/contact')
  })
})
