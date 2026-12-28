import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { authApi } from '../../api/auth'
import { ApiError } from '../../api/errors'
import type { User } from '../../api/types'
import { resetLanguageForTests, setLanguage } from '../../i18n'
import { useSession } from '../../store/session'
import { AgreeStep } from './AgreeStep'

const user: User = {
  id: 'u1', phone: '9848012345', name: null, email: null, emailVerified: false, admin: false,
  consentNeeded: true, policyVersion: '2026-12-03',
}

/** The policy screen, standing in: its Back returns to the agree screen (drawn again). */
function Back() {
  const navigate = useNavigate()
  return <button onClick={() => navigate(-1)}>back from privacy</button>
}

function open(who: User = user) {
  useSession.setState({ status: 'signedIn', user: who })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/welcome/agree']}>
        <Routes>
          <Route path="/welcome/agree" element={<AgreeStep />} />
          <Route path="/welcome/name" element={<p>name screen</p>} />
          <Route path="/" element={<p>home screen</p>} />
          <Route path="/signin" element={<p>sign-in screen</p>} />
          <Route path="/privacy" element={<Back />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('AgreeStep', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    resetLanguageForTests()
  })

  it('needs the 18+ tick, then agrees to the version the backend gave and goes on to the name', async () => {
    const agree = vi.spyOn(authApi, 'agree').mockResolvedValue({ ...user, consentNeeded: false })
    open()
    expect(screen.getByRole('heading', { name: 'Before you start' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute('href', '/privacy')
    expect(screen.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms')
    const go = screen.getByRole('button', { name: 'Agree and continue' })
    expect(go).toBeDisabled()
    await userEvent.click(screen.getByRole('checkbox', { name: /I am 18 or older/ }))
    await userEvent.click(go)
    expect(agree).toHaveBeenCalledWith('2026-12-03')
    expect(await screen.findByText('name screen')).toBeInTheDocument()
    expect(useSession.getState().user?.consentNeeded).toBe(false)
  })

  it('someone who already uses Clozest is told the policy changed, and when; agreeing goes Home', async () => {
    vi.spyOn(authApi, 'agree').mockResolvedValue({ ...user, name: 'Riya', consentNeeded: false })
    open({ ...user, name: 'Riya' })
    expect(screen.getByRole('heading', { name: 'Our privacy policy changed' })).toBeInTheDocument()
    expect(screen.getByText(/It changed on 3 December 2026, and so did the Terms\. Please read both/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('checkbox'))
    await userEvent.click(screen.getByRole('button', { name: 'Agree and continue' }))
    expect(await screen.findByText('home screen')).toBeInTheDocument()
  })

  it('409 POLICY_CHANGED: reads the new version, clears the tick and asks again', async () => {
    const agree = vi.spyOn(authApi, 'agree')
      .mockRejectedValueOnce(new ApiError(409, { code: 'POLICY_CHANGED', message: 'The privacy policy changed.', details: { version: '2026-12-28' } }))
      .mockResolvedValueOnce({ ...user, consentNeeded: false })
    vi.spyOn(authApi, 'me').mockResolvedValue({ ...user, policyVersion: '2026-12-28' })
    open()
    await userEvent.click(screen.getByRole('checkbox'))
    await userEvent.click(screen.getByRole('button', { name: 'Agree and continue' }))
    expect(await screen.findByText(/The policy changed just now/)).toBeInTheDocument()
    expect(screen.getByRole('checkbox')).not.toBeChecked()
    await userEvent.click(screen.getByRole('checkbox'))
    await userEvent.click(screen.getByRole('button', { name: 'Agree and continue' }))
    expect(agree).toHaveBeenLastCalledWith('2026-12-28')
    expect(await screen.findByText('name screen')).toBeInTheDocument()
  })

  it('keeps the tick while the person reads the policy and comes back', async () => {
    open()
    await userEvent.click(screen.getByRole('checkbox'))
    await userEvent.click(screen.getByRole('link', { name: 'Privacy policy' }))
    await userEvent.click(await screen.findByRole('button', { name: 'back from privacy' }))
    expect(await screen.findByRole('checkbox')).toBeChecked()
    expect(screen.getByRole('button', { name: 'Agree and continue' })).toBeEnabled()
  })

  it('a tick is never carried to another version of the policy, or past a sign-out', async () => {
    open()
    await userEvent.click(screen.getByRole('checkbox'))
    cleanup()
    open({ ...user, policyVersion: '2026-12-28' })
    expect(screen.getByRole('checkbox')).not.toBeChecked()
    await userEvent.click(screen.getByRole('checkbox'))
    cleanup()
    useSession.setState({ status: 'signedOut', user: null })
    open({ ...user, policyVersion: '2026-12-28' })
    expect(screen.getByRole('checkbox')).not.toBeChecked()
  })

  it('"Not now" that fails (offline) says why and can be tapped again', async () => {
    vi.spyOn(authApi, 'logout').mockResolvedValue(undefined)
    const signOut = await import('../profile/signOut')
    vi.spyOn(signOut, 'signOutHere').mockRejectedValueOnce(new ApiError(0, { code: 'NETWORK', message: '' }))
    open()
    await userEvent.click(screen.getByRole('button', { name: 'Not now: sign out' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Not now: sign out' })).toBeEnabled()
  })

  it('"Not now" signs out', async () => {
    vi.spyOn(authApi, 'logout').mockResolvedValue(undefined)
    open()
    await userEvent.click(screen.getByRole('button', { name: 'Not now: sign out' }))
    expect(await screen.findByText('sign-in screen')).toBeInTheDocument()
    expect(useSession.getState().status).toBe('signedOut')
  })

  it('says three things, in order, and nothing of ads', () => {
    open()
    const points = screen.getAllByRole('listitem').map((li) => li.textContent)
    expect(points).toHaveLength(3)
    expect(points[0]).toMatch(/We never sell them\. The salons you book see your name and number\.$/)
    expect(points[1]).toBe('Google shows the maps and finds addresses. For that it gets your location, but not your name or number. Before the first Directions we ask you again.')
    // Not "at any time": the server refuses close to a booking, and while booking is paused
    expect(points[2]).toMatch(/^You can delete your account from You\. /)
    expect(points.join(' ')).not.toMatch(/\bads?\b/i)
  })

  it('in Hindi, the words are Hindi and the profile tab is named as the app names it', async () => {
    const read = (area: string) =>
      JSON.parse(readFileSync(join(process.cwd(), `src/i18n/hi/${area}.json`), 'utf8')) as Record<string, string>
    await act(async () => {
      await setLanguage('hi')
    })
    open()
    expect(screen.getByRole('button', { name: read('auth').agreeButton })).toBeInTheDocument()
    expect(screen.getByText(read('auth').agreePoint3.replace('{tab}', read('app').tabProfile))).toBeInTheDocument()
  })
})
