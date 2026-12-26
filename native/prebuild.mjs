// Store the small listeners independently so a sparse checkout can restore
// them. Only the standalone host patch requires the frozen SDK at install.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { bloodVersion, runtimeVersion } from './toolchain.mjs'
import { listener, verifyListener } from '../standalone/vessel/listeners.mjs'
import { runtime, verifyHost } from '../standalone/vessel/native.mjs'
import { current, digest, hash, json, label, print, targets } from '../standalone/vessel/shared.mjs'
import { gitEnv, nativeInventory, nativeMembers } from '../tools/npm/stage-native.mjs'
import { notices } from './listener-inputs.mjs'

const run = label(process.argv[2])
const listenersOnly = process.argv[3] === '--listeners-only'
assert.equal(process.argv.length, listenersOnly ? 4 : 3, 'Expected run name and optional --listeners-only')
const previous = listenersOnly && nativeInventory()
const output = join(import.meta.dirname, 'prebuilt')
const { framework, generator } = json(join(current, 'manifest.json'))
const listeners = {}, archives = {}
const compressed = new Map()
for (const target of targets) {
  listeners[target] = verifyListener(run, target).output.sha256
  const binary = readFileSync(listener(run, target))
  assert.equal(hash(binary), listeners[target])
  const bytes = gzipSync(binary, { level: 9 })
  archives[target] = hash(bytes)
  compressed.set(target,bytes)
}
if (previous) {
  assert.equal(previous.base, framework.sha256)
  assert.equal(previous.patch, digest(join(output, 'runtime.patch.gz')))
}
function buildHosts(cwd) {
  const input = join(current, generator.name)
  assert.equal(digest(input), generator.sha256)
  const sdk = execFileSync('tar', ['-xOzf', input, 'package/runtime/vesseljs.tgz'], { maxBuffer: 80 << 20 })
  assert.equal(hash(sdk), framework.sha256)
  const upstream = join(cwd,'sdk.tgz')
  writeFileSync(upstream,sdk)
  const base = join(cwd, 'base')
  const built = join(cwd, 'built')
  mkdirSync(base)
  mkdirSync(join(built, 'bin/notices'), { recursive: true })
  for (const name of notices)
    copyFileSync(join(import.meta.dirname, 'notices', name), join(built, 'bin/notices', name))
  const hosts = {}
  for (const target of targets) {
    const result = verifyHost(run, target)
    assert.equal(result.variant, 'wired')
    hosts[target] = result.info
    cpSync(runtime(run, target), join(built, 'bin/standalone', target), { recursive: true })
  }
  const members = nativeMembers({ hosts, listeners })
  for (const target of targets) delete members['bin/vessel-'+target]
  execFileSync('tar', ['-xzf', upstream, '-C', base, '--strip-components', '1',
    ...Object.keys(members).map(name => 'package/' + name)])
  for (const [name, sha] of Object.entries(members)) {
    assert.equal(digest(join(base, name)), framework.members[name], name)
    assert.equal(digest(join(built, name)), sha, name)
  }
  const diff = spawnSync('git', ['diff', '--no-index', '--no-prefix', '--no-ext-diff', '--no-textconv',
    '--binary', 'base', 'built'], { cwd, env: gitEnv(cwd), maxBuffer: 64 << 20 })
  assert.equal(diff.status, 1, diff.error?.message ?? diff.stderr.toString())
  const bytes = gzipSync(diff.stdout, { level: 9 })
  writeFileSync(join(output,'runtime.patch.gz'),bytes)
  return { run, version:runtimeVersion, blood:bloodVersion, base:framework.sha256, patch:hash(bytes), hosts }
}

const cwd = mkdtempSync(join(tmpdir(), 'vessel-native-'))
try {
  mkdirSync(join(output,'listeners'), { recursive: true })
  const manifest = { ...(previous || buildHosts(cwd)), listeners, listenerBuild:{run,archives} }
  for (const [target,bytes] of compressed)
    writeFileSync(join(output,'listeners',target+'.gz'),bytes)
  writeFileSync(join(output, 'manifest.json'), print(manifest))
  const total = [...compressed.values()].reduce((n,b)=>n+b.length,0)
  console.log('Blood',bloodVersion,'Vessel runtime',runtimeVersion,total,'listener bytes')
} finally {
  rmSync(cwd, { recursive: true, force: true })
}
