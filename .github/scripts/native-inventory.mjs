// The npm lock cannot describe the prebuilt Blood listeners and linked V8 hosts.
// OSV accepts public Git revisions and exact upstream tags alongside crates.io
// versions. Only those public identifiers leave the runner. No repository data,
// customer paths, private file digests or binaries are sent to the service.
// https://google.github.io/osv.dev/post-v1-querybatch/
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { nativeInventory } from '../../tools/npm/stage-native.mjs'
import { current, digest, evidence, json, label, replay, root, targets } from '../../standalone/vessel/shared.mjs'

const sqlite = 'https://github.com/sqlite/sqlite'
const production = join(root, 'standalone/production')

// These five records specifically concern optional FTS5, through 3.55.0.
// https://www.sqlite.org/fts5.html#compiling_and_using_fts5
// https://www.sqlite.org/compile.html#omit_load_extension
// standalone/engine/deps.sh builds without FTS5 and omits extension loading.
// Only these exact hosts qualify. The publish job also requires a runtime
// capability check in tests/npm-install.mjs on every target before release.
const reviewedHosts = {
  'darwin-arm64': '880f0c52da6e4b575f4bc51def5f5bcdbd62cf5f5f52284727593360e1480e8f',
  'linux-arm64': '562e314af631d6bd84c8328e8ffd4fcc432fd2affbbe0001c43fcfcd452e8eaf',
  'linux-x64': 'cd54c49f3570a604c85b42866c30364355b3ced99dc4bc6458223c55a110126e'
}
const fts5 = new Set(['CVE-2026-152923', 'CVE-2026-154739', 'CVE-2026-154740', 'CVE-2026-154741', 'CVE-2026-154742'])

export function inventory() {
  const release = json(join(production, 'release.json'))
  const manifest = join(current, 'manifest.json')
  const record = join(evidence, 'packs', label(release.pack) + '.json')
  assert.equal(digest(manifest), release.manifest)
  assert.equal(digest(record), release.receipt)
  const { hosts, listeners, version, run, listenerBuild, base, patch, blood } = nativeInventory()
  assert.equal(base, json(manifest).framework.sha256)
  assert.equal(patch, digest(join(root, 'native/prebuilt/runtime.patch.gz')))
  if (listenerBuild) assert.equal(listenerBuild.patch, digest(join(root, 'native/prebuilt/listeners.patch.gz')))
  const listenerRun = listenerBuild?.run ?? run
  label(run)
  const lock = join(root, 'standalone/vessel/notice-lock.json')
  const { pinned, crates, temporal, v8, rust } = json(lock)
  assert.deepEqual(Object.keys(hosts).sort(), targets)
  assert.deepEqual(Object.keys(listeners).sort(), targets)
  const components = new Map()
  const git = (name, version) => components.set(name, { package: { ecosystem: 'GIT', name }, version })
  for (const target of targets) {
    const build = json(join(evidence, 'hosts', run, target + '.json'))
    const listener = json(join(evidence, 'listeners', listenerRun, target + '.json'))
    const { info, source } = build
    for (const item of [build, listener]) {
      assert.equal(item.run, item === listener ? listenerRun : run)
      assert.equal(item.target, target)
      replay(item.source)
    }
    assert.equal(build.variant, 'wired')
    assert.equal(listener.output.sha256, listeners[target])
    assert.equal(listener.blood, blood)
    const compiler = '.work/blood/' + blood + '/macos-arm64/blood'
    assert.match(source[compiler], /^[a-f0-9]{64}$/)
    assert.equal(source[compiler], listener.source[compiler])
    assert.equal(source['standalone/vessel/notice-lock.json'], digest(lock))
    assert.deepEqual(hosts[target], info)
    assert.equal(info.target, target)
    assert.deepEqual(info.components, { staticEngine: 'rusty_v8 ' + v8, temporal, rust })
    for (const field of ['js','blood','sqlite','curl','mbedtls']) {
      assert.equal(info[field], hosts[targets[0]][field], 'Review mixed native component versions')
    }
  }
  const host = hosts[targets[0]]
  git('https://github.com/anomalyco/blood', 'v' + host.blood)
  git(sqlite, 'version-' + host.sqlite)
  git('https://github.com/curl/curl', 'curl-' + host.curl.replaceAll('.', '_'))
  git('https://github.com/Mbed-TLS/mbedtls', 'mbedtls-' + host.mbedtls)
  git('https://github.com/rust-lang/rust', rust)
  for (const path of [...Object.keys(crates), 'v8-' + v8]) {
    const key = path.split('/')[0]
    const [, name, version] = /^(.+)-(\d+\.\d+\.\d+)$/.exec(key)
    components.set(key, { package: { ecosystem: 'crates.io', name }, version })
  }
  assert(components.has('temporal_capi-' + temporal))
  // Include pinned upstream V8 and submodule revisions, including optional
  // build inputs. The Rust license URLs use the toolchain tag queried above.
  for (const { url } of pinned) {
    if (url.startsWith('https://raw.githubusercontent.com/rust-lang/rust/' + rust + '/')) continue
    const [, commit] = /\/([a-f0-9]{40})\//.exec(url)
    components.set(commit, { commit })
  }
  const sanitizer = json(join(production, 'evidence/sanitizers.json'))
  return {
    version, hosts, listeners, queries: [...components.values()],
    sanitizer: { engine: sanitizer.engine, instrument: sanitizer.instrument, targets: Object.keys(sanitizer.records) },
    limits: 'Includes optional build inputs. OSV coverage is incomplete for native and forked code. Review Blood, V8 backports, bundled libraries and system dependencies separately. The retained QuickJS harness does not validate production V8.'
  }
}

export async function audit({ hosts, queries }, request = fetch) {
  const response = await request('https://api.osv.dev/v1/querybatch', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30000),
    headers: { 'content-type': 'application/json' }, body: JSON.stringify({ queries })
  })
  assert.ok(response.ok, 'OSV lookup failed with HTTP ' + response.status)
  const payload = await response.json()
  assert.deepEqual(Object.keys(payload), ['results'], 'Unexpected OSV response')
  const { results } = payload
  assert(Array.isArray(results) && results.length === queries.length && results.length, 'Incomplete OSV response')
  const matches = []
  for (const [i, row] of results.entries()) {
    // OSV returns {} for an empty result. Fail on partial, paginated or
    // unrecognized responses instead of silently dropping unreviewed records.
    assert(row && typeof row === 'object' && !Array.isArray(row) &&
      Object.keys(row).every(k => k === 'vulns') &&
      (!('vulns' in row) || Array.isArray(row.vulns)), 'Incomplete or unexpected OSV result')
    const query = queries[i]
    for (const { id, modified } of row.vulns ?? []) {
      assert.match(id, /^[A-Za-z0-9_.:-]+$/)
      const conditional = query.package?.ecosystem === 'GIT' && query.package.name === sqlite &&
        query.version === 'version-3.55.0' && fts5.has(id) &&
        Object.keys(hosts).length === targets.length &&
        targets.every(t => hosts[t]?.sqlite === '3.55.0' && hosts[t].sha256 === reviewedHosts[t])
      matches.push({ id, modified, query, url: 'https://osv.dev/vulnerability/' + id,
        decision: conditional ? 'requires-fts5-capability-checks' : 'block' })
    }
  }
  return matches
}

if (process.argv[1] === import.meta.filename) {
  const report = inventory()
  if (process.argv[2] === '--audit') {
    report.matches = await audit(report)
    report.checkedAt = new Date().toISOString()
    console.error('Queried ' + report.queries.length + ' public native inputs. OSV matches: ' + report.matches.length)
    for (const m of report.matches) {
      console.error(m.decision, m.url)
      if (m.decision === 'block') process.exitCode = 1
    }
    if (report.matches.some(m => m.decision !== 'block')) {
      console.error('Publication requires proof on all three native targets that FTS5 and extension loading are unavailable.')
    }
  } else assert.equal(process.argv.length, 2, 'Expected --audit or no arguments')
  console.error(report.limits)
  console.log(JSON.stringify(report, null, 2))
}
