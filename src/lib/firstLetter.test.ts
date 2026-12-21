import { firstLetter } from './firstLetter'

describe('firstLetter', () => {
  it.each([['Ravi', 'R'], [' suresh', 'S'], ['రవి', 'ర'], ['वेंकट', 'वें'], ['వెంకట', 'వెం'], ['', '']])('%s: %s', (name, letter) => {
    expect(firstLetter(name)).toBe(letter)
  })
})
