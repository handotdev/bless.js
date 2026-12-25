// Run after npm run pack:npm -- --preview. Nothing is published or exposed.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { json, root } from './support.mjs'

const preview = join(root, '.work/npm-release/preview')
const { compact } = json(join(preview, 'manifest.json'))
const cwd = mkdtempSync(join(tmpdir(), 'vessel-container-'))
const app = join(cwd, 'app')
const image = 'vessel-starter-test:' + process.pid
const docker = (...args) => execFileSync('docker', args, { cwd, encoding:'utf8', timeout:180000 }).trim()
let container, built = false
try {
  execFileSync('tar', ['-xzf', join(preview, 'compact', compact.filename)], { cwd })
  execFileSync(process.execPath, ['package/bin/create-vessel-app.mjs', 'app', '--no-install'], { cwd })
  const route = join(app, 'app/health/[...path]')
  mkdirSync(route, { recursive:true })
  writeFileSync(join(route,'route.ts'), `
    import { DatabaseSync } from 'node:sqlite'
    import { version } from 'react'
    export function GET() {
      const db = new DatabaseSync(':memory:')
      try {
        return Response.json({ version, row: db.prepare('select 42 as answer').get() })
      } finally { db.close() }
    }
  `)
  docker('build', '-t', image, '-f', join(app, 'Dockerfile.vercel'), app)
  built = true
  container = docker('run', '--network=none', '--detach', image)
  const check = `
    const assert = require('node:assert/strict')
    assert.equal(process.getuid(), 65532)
    assert.equal(process.env.NODE_ENV, 'production')
    assert.equal(require('node:fs').existsSync('node_modules/typescript'), false)
    async function probe() {
      const res = await fetch('http://127.0.0.1/health/ready/db')
      assert.equal(res.status, 200)
      const {version,row} = await res.json()
      assert.match(version, /^19[.]/)
      assert.deepEqual(row, {answer:42})
      const page = await fetch('http://127.0.0.1/')
      assert.equal(page.status, 200)
      assert.match(await page.text(), /Hello/)
    }
    for (let i = 0; ; i++) {
      try { await probe(); break }
      catch (e) {
        if (i >= 50 || e.cause?.code !== 'ECONNREFUSED') throw e
        await new Promise(r => setTimeout(r, 100))
      }
    }
  `
  docker('exec', container, 'node', '-e', '(async () => {' + check + '})()')
  docker('stop', '-t', '8', container)
  assert.equal(docker('inspect', '-f', '{{.State.ExitCode}}', container), '0')
  console.log('Starter container served React and a catch-all SQLite API, then shut down cleanly.')
} catch (error) {
  if (container) console.error(docker('logs', container))
  throw error
} finally {
  if (container) docker('rm', '-f', container)
  if (built) docker('image', 'rm', image)
  rmSync(cwd, { recursive:true, force:true })
}
