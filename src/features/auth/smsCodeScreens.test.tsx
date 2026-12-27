import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router'
import { CodeStep } from './CodeStep'
import { PhoneStep } from './PhoneStep'
import { RecoverStep } from './RecoverStep'
import { ChangePhone } from '../profile/ChangePhone'
import { ChangeEmail } from '../profile/ChangeEmail'
import { DeleteAccount } from '../profile/DeleteAccount'
import { useSession } from '../../store/session'

/** The Android app's SMS code (src/lib/smsCode.ts), as the screens use it: what they called, and the SMS to hand over. */
const sms = vi.hoisted(() => ({
  calls: [] as string[],
  onCode: null as null | ((code: string) => void),
  length: 0,
}))
vi.mock('../../lib/smsCode', () => ({
  listenForSmsCode: async () => {
    sms.calls.push('listen')
  },
  stopListeningForSmsCode: () => {
    sms.calls.push('stop')
  },
  useSmsCode: (length: number, onCode: (code: string) => void) => {
    sms.length = length
    sms.onCode = onCode
  },
}))

const api = vi.hoisted(() => ({
  verify: [] as string[],
  secondCodeTo: 'EMAIL' as 'EMAIL' | 'PHONE',
  smsBeforeAnswer: null as string | null,
}))
vi.mock('../../api/auth', () => ({
  authApi: {
    sendCode: async () => {
      sms.calls.push('send')
    },
    verifyCode: async (_phone: string, code: string) => {
      api.verify.push(code)
      return new Promise(() => {})
    },
    startRecovery: async () => {
      sms.calls.push('send')
    },
    me: async () => ({ customersSeePhone: false }),
    sendPhoneChangeCode: async () => {
      sms.calls.push('send')
      // The SMS Retriever can bring the code before the send's answer
      if (api.smsBeforeAnswer) sms.onCode!(api.smsBeforeAnswer)
      return { secondCodeTo: api.secondCodeTo, sentTo: api.secondCodeTo === 'EMAIL' ? 'r***@gmail.com' : 'ending 2345' }
    },
    sendChangeEmailPhoneCode: async () => {
      sms.calls.push('send')
    },
    sendDeleteCode: async () => {
      sms.calls.push('send')
    },
  },
}))

const TEMPLATE_CODE = '482913'

function codeScreen() {
  render(
    <MemoryRouter initialEntries={[{ pathname: '/signin/code', state: { phone: '9848012345' } }]}>
      <Routes>
        <Route path="/signin/code" element={<CodeStep />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  sms.calls = []
  sms.onCode = null
  api.verify = []
  api.secondCodeTo = 'EMAIL'
  api.smsBeforeAnswer = null
})

describe('the code from the SMS (Android app)', () => {
  it('sign-in: listening starts before the code is sent', async () => {
    render(
      <MemoryRouter>
        <PhoneStep />
      </MemoryRouter>,
    )
    await userEvent.type(screen.getByLabelText('Mobile number'), '98480 12345')
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }))
    await waitFor(() => expect(sms.calls).toEqual(['listen', 'send']))
  })

  it('sign-in: the code fills the box and is checked at once, as when the last digit is typed', async () => {
    codeScreen()
    expect(sms.length).toBe(6)
    act(() => sms.onCode!(TEMPLATE_CODE))
    expect(screen.getByLabelText('Code')).toHaveValue(TEMPLATE_CODE)
    expect(api.verify).toEqual([TEMPLATE_CODE])
  })

  it('sign-in: a code typed in full and being checked stays; a second SMS changes nothing', async () => {
    codeScreen()
    await userEvent.type(screen.getByLabelText('Code'), '111111')
    act(() => sms.onCode!(TEMPLATE_CODE))
    expect(screen.getByLabelText('Code')).toHaveValue('111111')
    expect(api.verify).toEqual(['111111'])
  })

  it('sign-in: a part typed is replaced by the code the person allowed', async () => {
    codeScreen()
    await userEvent.type(screen.getByLabelText('Code'), '48')
    act(() => sms.onCode!(TEMPLATE_CODE))
    expect(screen.getByLabelText('Code')).toHaveValue(TEMPLATE_CODE)
  })

  it('sign-in: typing by hand works as before (nothing allowed, timed out or denied)', async () => {
    codeScreen()
    await userEvent.type(screen.getByLabelText('Code'), '654321')
    expect(api.verify).toEqual(['654321'])
  })

  it('recovery: the SMS code goes into the SMS box only, never the email one', async () => {
    useSession.setState({ status: 'signedOut', user: null } as never)
    render(
      <MemoryRouter>
        <RecoverStep />
      </MemoryRouter>,
    )
    await userEvent.type(screen.getByLabelText(/email/i), 'riya@example.com')
    await userEvent.type(screen.getByLabelText(/mobile/i), '98480 12345')
    await userEvent.click(screen.getByRole('button', { name: /send|continue|next/i }))
    await waitFor(() => expect(sms.calls).toEqual(['listen', 'send']))
    act(() => sms.onCode!(TEMPLATE_CODE))
    const boxes = screen.getAllByRole('textbox').filter((b) => b.getAttribute('autocomplete') === 'one-time-code')
    expect(boxes.map((b) => (b as HTMLInputElement).value)).toEqual(['', TEMPLATE_CODE])
  })

  it.each([
    ['an email that is verified (second code by email)', true, 'EMAIL', ['listen', 'send']],
    ['an email verified, but the backend sent the second code by SMS after all', true, 'PHONE', ['listen', 'send', 'stop']],
    ['no verified email (two SMS: either could be offered)', false, 'PHONE', ['send']],
  ] as const)('phone change with %s', async (_, emailVerified, secondCodeTo, calls) => {
    api.secondCodeTo = secondCodeTo
    useSession.setState({
      status: 'signedIn',
      user: { id: 'u1', phone: '9848012345', name: 'Riya', email: 'riya@example.com', emailVerified, admin: false },
    } as never)
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <ChangePhone />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    await userEvent.type(screen.getByLabelText('New mobile number'), '90000 12345')
    await userEvent.click(screen.getByRole('button', { name: 'Send codes' }))
    await waitFor(() => expect(sms.calls).toEqual(calls))
    act(() => sms.onCode!(TEMPLATE_CODE))
    expect(screen.getByLabelText('Code sent to the new number')).toHaveValue(TEMPLATE_CODE)
    const boxes = screen.getAllByRole('textbox').filter((b) => b.getAttribute('autocomplete') === 'one-time-code')
    expect((boxes[1] as HTMLInputElement).value).toBe('')
  })

  it('phone change: a code that came before the send answered stays in the box', async () => {
    api.smsBeforeAnswer = TEMPLATE_CODE
    useSession.setState({
      status: 'signedIn',
      user: { id: 'u1', phone: '9848012345', name: 'Riya', email: 'riya@example.com', emailVerified: true, admin: false },
    } as never)
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <ChangePhone />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    await userEvent.type(screen.getByLabelText('New mobile number'), '90000 12345')
    await userEvent.click(screen.getByRole('button', { name: 'Send codes' }))
    expect(await screen.findByLabelText('Code sent to the new number')).toHaveValue(TEMPLATE_CODE)
  })

  it('deleting the account: the code fills the box, deleting still needs the tap', async () => {
    useSession.setState({
      status: 'signedIn',
      user: { id: 'u1', phone: '9848012345', name: 'Riya', email: null, emailVerified: false, admin: false },
    } as never)
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <DeleteAccount />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Send code to +91 98480 12345' }))
    await waitFor(() => expect(sms.calls).toEqual(['listen', 'send']))
    act(() => sms.onCode!(TEMPLATE_CODE))
    const box = await screen.findByRole('textbox')
    expect(box).toHaveValue(TEMPLATE_CODE)
    expect(screen.getByRole('button', { name: 'Delete my account' })).toBeEnabled()
  })

  it('changing a verified email: the SMS code fills its box; Continue still needs the tap', async () => {
    useSession.setState({
      status: 'signedIn',
      user: { id: 'u1', phone: '9848012345', name: 'Riya', email: 'riya@example.com', emailVerified: true, admin: false },
    } as never)
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <ChangeEmail />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Send SMS code' }))
    await waitFor(() => expect(sms.calls).toEqual(['listen', 'send']))
    act(() => sms.onCode!(TEMPLATE_CODE))
    expect(await screen.findByRole('textbox')).toHaveValue(TEMPLATE_CODE)
    expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled()
  })
})
