// Only the maintainer checkout needs Git. npm users get the complete, verified
// binaries and never apply a patch or download a compiler.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { bloodVersion, runtimeVersion } from '../../native/toolchain.mjs'
import { current, digest, hash, json, label, print, root, targets } from '../../standalone/vessel/shared.mjs'

const directory = join(root, 'native/prebuilt')
export const notices = ['LICENSE', 'THIRD-PARTY-NOTICES.md', 'UNICODE-LICENSE.txt']

// Keep local Git configuration and the index out of both diff and apply.
export function gitEnv(cwd) {
  return { PATH: process.env.PATH, TMPDIR: process.env.TMPDIR, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_ATTR_NOSYSTEM: '1', GIT_CEILING_DIRECTORIES: dirname(realpathSync(cwd)) }
}

export function nativeInventory() {
  const release = json(join(directory, 'manifest.json'))
  assert.equal(release.version, runtimeVersion)
  assert.equal(release.blood, bloodVersion)
  assert.deepEqual(Object.keys(release.hosts), targets)
  assert.deepEqual(Object.keys(release.listeners), targets)
  if (release.listenerBuild) {
    label(release.listenerBuild.run)
    assert.match(release.listenerBuild.patch,/^[a-f0-9]{64}$/)
  }
  for (const target of targets) {
    const host = release.hosts[target]
    assert.equal(host.target, target)
    assert.equal(host.blood, bloodVersion)
    assert.equal(host.version, runtimeVersion)
  }
  return release
}

export function nativeMembers(release) {
  const entries = {}
  for (const file of notices) entries['bin/notices/' + file] = digest(join(root, 'native/notices', file))
  for (const target of targets) {
    const host = release.hosts[target]
    const folder = 'bin/standalone/' + target + '/'
    entries['bin/vessel-' + target] = release.listeners[target]
    entries[folder + 'vessel'] = host.sha256
    entries[folder + 'host.json'] = hash(print(host))
    entries[folder + 'licenses.txt'] = host.licenseSha256
  }
  return entries
}

export function stageNative(sdk) {
  const release = nativeInventory()
  const { framework } = json(join(current, 'manifest.json'))
  assert.equal(release.base, framework.sha256)
  const members = nativeMembers(release)
  const names = Object.keys(members)
  const check = expected => {
    for (const name of names) {
      const file = join(sdk, name)
      const stat = lstatSync(file)
      assert(stat.isFile(), name)
      if (name.startsWith('bin/vessel-') || name.endsWith('/vessel')) assert(stat.mode & 0o111, name)
      assert.equal(digest(file), expected[name], name)
    }
  }
  check(framework.members)
  function apply(filename, sha, files) {
    const archive = readFileSync(join(directory, filename))
    assert.equal(hash(archive), sha, 'Native input checksum mismatch: ' + filename)
    assert.ok(files.length)
    // Large synchronous stdin writes can stall the macOS packer and Git
    // waiting on one another. Keep the verified input outside the SDK.
    const scratch = mkdtempSync(join(tmpdir(),'vessel-native-'))
    try {
      const input = join(realpathSync(scratch),'native.patch')
      writeFileSync(input,gunzipSync(archive,{maxOutputLength:64 << 20}),{flag:'wx',mode:0o600})
      execFileSync('git', ['apply', '--whitespace=nowarn', ...files.map(name => '--include=' + name), input], {
        cwd: sdk, env: gitEnv(sdk), timeout:120000
      })
    } finally { rmSync(scratch,{recursive:true,force:true}) }
  }
  // Both patches start from the immutable upstream SDK. Never chain a new
  // listener on a prior listener or modify the published V8 runtime.
  const listeners = release.listenerBuild ? targets.map(t => 'bin/vessel-' + t) : []
  apply('runtime.patch.gz', release.patch, names.filter(name => !listeners.includes(name)))
  if (release.listenerBuild) apply('listeners.patch.gz', release.listenerBuild.patch, listeners)
  check(members)
  return release
}
