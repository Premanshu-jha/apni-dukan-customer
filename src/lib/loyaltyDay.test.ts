import { endedLine, goodOn } from './loyaltyDay'

it('a reward is good all of its last day; without one it has no end that is known', () => {
  expect(goodOn('2027-01-26', '2027-01-25')).toBe(true)
  expect(goodOn('2027-01-26', '2027-01-26')).toBe(true)
  expect(goodOn('2027-01-26', '2027-01-27')).toBe(false)
  for (const none of [null, undefined]) expect(goodOn(none, '2027-01-27')).toBe(true)
})

it('what ended is said only when it is known to be over', () => {
  expect(endedLine({ rewardPercent: null, rewardLastDay: null }, '2027-01-27')).toEqual({ kind: 'visits' })
  expect(endedLine({ rewardPercent: 50, rewardLastDay: '2027-01-26' }, '2027-01-27')).toEqual({ kind: 'reward', percent: 50, day: '2027-01-26' })
  expect(endedLine({ rewardPercent: 50, rewardLastDay: '2027-01-26' }, '2027-01-26')).toBeNull()
  for (const day of [null, undefined]) expect(endedLine({ rewardPercent: 50, rewardLastDay: day }, '2027-01-27')).toBeNull()
  for (const older of [null, undefined]) expect(endedLine(older, '2027-01-27')).toBeNull()
})
