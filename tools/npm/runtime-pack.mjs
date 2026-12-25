import assert from 'node:assert/strict'
import { mkdirSync, renameSync, rmdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { digest, json, print, targets } from '../../standalone/vessel/shared.mjs'

// The native ABI and runtime version belong to the tested host. Reusing the
// same runtime across SDK releases must not require another 20 MB download.
export function packRuntimes(sdk, stage, pkg, release, pack) {
  const dir = join(sdk, 'bin/standalone')
  const runtimes = {}
  for (const target of targets) {
    const name = 'vessel-react-runtime-' + target
    const version = release.version
    const src = join(dir, target)
    const host = json(join(src, 'host.json'))
    assert.deepEqual(host, release.hosts[target])
    assert.equal(host.version, version)
    assert.equal(host.target, target)
    assert.equal(digest(join(src, 'vessel')), host.sha256)
    assert.equal(digest(join(src, 'licenses.txt')), host.licenseSha256)
    const descriptor = digest(join(src, 'host.json'))

    // The project can cross-compile, so these are build inputs with no
    // install scripts, platform restrictions or executable npm entry points.
    const build = join(stage, name)
    mkdirSync(build)
    renameSync(src, join(build, 'runtime'))
    writeFileSync(join(build, 'package.json'), print({
      name, version, description: 'Vessel standalone runtime for ' + target,
      homepage: pkg.homepage, repository: pkg.repository,
      files: ['runtime'], license: 'SEE LICENSE IN runtime/licenses.txt'
    }))
    writeFileSync(join(build, 'README.md'), [
      '# Vessel standalone runtime for ' + target, '',
      'Vessel downloads this build input when targeting ' + target + '.',
      'Install vessel-react to build an app. See runtime/licenses.txt for notices.', ''
    ].join('\n'))
    const archive = pack(build, version)
    assert(archive.size < 24 * 1024 * 1024, 'Unexpected runtime size for ' + target)
    runtimes[target] = { ...archive, descriptor }
  }
  rmdirSync(dir)
  writeFileSync(join(sdk, 'bin/runtimes.json'), print(runtimes))
  return runtimes
}
