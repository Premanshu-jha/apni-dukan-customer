import { render } from '@testing-library/react'
import { ServiceIcon } from './ServiceIcon'

it('draws the general chair for saree draping, not an empty space', () => {
  const drawn = (name: string) => render(<ServiceIcon service={{ name }} />).container.querySelector('svg')!
  expect(drawn('Saree draping').childElementCount).toBe(drawn('Something else').childElementCount)
  expect(drawn('Saree draping').childElementCount).toBeGreaterThan(0)
})
