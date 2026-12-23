import { render, screen, waitFor } from '@testing-library/react'
import { loadPhoto, type CardPhoto } from './photo'
import { SalonCard } from './SalonCard'
import { DESIGN, type CardInput } from './types'

vi.mock('./photo', async (original) => ({ ...(await original<typeof import('./photo')>()), loadPhoto: vi.fn() }))

const photo: CardPhoto = { image: new Image(), url: 'blob:salon', width: 1200, height: 800, readable: true, levels: null }
const card: CardInput = { design: DESIGN.poster, lang: 'en', salon: 'New Look Hair Studio', area: 'Kondapur', line: 'CHAIR', photo: 'https://photos.test/front.jpg' }

const drawn = (container: HTMLElement) => container.querySelector('[data-card]')!.getAttribute('data-card')
const words = (container: HTMLElement) => [...container.querySelectorAll('text')].map((t) => t.textContent).join(' ')

beforeEach(() => vi.mocked(loadPhoto).mockResolvedValue(photo))

describe('a salon card', () => {
  it('draws the design with the salon’s photo, words and name, and says them to a screen reader', async () => {
    const { container } = render(<SalonCard card={card} />)
    await waitFor(() => expect(container.querySelector('image')).toHaveAttribute('href', 'blob:salon'))
    expect(drawn(container)).toBe('poster')
    expect(words(container)).toContain('New Look Hair Studio')
    expect(screen.getByRole('img', { name: 'Your chair is waiting. New Look Hair Studio' })).toBeInTheDocument()
  })

  it('draws the drawn card when there is no photo, or it can’t be shown', async () => {
    const none = render(<SalonCard card={{ ...card, photo: null }} />)
    expect(drawn(none.container)).toBe('chair')
    expect(loadPhoto).not.toHaveBeenCalled()
    none.unmount()

    vi.mocked(loadPhoto).mockResolvedValue(null)
    const { container } = render(<SalonCard card={{ ...card, ai: true }} />)
    await waitFor(() => expect(drawn(container)).toBe('chair'))
    // No band on a drawn card
    expect(screen.queryByText('Made with AI')).not.toBeInTheDocument()
  })

  it('puts "Made with AI" under a ticked photo, in the reader’s language', async () => {
    render(<SalonCard card={{ ...card, lang: 'te', ai: true }} />)
    expect(await screen.findByText('AIతో చేసినది')).toBeInTheDocument()
  })

  it('shows the owner’s own picture whole', async () => {
    const { container } = render(<SalonCard card={{ ...card, design: DESIGN.own, ai: true }} />)
    const img = await screen.findByRole('img', { name: 'New Look Hair Studio' })
    expect(img).toHaveAttribute('src', 'blob:salon')
    expect(img).toHaveClass('h-auto', 'w-full')
    expect(container.querySelector('svg')).toBeNull()
  })

  it('says "Happy birthday" in the reader’s language, and stays silent when only repeating', () => {
    const { container } = render(<SalonCard quiet card={{ ...card, design: DESIGN.marigold, lang: 'hi', line: 'WARM', photo: null }} />)
    expect(words(container)).toContain('जन्मदिन')
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })

  it('keeps two cards’ gradients apart on one page', () => {
    const { container } = render(
      <>
        <SalonCard card={{ ...card, design: DESIGN.chair }} />
        <SalonCard card={{ ...card, design: DESIGN.chair }} />
      </>,
    )
    const ids = [...container.querySelectorAll('[id]')].map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})
