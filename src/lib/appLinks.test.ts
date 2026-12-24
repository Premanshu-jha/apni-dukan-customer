import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/** Which clozest.in links Android may hand to the app: the paths in the manifest's App Links filter. */
const manifest = readFileSync(join(process.cwd(), 'android/app/src/main/AndroidManifest.xml'), 'utf8')
const filter = /<intent-filter android:autoVerify="true">([\s\S]*?)<\/intent-filter>/.exec(manifest)![1]
const paths = [...filter.matchAll(/android:(path|pathPrefix)="([^"]+)"/g)].map((m) => ({ prefix: m[1] === 'pathPrefix', value: m[2] }))
const opensInApp = (link: string) => {
  const { pathname } = new URL(link)
  return paths.some((p) => (p.prefix ? pathname.startsWith(p.value) : pathname === p.value))
}

describe('which links open in the app', () => {
  it.each([
    'https://clozest.in/salons/3f8c2a91-0000-4000-8000-000000000000',
    'https://clozest.in/salons/shop1?day=2026-12-29',
    'https://clozest.in/?from=1042',
    'https://clozest.in/?from=87v5vig',
    'https://clozest.in/privacy?lang=te#walk-in',
    'https://clozest.in/terms',
  ])('the app: %s', (link) => expect(opensInApp(link)).toBe(true))

  it.each([
    'https://clozest.in/s/k7m2p9x',
    'https://clozest.in/s/k7m2p9x?day=2026-12-29',
    'https://clozest.in/delete-account',
  ])('the browser: %s', (link) => expect(opensInApp(link)).toBe(false))
})
