// Record the native changes relative to the immutable SDK that both installers
// already unpack. Run only after building and testing all six artifacts.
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
import { gitEnv, nativeMembers, notices } from '../tools/npm/stage-native.mjs'

const run = label(process.argv[2])
const { framework, generator } = json(join(current, 'manifest.json'))
const input = join(current, generator.name)
assert.equal(digest(input), generator.sha256)
const sdk = execFileSync('tar', ['-xOzf', input, 'package/runtime/vesseljs.tgz'], { maxBuffer: 80 << 20 })
assert.equal(hash(sdk), framework.sha256)
const cwd = mkdtempSync(join(tmpdir(), 'vessel-native-'))
try {
  const base = join(cwd, 'base')
  const built = join(cwd, 'built')
  mkdirSync(base)
  mkdirSync(join(built, 'bin/notices'), { recursive: true })
  for (const name of notices)
    copyFileSync(join(import.meta.dirname, 'notices', name), join(built, 'bin/notices', name))
  const hosts = {}, listeners = {}
  for (const target of targets) {
    const result = verifyHost(run, target)
    assert.equal(result.variant, 'wired')
    hosts[target] = result.info
    listeners[target] = verifyListener(run, target).output.sha256
    cpSync(runtime(run, target), join(built, 'bin/standalone', target), { recursive: true })
    copyFileSync(listener(run, target), join(built, 'bin/vessel-' + target))
  }
  const members = nativeMembers({ hosts, listeners })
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
  const manifest = { run, version: runtimeVersion, blood: bloodVersion, base: framework.sha256,
    patch: hash(bytes), hosts, listeners }
  const output = join(import.meta.dirname, 'prebuilt')
  mkdirSync(output, { recursive: true })
  writeFileSync(join(output, 'runtime.patch.gz'), bytes)
  writeFileSync(join(output, 'manifest.json'), print(manifest))
  console.log('Blood', bloodVersion, 'Vessel runtime', runtimeVersion, bytes.length, 'bytes')
} finally {
  rmSync(cwd, { recursive: true, force: true })
}
