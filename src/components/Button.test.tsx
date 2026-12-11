import { fireEvent, render, screen } from '@testing-library/react'
import { Button } from './ui'

test('the main button is orange; disabled it turns grey (not a faded orange), dimmed, with a not-allowed cursor', () => {
  const { rerender } = render(<Button>Book now</Button>)
  const button = screen.getByRole('button', { name: 'Book now' })
  expect(button).toHaveClass('bg-action', 'text-action-ink')
  rerender(<Button disabled>Book now</Button>)
  expect(button).toBeDisabled()
  expect(button).toHaveClass('disabled:bg-raised', 'disabled:text-muted', 'disabled:opacity-60', 'disabled:cursor-not-allowed')
  // A secondary button turned off is dimmed too, so off never looks like a choice
  rerender(<Button variant="secondary" disabled>Book now</Button>)
  expect(button).toHaveClass('disabled:opacity-60', 'disabled:cursor-not-allowed')
})

test('busy, the main button stays orange and enabled with its spinner, and a tap (or Enter in a form) does nothing', () => {
  const onClick = vi.fn()
  const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault())
  render(
    <form onSubmit={onSubmit}>
      <Button type="submit" busy onClick={onClick}>
        Book now
      </Button>
    </form>,
  )
  const button = screen.getByRole('button', { name: /Book now/ })
  expect(button).toBeEnabled()
  expect(button).toHaveAttribute('aria-busy', 'true')
  expect(button).toHaveAttribute('aria-disabled', 'true')
  expect(screen.getByRole('status')).toBeInTheDocument()
  fireEvent.click(button)
  expect(onClick).not.toHaveBeenCalled()
  expect(onSubmit).not.toHaveBeenCalled()
})

test('other buttons are disabled while busy, as before', () => {
  render(
    <Button variant="secondary" busy>
      Retry
    </Button>,
  )
  expect(screen.getByRole('button', { name: /Retry/ })).toBeDisabled()
})
