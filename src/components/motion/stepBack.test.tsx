import { act, fireEvent, render as draw, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { Sheet } from '../ui'
import { fakeAnimations } from './fakeAnimations'
import { atFullSize, type StepBack } from './stepBack'

// A sheet may have a link in its head (the salon app's Help)
const render = (ui: ReactNode) => draw(ui, { wrapper: MemoryRouter })
const HOW: StepBack = { scale: 0.92, radius: 16, inMs: 260, outMs: 200, enter: 'slide', dim: 0.6 }
let fake: ReturnType<typeof fakeAnimations>
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
beforeEach(() => {
  vi.useFakeTimers()
  fake = fakeAnimations()
})
afterEach(() => {
  vi.restoreAllMocks()
  fake.restore()
  vi.useRealTimers()
})

const page = (open: boolean, how: StepBack | undefined = HOW, more = {}) => (
  <div data-screen>
    <button>Behind</button>
    <Sheet open={open} title="Sure?" onClose={() => {}} stepBack={how} {...more}>
      <label>Name <input id="name" /></label>
    </Sheet>
  </div>
)
const behind = () => document.querySelector<HTMLElement>('[data-screen]')!

it('the screen steps back behind a panel drawn outside it, and everything is as it was after closing', async () => {
  const { rerender } = render(page(false))
  screen.getByRole('button', { name: 'Behind' }).focus()
  rerender(page(true))
  const dialog = screen.getByRole('dialog', { name: 'Sure?' })
  expect(behind()).not.toContainElement(dialog)
  expect(behind().style.transform).toBe('scale(0.92)')
  expect(screen.getByRole('heading', { name: 'Sure?' })).toHaveFocus()
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Riya' } })
  await pass(600)
  rerender(page(false))
  // Gone at once for Android's Back, taps and screen readers; the focus is back; a drawing of it leaves, with what was typed
  expect(document.querySelector('[role="dialog"], [aria-modal]')).toBeNull()
  expect(screen.getByRole('button', { name: 'Behind' })).toHaveFocus()
  const drawing = document.querySelector<HTMLElement>('[data-leaving]')!
  expect(drawing).toHaveAttribute('aria-hidden', 'true')
  expect(drawing.style.pointerEvents).toBe('none')
  expect(drawing.querySelector('[id], [data-opening]')).toBeNull()
  expect(drawing.querySelector('input')).toHaveValue('Riya')
  await pass(200)
  expect(document.querySelector('[data-leaving]')).toBeNull()
  expect([behind().getAttribute('style'), document.body.style.height, document.querySelectorAll('[data-gap]').length]).toEqual(['', '', 0])
})

it('a page that gets shorter behind it is cut afresh, by its size and when it closes; nothing is worked out for the same size again', async () => {
  let told = () => {}
  const seen = { observe: vi.fn(), disconnect: vi.fn() }
  vi.stubGlobal('ResizeObserver', class { constructor(f: () => void) { told = f } observe = seen.observe; disconnect = seen.disconnect })
  let height = 7836
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => height)
  const cut = () => behind().style.clipPath
  const { rerender } = render(page(false))
  rerender(page(true))
  expect(seen.observe).toHaveBeenCalledWith(behind())
  expect(cut()).toBe(`inset(0px 0px ${7836 - window.innerHeight}px round 16px)`)
  const set = vi.spyOn(behind().style, 'clipPath', 'set')
  told()
  expect(set).not.toHaveBeenCalled()
  height = 1000
  told()
  expect(cut()).toBe(`inset(0px 0px ${1000 - window.innerHeight}px round 16px)`)
  // Shorter in the moment it closes: before anybody has told
  height = 900
  rerender(page(false))
  expect(cut()).toBe(`inset(0px 0px ${900 - window.innerHeight}px round 16px)`)
  await pass(200)
  expect(seen.disconnect).toHaveBeenCalled()
})

it('back at its own size nothing listens to the page any more', async () => {
  const [on, off] = [vi.spyOn(window, 'addEventListener'), vi.spyOn(window, 'removeEventListener')]
  const of = (spy: typeof on | typeof off) => spy.mock.calls.filter(([type]) => type === 'scroll' || type === 'resize').map(([type, f]) => [type, f])
  const { rerender } = render(page(false))
  rerender(page(true))
  expect(of(on).map(([type]) => type)).toEqual(['scroll', 'resize'])
  rerender(page(false))
  await pass(200)
  expect(of(off)).toEqual(of(on))
})

it('whatever scrolls the page while a panel closes finds it at its own size, and the movement goes on', async () => {
  const look = () => [behind().style.transform, behind().style.getPropertyPriority('transform')]
  expect(atFullSize(() => 1)).toBe(1)
  const { rerender } = render(page(true))
  await pass(300)
  rerender(page(false))
  expect(atFullSize(look)).toEqual(['none', 'important'])
  expect(look()).toEqual(['scale(1)', ''])
  expect(() => atFullSize(() => { throw new Error('x') })).toThrow('x')
  expect(look()).toEqual(['scale(1)', ''])
  expect(fake.ran.at(-1)!.cancelled).toBe(false)
  await pass(200)
  expect(behind().getAttribute('style')).toBe('')
})

it('opened again while it leaves: one panel, the screen turns round', async () => {
  const { rerender } = render(page(true))
  await pass(600)
  rerender(page(false))
  await pass(100)
  rerender(page(true))
  expect(document.querySelectorAll('[data-leaving]')).toHaveLength(0)
  await pass(500)
  expect(behind().style.transform).toBe('scale(0.92)')
  expect(screen.getAllByRole('dialog')).toHaveLength(1)
})

it('over another panel or a photo it only gets dark, and closing it leaves the screen where it was', async () => {
  const two = (second: boolean) => (
    <>
      {page(true)}
      <Sheet open={second} title="Second" onClose={() => {}} stepBack={HOW}>x</Sheet>
    </>
  )
  const { rerender } = render(two(false))
  await pass(300)
  const before = fake.ran.filter((r) => r.el === behind()).length
  rerender(two(true))
  rerender(two(false))
  await pass(300)
  expect(fake.ran.filter((r) => r.el === behind())).toHaveLength(before)
  expect(behind().style.transform).toBe('scale(0.92)')
})

it('one that rises is solid from its first frame, and gone at once while the screen comes forward and brightens', async () => {
  const rise: StepBack = { scale: 0.96, radius: 16, inMs: 200, outMs: 150, enter: 'rise', dim: 0.7 }
  const { rerender } = render(page(true, rise))
  const panel = screen.getByRole('dialog')
  expect(fake.ran.filter((r) => r.el === panel).map((r) => [r.ms, r.frames[0]])).toEqual([[200, { transform: 'translateY(24px)' }]])
  await pass(300)
  fake.ran.length = 0
  rerender(page(false, rise))
  const left = document.querySelector<HTMLElement>('[data-leaving]')!
  expect(left.textContent).toBe('')
  expect(left.querySelector('input')).toBeNull()
  // Only its dark part, and the screen
  expect(fake.ran.map((r) => [r.el === behind() ? 'screen' : left.contains(r.el) ? 'dim' : 'other', r.ms, r.frames[1]])).toEqual([['screen', 150, { transform: 'scale(1)' }], ['dim', 150, { opacity: '0' }]])
  await pass(150)
  expect(document.querySelector('[data-leaving]')).toBeNull()
})

it('with "Remove animations" panel and dim are there at once, the screen stays, and nothing is left behind', () => {
  fake.reduce(true)
  const { rerender } = render(page(true))
  expect(behind().style.transform).toBe('')
  rerender(page(false))
  expect(document.querySelector('[data-leaving]')).toBeNull()
  expect(fake.ran).toHaveLength(0)
})

it('without the input a sheet is as it was: in its place in the page, no movement', () => {
  render(<div data-screen><Sheet open title="Sure?" onClose={() => {}}>x</Sheet></div>)
  expect(behind()).toContainElement(screen.getByRole('dialog'))
  expect(fake.ran).toHaveLength(0)
})

it('a screen kept out of sight (inert) isn’t the one that steps back, and its panel isn’t "over" the new one', () => {
  render(
    <>
      <div inert>
        <div data-screen data-testid="held" />
        <div role="dialog" aria-modal="true" />
      </div>
      {page(true)}
    </>,
  )
  expect(screen.getByTestId('held').style.transform).toBe('')
  expect(document.querySelectorAll<HTMLElement>('[data-screen]')[1].style.transform).toBe('scale(0.92)')
})

it('a full-screen part that comes in the panel’s place finds the screen at its own size at once', async () => {
  const camera = (open: boolean) => (
    <div data-screen>
      <Sheet open={open} title="Add" onClose={() => {}} stepBack={HOW}>x</Sheet>
      {!open && <div role="dialog" aria-modal="true" />}
    </div>
  )
  const { rerender } = render(camera(true))
  await pass(600)
  rerender(camera(false))
  await pass(20)
  expect(behind().getAttribute('style')).toBe('')
  expect('behind' in behind().dataset).toBe(false)
})

it('gone together with its screen (another address): no drawing of it over the new one, which is at its own size', async () => {
  const { rerender } = render(page(true))
  await pass(600)
  const before = window.location.pathname
  window.history.pushState(null, '', '/elsewhere')
  rerender(page(false))
  await pass(0)
  expect(document.querySelector('[data-leaving]')).toBeNull()
  expect([behind().getAttribute('style'), document.body.style.height]).toEqual(['', ''])
  window.history.pushState(null, '', before)
})
