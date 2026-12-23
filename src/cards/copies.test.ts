/// <reference types="node" />
/*
 * The partner and customer apps must draw a card the same way, so this folder is the same, byte for byte, in both.
 * CHECKSUM holds one number for the whole folder. Change something here: copy the folder to the other app, then write
 * the new number (this test prints it) into CHECKSUM in both. Before a release, `diff -r` of the two folders is empty.
 */
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const root = join(process.cwd(), 'src/cards')

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? files(path) : [path]
  })
}

it('this copy of the cards is the one both apps agreed on', () => {
  const sum = createHash('sha256')
  for (const file of files(root)
    .filter((f) => !f.endsWith('CHECKSUM'))
    .sort((a, b) => (relative(root, a) < relative(root, b) ? -1 : 1))) {
    sum.update(`${relative(root, file)}\0`)
    sum.update(readFileSync(file))
  }
  expect(sum.digest('hex')).toBe(readFileSync(join(root, 'CHECKSUM'), 'utf8').trim())
})
