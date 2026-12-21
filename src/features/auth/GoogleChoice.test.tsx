import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { authApi } from '../../api/auth'
import { ApiError } from '../../api/errors'
import { forgetGoogleNonce, GoogleChoice, type GoogleProblem } from './GoogleChoice'
import * as google from '../../lib/googleSignIn'

vi.mock('../../api/auth', () => ({ authApi: { googleStart: vi.fn(), googleVerify: vi.fn() } }))
vi.mock('../../lib/platform', () => ({ isApp: () => true }))
vi.mock('../../lib/googleSignIn', async (orig) => ({
  ...(await orig<typeof google>()),
  googleFits: vi.fn(),
  nativeIdToken: vi.fn(),
}))

const user = { id: 'u1', phone: '9848012345', name: 'Riya', email: 'asha@gmail.com', emailVerified: true, admin: false, language: null }
const fits = vi.mocked(google.googleFits)
const token = vi.mocked(google.nativeIdToken)
const start = vi.mocked(authApi.googleStart)
const verify = vi.mocked(authApi.googleVerify)

function show() {
  const done = vi.fn()
  const problem = vi.fn<(p: GoogleProblem | null) => void>()
  const shown = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <GoogleChoice onDone={done} onProblem={problem} onShown={shown} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { done, problem, shown }
}

describe('Continue with Google in the app', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    forgetGoogleNonce()
    fits.mockResolvedValue(true)
    start.mockResolvedValue({ nonce: 'n1', expiresAt: new Date(Date.now() + 600_000).toISOString() })
  })

  it('shows the button with its two lines once the server has given a number; a tap sends the token', async () => {
    token.mockResolvedValue('h.' + btoa(JSON.stringify({ email: 'asha@gmail.com' })) + '.s')
    verify.mockResolvedValue(user)
    const { done, shown } = show()
    const button = await screen.findByRole('button', { name: 'Continue with Google' })
    await waitFor(() => expect(shown).toHaveBeenLastCalledWith(true))
    expect(screen.getByText('One tap. No code to type. We take only your email address from Google.')).toBeInTheDocument()
    await userEvent.click(button)
    await waitFor(() => expect(done).toHaveBeenCalledWith(user))
    expect(token).toHaveBeenCalledWith('n1')
    expect(verify).toHaveBeenCalledTimes(1)
  })

  it('shows nothing when Google cannot answer here: not set up, an old app, or the server off', async () => {
    fits.mockResolvedValue(false)
    const first = show()
    await waitFor(() => expect(first.shown).toHaveBeenLastCalledWith(false))
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(start).not.toHaveBeenCalled()
  })

  it('the server being off (503) leaves no button', async () => {
    start.mockRejectedValue(new ApiError(503, { code: 'GOOGLE_SIGN_IN_OFF', message: 'off' }))
    const { shown } = show()
    await waitFor(() => expect(shown).toHaveBeenLastCalledWith(false))
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('a closed window is a calm note and the button stays', async () => {
    token.mockRejectedValue(new google.GoogleClosed())
    const { problem } = show()
    await userEvent.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    await waitFor(() => expect(problem).toHaveBeenCalledWith({ kind: 'closed' }))
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeInTheDocument()
  })

  it('Google not answering on this phone: the note, and the button goes', async () => {
    token.mockRejectedValue(new google.GoogleUnavailable())
    const { problem } = show()
    await userEvent.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    await waitFor(() => expect(problem).toHaveBeenCalledWith({ kind: 'failed' }))
    await waitFor(() => expect(screen.queryByRole('button')).not.toBeInTheDocument())
  })

  it("an email that is another account's names that email (read from the token, for display only)", async () => {
    token.mockResolvedValue('h.' + btoa(JSON.stringify({ email: 'asha.k@gmail.com' })).replace(/=+$/, '') + '.s')
    verify.mockRejectedValue(new ApiError(409, { code: 'EMAIL_IN_USE', message: 'in use' }))
    const { problem } = show()
    await userEvent.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    await waitFor(() => expect(problem).toHaveBeenCalledWith({ kind: 'taken', email: 'asha.k@gmail.com' }))
  })

  it('a token the server refuses asks for a new number next time', async () => {
    token.mockResolvedValue('h.e30.s')
    verify.mockRejectedValue(new ApiError(400, { code: 'GOOGLE_TOKEN_INVALID', message: 'no' }))
    const { problem } = show()
    await userEvent.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    await waitFor(() => expect(problem).toHaveBeenCalledWith({ kind: 'failed' }))
    start.mockResolvedValue({ nonce: 'n2', expiresAt: new Date(Date.now() + 600_000).toISOString() })
    token.mockResolvedValue('h.' + btoa(JSON.stringify({ email: 'a@gmail.com' })) + '.s')
    verify.mockResolvedValue(user)
    await userEvent.click(screen.getByRole('button', { name: 'Continue with Google' }))
    await waitFor(() => expect(token).toHaveBeenLastCalledWith('n2'))
  })
})

describe('the email in a token', () => {
  it('is read for display, and a broken token says nothing', () => {
    expect(google.emailInToken('a.' + btoa(JSON.stringify({ email: 'x@y.in' })) + '.c')).toBe('x@y.in')
    expect(google.emailInToken('nonsense')).toBeNull()
    expect(google.emailInToken('a.e30.c')).toBeNull()
  })
})

describe('Continue with Google on Change email (the phone code goes with the token)', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    forgetGoogleNonce()
    fits.mockResolvedValue(true)
    start.mockResolvedValue({ nonce: 'n1', expiresAt: new Date(Date.now() + 600_000).toISOString() })
    token.mockResolvedValue('h.' + btoa(JSON.stringify({ email: 'new@gmail.com' })) + '.s')
  })

  function showWithPhone(phoneCode: string | undefined) {
    const done = vi.fn()
    const problem = vi.fn<(p: GoogleProblem | null) => void>()
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <GoogleChoice onDone={done} onProblem={problem} onShown={vi.fn()} phoneCode={phoneCode} />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    return { done, problem }
  }

  it('sends the SMS code with the token', async () => {
    verify.mockResolvedValue(user)
    const { done } = showWithPhone('123456')
    await userEvent.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    await waitFor(() => expect(done).toHaveBeenCalledWith(user))
    expect(verify).toHaveBeenCalledWith(expect.any(String), '123456')
  })

  it.each(['PHONE_CODE_REQUIRED', 'WRONG_CODE', 'CODE_EXPIRED', 'TOO_MANY_ATTEMPTS'])('%s: the phone step is asked again, with the error', async (code) => {
    const error = new ApiError(code === 'PHONE_CODE_REQUIRED' ? 403 : 400, { code, message: 'x' })
    verify.mockRejectedValue(error)
    const { problem } = showWithPhone('123456')
    await userEvent.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    await waitFor(() => expect(problem).toHaveBeenCalledWith({ kind: 'phone', error }))
  })

  it('without a phone code (the email step), the same answers are not taken for the phone step', async () => {
    verify.mockRejectedValue(new ApiError(403, { code: 'PHONE_CODE_REQUIRED', message: 'x' }))
    const { problem } = showWithPhone(undefined)
    await userEvent.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    await waitFor(() => expect(problem).toHaveBeenCalledWith(expect.objectContaining({ kind: 'other' })))
  })
})
