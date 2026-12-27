import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CopyButton, initials, phoneText, Photo } from './look'

describe('the shared look', () => {
  it('a salon without a photo is known by the first letters of its first two words, whole in every script', () => {
    expect(initials('Peacock Hair Studio')).toBe('PH')
    expect(initials('Mint & Rose')).toBe('MR')
    expect(initials('lotus')).toBe('L')
    expect(initials('శ్రీ వెంకటేశ్వర సెలూన్')).toBe('శ్రీ' + 'వెం')
    expect(initials('***')).toBe('')
  })

  it('a photo that doesn’t load tries the next address, then stands aside', () => {
    render(<Photo urls={['small.webp', null, 'big.webp']} alt="front" className="" instead={<p>letters</p>} />)
    const photo = () => screen.getByAltText('front')
    expect(photo()).toHaveAttribute('src', 'small.webp')
    expect(photo()).toHaveAttribute('loading', 'lazy')
    fireEvent.error(photo())
    expect(photo()).toHaveAttribute('src', 'big.webp')
    fireEvent.error(photo())
    expect(screen.getByText('letters')).toBeInTheDocument()
  })

  it('Copy says it was copied, or that it couldn’t be', async () => {
    const user = userEvent.setup()
    render(<CopyButton text="Shop 4">Copy address</CopyButton>)
    await user.click(screen.getByRole('button'))
    expect(await screen.findByText('Copied')).toBeInTheDocument()
    expect(await navigator.clipboard.readText()).toBe('Shop 4')
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('no'))
    await user.click(screen.getByRole('button'))
    expect(await screen.findByText(/Couldn't copy here/)).toBeInTheDocument()
  })

  it('writes an Indian number in two halves, any other as it came', () => {
    expect(phoneText('+919848012345')).toBe('+91 98480 12345')
    expect(phoneText('9848012345')).toBe('+91 98480 12345')
    expect(phoneText('04023456789')).toBe('04023456789')
    expect(phoneText('+1 555 0100')).toBe('+1 555 0100')
  })
})
