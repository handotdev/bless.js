// Record the native changes relative to the immutable SDK that both installers
// already unpack. A listener-only refresh preserves every pinned V8 host.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { bloodVersion, runtimeVersion } from './toolchain.mjs'
import { listener, verifyListener } from '../standalone/vessel/listeners.mjs'
import { runtime, verifyHost } from '../standalone/vessel/native.mjs'
import { current, digest, hash, json, label, print, targets } from '../standalone/vessel/shared.mjs'
import { gitEnv, nativeInventory, nativeMembers, notices } from '../tools/npm/stage-native.mjs'

const run = label(process.argv[2])
const listenersOnly = process.argv[3] === '--listeners-only'
assert.equal(process.argv.length, listenersOnly ? 4 : 3, 'Expected run name and optional --listeners-only')
const previous = listenersOnly && nativeInventory()
const output = join(import.meta.dirname, 'prebuilt')
const { framework, generator } = json(join(current, 'manifest.json'))
const input = join(current, generator.name)
assert.equal(digest(input), generator.sha256)
const sdk = execFileSync('tar', ['-xOzf', input, 'package/runtime/vesseljs.tgz'], { maxBuffer: 80 << 20 })
assert.equal(hash(sdk), framework.sha256)
if (previous) {
  assert.equal(previous.base, framework.sha256)
  assert.equal(previous.patch, digest(join(output, 'runtime.patch.gz')))
}
const cwd = mkdtempSync(join(tmpdir(), 'vessel-native-'))
try {
  const base = join(cwd, 'base')
  const built = join(cwd, 'built')
  mkdirSync(base)
  mkdirSync(join(built, 'bin'), { recursive: true })
  if (!listenersOnly) {
    mkdirSync(join(built, 'bin/notices'))
    for (const name of notices)
      copyFileSync(join(import.meta.dirname, 'notices', name), join(built, 'bin/notices', name))
  }
  const hosts = {}, listeners = {}
  for (const target of targets) {
    if (!listenersOnly) {
      const result = verifyHost(run, target)
      assert.equal(result.variant, 'wired')
      hosts[target] = result.info
      cpSync(runtime(run, target), join(built, 'bin/standalone', target), { recursive: true })
    }
    listeners[target] = verifyListener(run, target).output.sha256
    copyFileSync(listener(run, target), join(built, 'bin/vessel-' + target))
  }
  const members = listenersOnly ? Object.fromEntries(targets.map(t => ['bin/vessel-' + t, listeners[t]]))
    : nativeMembers({ hosts, listeners })
  execFileSync('tar', ['-xzf', '-', '-C', base, '--strip-components', '1',
    ...Object.keys(members).map(name => 'package/' + name)], { input: sdk })
  for (const [name, sha] of Object.entries(members)) {
    assert.equal(digest(join(base, name)), framework.members[name], name)
    assert.equal(digest(join(built, name)), sha, name)
  }
  const diff = spawnSync('git', ['diff', '--no-index', '--no-prefix', '--no-ext-diff', '--no-textconv',
    '--binary', 'base', 'built'], { cwd, env: gitEnv(cwd), maxBuffer: 64 << 20 })
  assert.equal(diff.status, 1, diff.error?.message ?? diff.stderr.toString())
  const bytes = gzipSync(diff.stdout, { level: 9 })
  const manifest = listenersOnly ? { ...previous, listeners, listenerBuild:{run,patch:hash(bytes)} }
    : { run, version: runtimeVersion, blood: bloodVersion, base: framework.sha256, patch: hash(bytes), hosts, listeners }
  mkdirSync(output, { recursive: true })
  writeFileSync(join(output, listenersOnly ? 'listeners.patch.gz' : 'runtime.patch.gz'), bytes)
  writeFileSync(join(output, 'manifest.json'), print(manifest))
  console.log('Blood', bloodVersion, 'Vessel runtime', runtimeVersion, bytes.length, 'bytes')
} finally {
  rmSync(cwd, { recursive: true, force: true })
}
