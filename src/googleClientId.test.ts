import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { UserConfigFnObject } from 'vite'
import { googleClientIdProblem } from '../google-client-id.ts'
import viteConfig from '../vite.config.ts'

/** The one setting that switches "Continue with Google" on. */
const ci = readFileSync(join(process.cwd(), '.github/workflows/ci.yml'), 'utf8')
const build = (mode: string) => () => (viteConfig as UserConfigFnObject)({ command: 'build', mode })

afterEach(() => vi.unstubAllEnvs())

it('nothing set: nothing changes; a client id is taken; anything else is refused, a secret by name', () => {
  for (const good of [undefined, '', '1234567890-abc123def.apps.googleusercontent.com']) expect(googleClientIdProblem(good), good).toBeNull()
  for (const bad of ['abc', '1234567890-abc.apps.googleusercontent.com ', ' ', 'https://1234567890-abc.apps.googleusercontent.com', '1234567890', 'AIzaSyNotAClient']) expect(googleClientIdProblem(bad), bad).toMatch(/not a Google client ID/)
  expect(googleClientIdProblem('GOCSPX-not-a-real-one')).toMatch(/client secret/)
})

it('the build stops on a wrong one, without its value; only the browser tests may have a stand-in, never as the Android app', () => {
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'e2e-client.apps.googleusercontent.com')
  expect(build('production')).toThrow(/VITE_GOOGLE_CLIENT_ID/)
  expect(build('production')).not.toThrow(/e2e-client/)
  expect(build('e2e')).not.toThrow()
  vi.stubEnv('APP_BUILD', 'true')
  vi.stubEnv('VITE_SUPPORT_EMAIL', 'support@clozest.in')
  expect(build('e2e')).toThrow(/VITE_GOOGLE_CLIENT_ID/)
})

it('the Android build in CI takes it from the repo’s variable (never a secret), and prints the test key’s SHA-1 for Google', () => {
  expect(ci).toContain('      VITE_GOOGLE_CLIENT_ID: ${{ vars.VITE_GOOGLE_CLIENT_ID }}\n')
  expect(ci).not.toContain('secrets.VITE_GOOGLE_CLIENT_ID')
  expect(ci).toMatch(/keytool -list -v -keystore ~\/\.android\/debug\.keystore .*SHA\(1\|256\):/)
})
