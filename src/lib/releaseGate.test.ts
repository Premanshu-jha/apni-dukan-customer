import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * New screens reach phones only when everything in CI passed (.github/workflows/ci.yml, job send-screens): a red test
 * must stop them, and so must a job that was skipped or cancelled.
 */
const ci = readFileSync(join(process.cwd(), '.github', 'workflows', 'ci.yml'), 'utf8')
const jobs = new Map(
  ci.slice(ci.indexOf('\njobs:\n') + 6).split(/\n(?= {2}[a-z][\w-]*:\n)/).filter((j) => j.trim() !== '')
    .map((j) => [/^\s*([\w-]+):/.exec(j)![1], j]),
)
const send = jobs.get('send-screens') ?? ''
const others = [...jobs.keys()].filter((name) => name !== 'send-screens')

describe('sending screens to phones (.github/workflows/ci.yml)', () => {
  it('reads every job of the workflow', () => {
    expect(others).toEqual(expect.arrayContaining(['build', 'e2e', 'headers', 'android', 'secrets']))
    expect(send).not.toBe('')
  })

  it('waits for every other job, and only "success" lets it through', () => {
    const needs = /\n {4}needs: \[(.*)\]\n/.exec(send)?.[1].split(', ') ?? []
    expect([...needs].sort()).toEqual([...others].sort())
    const rule = /\n {4}if: >-\n((?: {6}.*\n)+)/.exec(send)?.[1].trim().split(/\s*\n\s*&& /) ?? []
    expect([...rule].sort()).toEqual(
      [...others.map((name) => `needs.${name}.result == 'success'`), "needs.android.outputs.test_build == 'false'"].sort(),
    )
  })

  it('sends only after a push to main, and nothing else in CI can send or read the keys', () => {
    const last = send.split('\n      - ').at(-1)!
    expect(last).toMatch(/^name: Send the screens/)
    expect(last).toContain("\n        if: github.event_name == 'push' && github.ref == 'refs/heads/main' && ")
    expect(last).toContain('run: node scripts/release-screens.mjs')
    for (const secret of ['release-screens.mjs', 'secrets.APP_RELEASE_TOKEN', 'secrets.CAPGO_PRIVATE_KEY']) {
      expect(ci.split(secret), secret).toHaveLength(2)
      expect(last).toContain(secret)
    }
  })

  it('no failed step or job is waved through', () => {
    expect(ci).not.toMatch(/continue-on-error|always\(\)\s*&&|!cancelled\(\)/)
    expect(send).not.toMatch(/always\(\)|failure\(\)|cancelled\(\)/)
  })
})
