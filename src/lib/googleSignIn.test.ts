import { googleFits } from './googleSignIn'

const config = vi.hoisted(() => ({ id: '' }))
vi.mock('./config', async (orig) => ({
  ...(await orig<typeof import('./config')>()),
  get GOOGLE_CLIENT_ID() {
    return config.id
  },
}))

// Offered without its id the button would stand there and fail for everybody
it('Continue with Google is offered only by a build that has its client id', async () => {
  config.id = ''
  expect(await googleFits()).toBe(false)
  config.id = '123-abc.apps.googleusercontent.com'
  expect(await googleFits()).toBe(true)
})
