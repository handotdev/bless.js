import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { print, root } from '../../standalone/vessel/shared.mjs'

// The renderer contains large generated JS files that rarely change. Run
// the actual standalone source checks when we package the SDK. Only a pure
// check with no app-specific data inputs can be shared across projects.
export async function precheck(sdk) {
  const directory = join(sdk, 'src/standalone')
  const { inspectSource } = await import(pathToFileURL(join(directory,'compiler-inputs.mjs')))
  const checked = {}
  for (const name of [
    'buffer/index.js',
    'react/cjs/react.production.js',
    'react-dom/cjs/react-dom-server-legacy.browser.production.js',
    'react-dom/cjs/react-dom-server.edge.production.js'
  ]) {
    const path = join(root, 'node_modules', name)
    const code = readFileSync(path, 'utf8')
    const files = new Map()
    inspectSource(root, path, code, files)
    assert.equal(files.size, 0, 'Cannot precheck an input that embeds app data')
    checked[name] = createHash('sha256').update(code).digest('hex')
  }
  writeFileSync(join(directory, 'prechecked.json'), print(checked))
}
