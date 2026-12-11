import { fireEvent, render, screen } from '@testing-library/react'
import { BannerStack, IntoBannerSlot } from './BannerStack'

const Note = ({ text }: { text: string }) => <p>{text}</p>
const Nothing = () => null

test('at most one banner above the salons, the first pending one; the rest behind "N more things", which opens them', async () => {
  render(
    <BannerStack
      items={[
        { key: 'email', node: <Note text="Verify your email" /> },
        { key: 'rough', slot: true },
        { key: 'how', node: <Note text="How booking works" /> },
        { key: 'visit', node: <Nothing /> },
        { key: 'saveHome', slot: true },
      ]}
    >
      <IntoBannerSlot name="saveHome">
        <Note text="At home right now?" />
      </IntoBannerSlot>
    </BannerStack>,
  )
  expect(screen.getByText('Verify your email')).toBeVisible()
  const more = await screen.findByRole('button', { name: /2 more things/ })
  expect(screen.getByText('How booking works')).not.toBeVisible()
  expect(screen.getByText('At home right now?')).not.toBeVisible()
  fireEvent.click(more)
  expect(screen.getByText('How booking works')).toBeVisible()
  expect(screen.getByText('At home right now?')).toBeVisible()
  expect(screen.getByRole('button', { name: /Show fewer/ })).toHaveAttribute('aria-expanded', 'true')
})

test('one pending banner: no "more" row; none: nothing at all', () => {
  const { unmount } = render(<BannerStack items={[{ key: 'how', node: <Note text="How booking works" /> }, { key: 'visit', node: <Nothing /> }]} />)
  expect(screen.getByText('How booking works')).toBeVisible()
  expect(screen.queryByRole('button', { name: /more thing/ })).toBeNull()
  unmount()
  render(<BannerStack items={[{ key: 'visit', node: <Nothing /> }]} />)
  expect(screen.queryByRole('button')).toBeNull()
  // Hidden, so Home's gap above the salons isn't spent on an empty box
  expect(screen.getByTestId('home-banners')).not.toBeVisible()
})
