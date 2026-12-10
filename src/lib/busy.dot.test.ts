import { dotClass } from './busy'

test('the busy dot keeps its colour (full: a hollow red ring), and on the selected deep-blue day a white ring too', () => {
  expect(dotClass('MANY')).toBe('bg-good')
  expect(dotClass('FILLING')).toBe('bg-warn')
  expect(dotClass('FULL')).toBe('border-[1.5px] border-bad')
  for (const level of ['MANY', 'FILLING', 'FULL'] as const) {
    expect(dotClass(level, true)).toContain(dotClass(level))
    expect(dotClass(level, true)).toContain('ring-brand-deep-ink')
  }
  // Three different looks on the selected day as well
  expect(new Set((['MANY', 'FILLING', 'FULL'] as const).map((l) => dotClass(l, true))).size).toBe(3)
})
