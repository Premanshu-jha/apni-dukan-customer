import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { authApi } from '../../api/auth'
import { PhoneStep } from './PhoneStep'

describe('PhoneStep', () => {
  it('only sends a code for a valid Indian mobile number; tapped before, the field has the focus and says what is missing', async () => {
    const sendCode = vi.spyOn(authApi, 'sendCode').mockResolvedValue(undefined as never)
    render(
      <MemoryRouter>
        <PhoneStep />
      </MemoryRouter>,
    )
    const send = screen.getByRole('button', { name: 'Send code' })
    const phone = screen.getByLabelText('Mobile number')
    // The main button from the start, never a grey one; nothing is said before a tap
    expect(send).toBeEnabled()
    expect(phone).not.toHaveAttribute('aria-invalid')
    for (const typed of ['', '12345']) {
      await userEvent.clear(phone)
      if (typed) await userEvent.type(phone, typed)
      await userEvent.click(send)
      expect(phone).toHaveFocus()
      expect(phone).toHaveAccessibleDescription('Enter a 10-digit Indian mobile number')
    }
    expect(sendCode).not.toHaveBeenCalled()
    await userEvent.clear(phone)
    await userEvent.type(phone, '+91 98480 12345')
    expect(phone).not.toHaveAttribute('aria-invalid')
    await userEvent.click(send)
    expect(sendCode).toHaveBeenCalledWith('9848012345', null)
  })
})
