// Replay the compiler and host builders from alpha.2 alongside the current
// release verifier. Keep evidence, archives and their checksums separate.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { hash, root } from '../standalone/vessel/shared.mjs'

const [action, ...args] = process.argv.slice(2)
assert(['check', 'repack'].includes(action))
// git archive --format=tar.gz 152f8753c25b9b9d68061510a6f4b56d64763733 -- packages/blessjs native standalone/native standalone/lab/hosts standalone/vessel bench/system.mjs
const input = readFileSync(join(root, 'standalone/production/alpha2-source.tar.gz'))
assert.equal(hash(input), '0e6684dfe748f121bb816117fdf02f0094f9204a48c2d015779a3fda6309fb0f',
  'Recorded alpha.2 sources have changed.')
// These drivers audited three distinct processes before the listener owned
// supervision. Retain those checks and the exact inputs in the old receipts.
const drivers = readFileSync(join(root, 'standalone/production/alpha2-drivers.tar.gz'))
assert.equal(hash(drivers), '979ed77469026ecf0fb3b04767547f056d8b018a3926369536f59755f6a5801b',
  'Recorded alpha.2 benchmark drivers have changed.')
const view = mkdtempSync(join(tmpdir(), 'vessel-alpha2-'))
try {
  execFileSync('tar', ['-xzf', '-', '-C', view], { input })
  mkdirSync(join(view, 'standalone/production'), { recursive:true })
  const scripts = readdirSync(join(root, 'standalone/production')).filter(name => name.endsWith('.mjs'))
  for (const file of [...scripts, 'release.json', 'rehearse-long.py']) {
    const path = join('standalone/production', file)
    copyFileSync(join(root, path), join(view, path))
  }
  if (action === 'repack') {
    mkdirSync(join(root, '.work'), { recursive:true })
    symlinkSync(join(root, '.work'), join(view, '.work'), 'dir')
  }
  copyFileSync(join(root, 'package-lock.json'), join(view, 'package-lock.json'))
  for (const path of ['node_modules', 'tools', 'examples', 'bench/shared', 'bench/bless', 'bench/next',
    'standalone/production/faults', 'standalone/production/portable', 'packages/create-bless', 'standalone/engine',
    'standalone/production/native-x64', 'standalone/bench', 'standalone/container', 'standalone/examples',
    'standalone/evidence', 'standalone/tests',
    'standalone/production/evidence', 'standalone/production/packages']) {
    symlinkSync(join(root, path), join(view, path), 'dir')
  }
  for (const file of readdirSync(join(root, 'bench'))) {
    if (file === 'system.mjs' || (!file.endsWith('.mjs') && file !== 'meter.c')) continue
    copyFileSync(join(root, 'bench', file), join(view, 'bench', file))
  }
  // Never unpack the overlay through a symlink into the active checkout.
  for (const path of ['standalone/frameworks','tests'])
    cpSync(join(root,path),join(view,path),{recursive:true})
  execFileSync('tar',['-xzf','-','-C',view],{input:drivers})
  const result = execFileSync(process.execPath, ['standalone/production/release.mjs', action, ...args],
    { cwd:view, encoding:'utf8', stdio:['ignore','pipe','inherit'] })
  process.stdout.write(result.replaceAll(view, () => root))
  if (action === 'check') {
    const tests = scripts.filter(name => name.endsWith('.test.mjs'))
    assert(tests.length)
    execFileSync(process.execPath, ['--test', ...tests.map(name => join('standalone/production', name))],
      { cwd:view, stdio:'inherit' })
  }
} finally {
  rmSync(view, { recursive:true, force:true })
}
