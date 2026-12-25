// Only the maintainer checkout needs Git. npm users get the complete, verified
// binaries and never apply a patch or download a compiler.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { bloodVersion, runtimeVersion } from '../../native/toolchain.mjs'
import { current, digest, hash, json, print, root, targets } from '../../standalone/vessel/shared.mjs'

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
  const archive = readFileSync(join(directory, 'runtime.patch.gz'))
  assert.equal(hash(archive), release.patch, 'Native input checksum mismatch')
  execFileSync('git', ['apply', '--whitespace=nowarn', ...names.map(name => '--include=' + name), '-'], {
    cwd: sdk, env: gitEnv(sdk), input: gunzipSync(archive, { maxOutputLength: 64 << 20 })
  })
  check(members)
  return release
}
