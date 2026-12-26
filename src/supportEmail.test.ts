import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { UserConfigFnObject } from 'vite'
import { supportEmailProblem } from '../support-email.ts'
import viteConfig from '../vite.config.ts'
import { SUPPORT_EMAIL } from './lib/config'

/** The email customers write to: a build that goes out shows a real one. */
const file = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')
const build = (mode: string) => () => (viteConfig as UserConfigFnObject)({ command: 'build', mode })

afterEach(() => vi.unstubAllEnvs())

it('without the setting the app shows its own address, and that one is real', () => {
  expect(SUPPORT_EMAIL).toMatch(/@clozest\.in$/)
  expect(supportEmailProblem(SUPPORT_EMAIL)).toBeNull()
  expect(supportEmailProblem(undefined)).toBeNull()
  expect(supportEmailProblem('')).toBeNull()
})

it('a stand-in, an empty line or half an address is refused', () => {
  for (const bad of ['support@example.com', 'support@example.co.in', 'a@mail.example.org', 'support@clozest.test', ' ', 'support', 'support@clozest', ' support@clozest.in', 'support@clozest.in ']) expect(supportEmailProblem(bad), bad).not.toBeNull()
})

it('the build itself stops on it, by name and without its value; only the browser tests may have the stand-in, never as the Android app', () => {
  vi.stubEnv('VITE_SUPPORT_EMAIL', 'support@example.com')
  expect(build('production')).toThrow(/VITE_SUPPORT_EMAIL/)
  expect(build('production')).not.toThrow(/support@/)
  expect(build('e2e')).not.toThrow()
  vi.stubEnv('APP_BUILD', 'true')
  expect(build('e2e')).toThrow(/VITE_SUPPORT_EMAIL/)
  vi.stubEnv('VITE_SUPPORT_EMAIL', 'support@clozest.in')
  expect(build('production')).not.toThrow()
})

it('the Android build in CI takes it from the repo’s variable, and what goes out is built in the ordinary mode', () => {
  expect(file('.github/workflows/ci.yml')).toContain('      VITE_SUPPORT_EMAIL: ${{ vars.VITE_SUPPORT_EMAIL }}\n')
  const scripts = (JSON.parse(file('package.json')) as { scripts: Record<string, string> }).scripts
  for (const name of ['build', 'android']) expect(scripts[name]).not.toContain('--mode')
})
