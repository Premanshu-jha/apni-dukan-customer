import { act, fireEvent, render, screen } from '@testing-library/react'
import { Button, FirstHalfSecond, Sheet } from './ui'

const tap = (el: Element) => {
  fireEvent.pointerDown(el)
  fireEvent.click(el, { detail: 1 })
}

describe('what comes up under the finger takes no tap in its first half second, and every tap after it', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  for (const kind of ['a sheet', 'a question in the page'] as const)
    it(kind, () => {
      const [close, yes] = [vi.fn(), vi.fn()]
      const button = <Button onClick={yes}>Yes</Button>
      render(kind === 'a sheet' ? <Sheet open title="Sure?" onClose={close}>{button}</Sheet> : <FirstHalfSecond>{button}</FirstHalfSecond>)
      const around = document.querySelector('[data-opening]')!
      const it = screen.getByRole('button', { name: 'Yes' })
      act(() => void vi.advanceTimersByTime(400))
      tap(it)
      tap(around)
      expect(around).toHaveAttribute('data-too-soon')
      // Put down in time, lifted after it: still the opening tap's
      fireEvent.pointerDown(it)
      // Half a second and the frame it is drawn in: a guard that stayed longer would swallow real taps, and fails here
      act(() => void vi.advanceTimersByTime(150))
      expect(around).not.toHaveAttribute('data-opening')
      fireEvent.click(it, { detail: 1 })
      expect([close, yes].map((f) => f.mock.calls.length)).toEqual([0, 0])
      tap(it)
      expect(yes).toHaveBeenCalledTimes(1)
      tap(around)
      expect(close).toHaveBeenCalledTimes(kind === 'a sheet' ? 1 : 0)
    })

  it('the keyboard and a screen reader (a click without a pointer) count at once', () => {
    const yes = vi.fn()
    render(<Sheet open title="Sure?" onClose={() => {}}><Button onClick={yes}>Yes</Button></Sheet>)
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }), { detail: 0 })
    expect(yes).toHaveBeenCalledTimes(1)
  })
})
