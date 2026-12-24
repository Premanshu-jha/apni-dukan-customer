import { render, waitFor } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cardsApi } from '../../api/cards'
import type { CardInput } from '../../cards'
import { cardPicture } from '../../cards/picture'
import { forgetSeen, useShown } from './seen'
import { ShareButton } from './ShareButton'

vi.mock('../../cards/picture', () => ({ cardPicture: vi.fn(() => Promise.resolve(new Blob(['x'], { type: 'image/png' }))) }))

beforeEach(forgetSeen)
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('a birthday picture made with AI is drawn for sharing with its mark', async () => {
  const card: CardInput = { design: 8, lang: 'en', salon: 'New Look', area: 'Kondapur', occasion: 'birthday', line: 'WARM', ai: true }
  render(<ShareButton card={card} />)
  await waitFor(() => expect(cardPicture).toHaveBeenCalledWith(expect.objectContaining({ ai: true })))
})

it('"shown" is counted only once the card is on the screen', async () => {
  vi.useFakeTimers()
  const send = vi.spyOn(cardsApi, 'seen').mockResolvedValue(undefined)
  let report: (onScreen: boolean) => void = () => {}
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(found: (entries: { isIntersecting: boolean }[]) => void) {
        report = (isIntersecting) => found([{ isIntersecting }])
      }
      observe() {}
      disconnect() {}
    },
  )
  function Row() {
    const ref = useRef<HTMLSpanElement>(null)
    useShown(ref, 'c1')
    return <span ref={ref} />
  }
  render(<Row />)
  report(false)
  await vi.advanceTimersByTimeAsync(5000)
  expect(send).not.toHaveBeenCalled()
  report(true)
  await vi.advanceTimersByTimeAsync(3000)
  expect(send).toHaveBeenCalledWith([{ id: 'c1', what: 'SHOWN' }])
})
