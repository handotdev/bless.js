// The public site is an ordinary consumer. Keep its SDK out of the workspace
// lockfile used to reproduce the archived standalone runtime builds.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const docs = join(import.meta.dirname, '../examples/docs')
const read = path => JSON.parse(readFileSync(join(docs, path), 'utf8'))
export const version = read('package.json').dependencies['vessel-react']
export const vessel = join(docs, 'node_modules/vessel-react/bin/vessel.mjs')

export function checkDocsSdk() {
  if (!existsSync(join(docs, 'node_modules'))) {
    execFileSync('npm', ['ci', '--prefix', docs, '--ignore-scripts', '--include=dev', '--include=optional', '--no-audit', '--no-fund'],
      { stdio: 'inherit' })
  }
  assert.equal(read('node_modules/vessel-react/package.json').version, version,
    'Refresh the docs SDK with npm ci --prefix examples/docs --ignore-scripts')
}

if (import.meta.main) checkDocsSdk()
