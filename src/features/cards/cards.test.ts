import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cardsApi, type MessageCard } from '../../api/cards'
import { ApiError } from '../../api/errors'
import { cardInput, cardWords } from './model'
import { forgetSeen, seen } from './seen'

const card: MessageCard = {
  id: 'c1', kind: 'NEXT_VISIT', available: true, design: 1, line: 'CHAIR', words: null, services: ['Haircut'],
  photoUrl: 'https://x/p.jpg', madeWithAi: false, salon: { id: 's1', name: 'New Look', area: 'Kondapur', city: 'Hyderabad' },
}

beforeEach(() => {
  vi.useFakeTimers()
  forgetSeen()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it("is drawn from the message, in the reader's language; nothing for one that was taken off", () => {
  expect(cardInput(card, 'te')).toMatchObject({ design: 1, lang: 'te', salon: 'New Look', area: 'Kondapur, Hyderabad', line: 'CHAIR' })
  expect(cardInput({ ...card, available: false, design: null }, 'en')).toBeNull()
  expect(cardInput({ ...card, line: 'SOMETHING_NEW' }, 'en')).toMatchObject({ line: 'SOON' })
  expect(cardInput({ ...card, kind: 'BIRTHDAY', line: 'SOMETHING_NEW' }, 'en')).toMatchObject({ line: 'WARM', occasion: 'birthday' })
  expect(cardWords(card, 'en')).toBe('Your chair is waiting.')
  expect(cardWords({ ...card, line: null }, 'en')).toBeNull()
})

it('counts are gathered, told once each, and sent again after no internet', async () => {
  const send = vi.spyOn(cardsApi, 'seen').mockRejectedValueOnce(new ApiError(0, { code: 'NETWORK' })).mockResolvedValue(undefined)
  seen('c1', 'SHOWN')
  seen('c1', 'SHOWN')
  seen('c1', 'OPENED')
  expect(send).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(3000)
  await vi.advanceTimersByTimeAsync(3000)
  expect(send).toHaveBeenCalledTimes(2)
  expect(send.mock.calls[1][0]).toEqual([{ id: 'c1', what: 'SHOWN' }, { id: 'c1', what: 'OPENED' }])
  seen('c1', 'SHOWN')
  await vi.advanceTimersByTimeAsync(3000)
  expect(send).toHaveBeenCalledTimes(2)
})

it('a tap on the link or Call, and leaving the app, send at once', () => {
  const send = vi.spyOn(cardsApi, 'seen').mockResolvedValue(undefined)
  seen('c1', 'CALL')
  expect(send).toHaveBeenLastCalledWith([{ id: 'c1', what: 'CALL' }])
  seen('c1', 'SHOWN')
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
  document.dispatchEvent(new Event('visibilitychange'))
  expect(send).toHaveBeenLastCalledWith([{ id: 'c1', what: 'SHOWN' }])
})

