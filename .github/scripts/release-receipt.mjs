// Bind the actual archives tested on each runner to one source tree and native inventory.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { readListeners } from '../../native/listener-inputs.mjs'

const directory = '.work/npm-release'
const receipt = join(directory, 'receipt.json')
const hash = (file, alg = 'sha256', format = 'hex') => createHash(alg).update(readFileSync(file)).digest(format)
const revision = ref => execFileSync('git', ['rev-parse', ref], { encoding: 'utf8' }).trim()
execFileSync('git', ['diff', '--exit-code', '--quiet', 'HEAD'])
const manifest = join(directory, 'manifest.json')
const release = JSON.parse(readFileSync(manifest))
const native = 'native/prebuilt/manifest.json'
const prebuilt = JSON.parse(readFileSync(native))
const { version, hosts, listeners, patch } = prebuilt
assert.equal(hash('native/prebuilt/runtime.patch.gz'), patch)
readListeners(prebuilt)
assert.deepEqual(Object.keys(release.runtimes).sort(), Object.keys(hosts).sort())
for (const [target, host] of Object.entries(hosts)) {
  const runtime = release.runtimes[target]
  assert.equal(runtime.version, version)
  assert.equal(runtime.descriptor, createHash('sha256').update(JSON.stringify(host, null, 2) + '\n').digest('hex'))
}

for (const item of [release.framework, release.generator, ...Object.values(release.runtimes ?? {})]) {
  assert.match(item.filename, /^[a-z0-9.-]+\.tgz$/)
  assert.equal('sha512-' + hash(join(directory, item.filename), 'sha512', 'base64'), item.integrity, item.name)
}
const inputs = {
  commit: revision('HEAD'), tree: revision('HEAD^{tree}'),
  lockSHA256: hash('package-lock.json'), manifestSHA256: hash(manifest),
  compressionLockSHA256: hash('tools/npm/compression/package-lock.json'),
  native: { version, manifestSHA256: hash(native), hosts, listeners },
  release
}
if (process.argv[2] === 'record') {
  writeFileSync(receipt, JSON.stringify(inputs, null, 2) + '\n')
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, 'digest=' + hash(receipt) + '\n')
} else {
  assert.equal(process.argv[2], 'verify')
  assert.equal(hash(receipt), process.env.RECEIPT_DIGEST, 'Release receipt changed after packing')
  assert.deepEqual(inputs, JSON.parse(readFileSync(receipt)))
}
console.log('Verified ' + release.version + ' from ' + inputs.commit + ' with native inputs ' + version)
