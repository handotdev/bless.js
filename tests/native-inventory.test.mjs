import assert from 'node:assert/strict'
import test from 'node:test'
import { bloodVersion, runtimeVersion } from '../native/toolchain.mjs'
import { audit, inventory } from '../.github/scripts/native-inventory.mjs'

const report = inventory()
const sqlite = report.queries.find(q => q.package?.name === 'https://github.com/sqlite/sqlite')
const curl = report.queries.find(q => q.package?.name === 'https://github.com/curl/curl')
const known = 'CVE-2026-152923'
const success = results => async () => Response.json({ results })
const query = (entry, hosts = report.hosts, id = known) =>
  audit({ hosts, queries: [entry] }, success([{ vulns: [{ id }] }]))

test('native inventory covers locked Rust packages, V8 revisions and upstream library tags', () => {
  const { hosts, listeners, queries, sanitizer } = report
  assert.deepEqual(Object.keys(hosts), ['darwin-arm64', 'linux-arm64', 'linux-x64'])
  assert.deepEqual(Object.keys(listeners), Object.keys(hosts))
  assert.equal(report.version, runtimeVersion)
  assert(queries.some(q => q.package?.name === 'https://github.com/anomalyco/blood' && q.version === 'v' + bloodVersion))
  for (const host of Object.values(hosts)) assert.equal(host.blood, bloodVersion)
  assert.equal(sqlite.version, 'version-3.55.0')
  assert.equal(curl.version, 'curl-8_24_0')
  assert(queries.some(q => q.version === 'mbedtls-4.1.2'))
  assert(queries.some(q => q.package?.name === 'temporal_capi' && q.version === '0.2.3'))
  assert(queries.some(q => q.package?.name === 'v8' && q.version === '158.1.0'))
  assert(queries.some(q => q.commit === '297f7771e10071f09a77a53b3d1955957e4ceca5'))
  assert.equal(queries.length, new Set(queries.map(q => JSON.stringify(q))).size)
  assert.equal(sanitizer.engine, 'QuickJS-NG 0.18.0')
})

test('only public input identifiers are queried, with exact order for OSV response mapping', async () => {
  const matches = await audit(report, async (url, options) => {
    assert.equal(url, 'https://api.osv.dev/v1/querybatch')
    assert.equal(options.method, 'POST')
    assert.equal(options.redirect, 'error')
    assert.deepEqual(JSON.parse(options.body), { queries: report.queries })
    return Response.json({ results: report.queries.map(q => q === curl ? { vulns: [{ id: 'TEST-1' }] } : {}) })
  })
  assert.equal(matches.length, 1)
  assert.deepEqual(matches[0].query, curl)
  assert.equal(matches[0].decision, 'block')
})

test('FTS5 decision requires the exact advisory, tag and every reviewed binary', async () => {
  assert.equal((await query(sqlite))[0].decision, 'requires-fts5-capability-checks')
  assert.equal((await query(sqlite, report.hosts, 'TEST-2'))[0].decision, 'block')
  assert.equal((await query(curl))[0].decision, 'block')
  assert.equal((await query({ ...sqlite, version: 'version-3.55.1' }))[0].decision, 'block')
  for (const target of Object.keys(report.hosts)) {
    const hosts = structuredClone(report.hosts)
    hosts[target].sha256 = '0'.repeat(64)
    assert.equal((await query(sqlite, hosts))[0].decision, 'block')
    delete hosts[target]
    assert.equal((await query(sqlite, hosts))[0].decision, 'block')
  }
})

test('service errors, malformed reports and partial responses cannot produce a clean audit', async () => {
  const input = { queries: [sqlite], hosts: report.hosts }
  await assert.rejects(audit(input, async () => new Response('', { status: 503 })), /503/)
  await assert.rejects(audit(input, async () => { throw Error('offline') }), /offline/)
  await assert.rejects(audit(input, async () => new Response('not JSON')))
  await assert.rejects(audit(input, async () => Response.json({ error: 'partial', results: [{}] })))
  for (const results of [undefined, [], [{}, {}], [null], [{ error: 'failed' }], [{ vulns: null }],
    [{ vulns: [{}] }], [{ next_page_token: 'partial' }]]) {
    await assert.rejects(audit(input, success(results)))
  }
  assert.deepEqual(await audit(input, success([{}])), [])
})
