import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Directions } from './Directions'

/** The way to the salon: with its pin (Get directions, Share, Copy) and without one (the address, to copy). */
const LINK = 'https://www.google.com/maps/dir/?api=1&destination=17.5,78.5'

afterEach(() => {
  vi.restoreAllMocks()
  Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
})

test('with a pin: Get directions goes to the route; Share uses the phone’s share sheet with the salon and the link', async () => {
  const share = vi.fn(async () => {})
  Object.defineProperty(navigator, 'share', { value: share, configurable: true })
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  render(<Directions name="Raju's Salon" address="Shop 4, Yapral" mapLink={LINK} />)
  expect(screen.getByRole('link', { name: 'Get directions' })).toHaveAttribute('href', LINK)
  expect(screen.getByText('Shop 4, Yapral')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Share location' }))
  await waitFor(() => expect(share).toHaveBeenCalledWith({ title: "Raju's Salon", text: `Raju's Salon, Shop 4, Yapral. Map: ${LINK}` }))
  expect(open).not.toHaveBeenCalled()
})

test('closing the share sheet does nothing more; a share sheet that fails falls back to WhatsApp', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  Object.defineProperty(navigator, 'share', { value: vi.fn(async () => { throw new DOMException('closed', 'AbortError') }), configurable: true })
  const { unmount } = render(<Directions name="Raju's Salon" address="Shop 4, Yapral" mapLink={LINK} />)
  fireEvent.click(screen.getByRole('button', { name: 'Share location' }))
  await new Promise((r) => setTimeout(r, 0))
  expect(open).not.toHaveBeenCalled()
  unmount()
  Object.defineProperty(navigator, 'share', { value: vi.fn(async () => { throw new Error('not allowed') }), configurable: true })
  render(<Directions name="Raju's Salon" address="Shop 4, Yapral" mapLink={LINK} />)
  fireEvent.click(screen.getByRole('button', { name: 'Share location' }))
  await waitFor(() => expect(open).toHaveBeenCalled())
  expect(String(open.mock.calls[0][0])).toMatch(/^https:\/\/wa\.me\/\?text=/)
})

test('without a pin: no directions or share, the address can still be copied', async () => {
  const writeText = vi.fn(async () => {})
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  render(<Directions name="Raju's Salon" address="Shop 4, Yapral" mapLink={null} />)
  expect(screen.queryByRole('link', { name: 'Get directions' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Share location' })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Copy address' }))
  await screen.findByRole('button', { name: 'Copied' })
  expect(writeText).toHaveBeenCalledWith("Raju's Salon, Shop 4, Yapral")
})

test('copying not allowed says so; compact is the one directions link', async () => {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn(async () => { throw new Error('denied') }) }, configurable: true })
  const { unmount } = render(<Directions name="Raju's Salon" address="Shop 4, Yapral" mapLink={LINK} />)
  fireEvent.click(screen.getByRole('button', { name: 'Copy location' }))
  await screen.findByRole('button', { name: "Couldn't copy here: read the address above" })
  unmount()
  render(<Directions name="Raju's Salon" address="Shop 4, Yapral" mapLink={LINK} compact />)
  expect(screen.getByRole('link', { name: 'Get directions' })).toHaveAttribute('href', LINK)
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
})
