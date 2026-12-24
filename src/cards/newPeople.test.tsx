import { render, screen, waitFor } from '@testing-library/react'
import { ourPrices } from './newPeople'
import { loadPhoto, type CardPhoto } from './photo'
import { SalonCard, SMALL_AI } from './SalonCard'
import { DESIGN, type CardInput } from './types'

vi.mock('./photo', async (original) => ({ ...(await original<typeof import('./photo')>()), loadPhoto: vi.fn() }))

const photo: CardPhoto = { image: new Image(), url: 'blob:salon', width: 1200, height: 800, readable: true, levels: null }
const card: CardInput = { design: DESIGN.salon, lang: 'en', salon: 'Nila Salon', area: 'Kothaguda', line: 'NEW_HERE', occasion: 'new', salonKind: 'men', photo: 'https://photos.test/front.jpg' }
const prices = [{ name: 'Haircut', price: '₹200', from: false, icon: 'HAIRCUT' }, { name: 'Hair colour', price: 'from ₹800', from: true, icon: 'HAIR_COLOUR' }]
const words = (container: HTMLElement) => [...container.querySelectorAll('text')].map((t) => t.textContent).join(' ')

beforeEach(() => vi.mocked(loadPhoto).mockResolvedValue(photo))

describe('the ads to new people nearby', () => {
  it('draws "My salon" with its photo and line', async () => {
    const { container } = render(<SalonCard card={card} />)
    await waitFor(() => expect(container.querySelector('image')).toHaveAttribute('href', 'blob:salon'))
    expect(screen.getByRole('img', { name: 'New here? Come and see us. Nila Salon' })).toBeInTheDocument()
  })

  it('keeps "My salon" with the first letter when the photo can’t be shown', async () => {
    vi.mocked(loadPhoto).mockResolvedValue(null)
    const { container } = render(<SalonCard card={card} />)
    await waitFor(() => expect(container.querySelector('[data-card]')).toHaveAttribute('data-ready'))
    expect(container.querySelector('[data-card]')).toHaveAttribute('data-card', 'salon')
    expect(container.querySelector('image')).toBeNull()
    expect(words(container)).toContain('N')
  })

  it('shows no words on the premium look, and the owner’s own on the others', () => {
    const fine = render(<SalonCard card={{ ...card, salonKind: 'premium', photo: null }} />)
    expect(words(fine.container)).not.toContain('New here')
    fine.unmount()
    const men = render(<SalonCard card={{ ...card, line: null, text: 'Come on Sunday', photo: null }} />)
    expect(words(men.container).toUpperCase()).toContain('COME ON SUNDAY')
  })

  it('writes up to three usual prices under "Our prices" in the reader’s language, with no words of his', () => {
    const { container } = render(<SalonCard card={{ ...card, design: DESIGN.prices, lang: 'te', line: null, text: 'Cheap', prices, photo: null }} />)
    expect(words(container)).toContain('మా ధరలు')
    expect(words(container)).toContain('₹200')
    expect(words(container)).toContain('from ₹800')
    expect(words(container)).not.toContain('Cheap')
    expect(container.querySelector('[role=img]')).toHaveAttribute('aria-label', 'మా ధరలు: Haircut ₹200, Hair colour from ₹800. Nila Salon')
    // Never a crossed-out price on a picture that can be shared and kept
    expect(container.querySelector('[text-decoration], s, del')).toBeNull()
  })

  it('has a place for one, two or three prices in every look', () => {
    for (const kind of ['men', 'parlour', 'premium', 'unisex', 'spa'] as const)
      for (const n of [1, 2, 3]) {
        const boxes = ourPrices({ salon: 'S', area: 'A', words: '', happy: '', title: 'Our prices', kind, prices: [...prices, prices[0]].slice(0, n) }, (s) => s).boxes
        expect(boxes.filter((b) => b.align === 'right')).toHaveLength(n)
      }
  })

  it('says "AI" on a small picture, with the full words kept for a screen reader', async () => {
    render(<SalonCard small card={{ ...card, ai: true }} />)
    expect(await screen.findByText(SMALL_AI)).toBeInTheDocument()
    expect(screen.getByText('Made with AI')).toHaveClass('sr-only')
  })
})
