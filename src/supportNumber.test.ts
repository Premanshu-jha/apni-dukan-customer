/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { BUSINESS } from './lib/business'

/** Every text file under a folder (no build output, no dependencies). */
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return name === 'node_modules' || name === 'dist' ? [] : files(path)
    return /\.(tsx?|json|md|html|js|css|webmanifest)$/.test(name) ? [path] : []
  })
}

test('the old support number is gone from the app, its pages, its words, the README and the docs', () => {
  const root = process.cwd()
  const offenders = [...files(join(root, 'src')), ...files(join(root, 'public')), ...files(join(root, 'docs')), join(root, 'README.md')]
    .filter((path) => !path.endsWith('supportNumber.test.ts'))
    .filter((path) => /93812|9381251613/.test(readFileSync(path, 'utf8')))
  expect(offenders).toEqual([])
  expect(BUSINESS.phone).toBe('+91 63016 47629')
})
