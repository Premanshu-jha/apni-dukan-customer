import { act, render } from '@testing-library/react'
import { fakeAnimations } from '../../components/motion/fakeAnimations'
import { growFrom, useGrowingPhoto } from './growing'

let fake: ReturnType<typeof fakeAnimations>
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
beforeEach(() => {
  vi.useFakeTimers()
  fake = fakeAnimations()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(16, 100, 328, 132))
})
afterEach(() => {
  fake.restore()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

const picture = (loaded: boolean) => {
  const img = document.createElement('img')
  Object.defineProperties(img, { complete: { value: loaded }, naturalWidth: { value: loaded ? 800 : 0 }, naturalHeight: { value: loaded ? 600 : 0 } })
  return img
}
const copies = () => document.querySelectorAll('[data-photo-copy]').length
function Salon({ ready }: { ready: boolean }) {
  useGrowingPhoto('s1', { ready, failed: false })
  return <div data-photo-place><div data-photos /></div>
}
/** The page of a card just tapped, read, its photo settled over the first tile, which hasn't loaded. */
async function settled() {
  const card = document.createElement('a')
  card.append(picture(true))
  growFrom({ defaultPrevented: false, button: 0, currentTarget: card } as never, 's1')
  const page = render(<Salon ready={false} />)
  const tile = picture(false)
  page.container.querySelector('[data-photos]')!.append(tile)
  page.rerender(<Salon ready />)
  await pass(280)
  await pass(200)
  expect(copies()).toBe(1)
  return tile
}

it('stands for the first photo until that has loaded', async () => {
  const tile = await settled()
  await pass(3000)
  expect(copies()).toBe(1)
  tile.dispatchEvent(new Event('load'))
  expect(copies()).toBe(0)
})

it('goes too when a refresh puts another photo in that one’s place, which then never loads', async () => {
  const tile = await settled()
  tile.replaceWith(picture(false))
  await pass(0)
  expect(copies()).toBe(0)
})
