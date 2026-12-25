// Plan from the registry under the workflow's concurrency lock. A rerun
// compares the actual packages, so unchanged builds need no new version.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'

const registry = 'https://registry.npmjs.org/'
const directory = '.work/npm-release'
const manifest = join(directory, 'manifest.json')
const names = { framework: 'vessel-react', generator: 'create-vessel-app' }
const minimum = 5 // alpha.3 and alpha.4 were allocated to separate previews.
const versionOf = n => '0.2.0-alpha.' + n
function number(version) {
  const match = /^0\.2\.0-alpha\.([1-9]\d*)$/.exec(version)
  assert.ok(match && Number.isSafeInteger(Number(match[1])), 'Unexpected npm release line: ' + version)
  return Number(match[1])
}

async function lookup(name) {
  const response = await fetch(registry + name, { signal: AbortSignal.timeout(20000) })
  assert.ok(response.ok, name + ' HTTP ' + response.status)
  const data = await response.json()
  assert.equal(data.name, name)
  const latest = data['dist-tags'].latest
  number(latest)
  assert.ok(data.versions[latest]?.dist.integrity)
  return { latest, versions: data.versions }
}

function highest({ versions }) {
  return Math.max(0, ...Object.keys(versions).filter(v => v.startsWith('0.2.0-alpha.')).map(number))
}

export function plan([sdk, cli], pack) {
  const current = Math.max(highest(sdk), highest(cli))
  const version = versionOf(current)
  if (current >= minimum && sdk.latest === version) {
    const candidate = pack(version)
    if (sdk.versions[version].dist.integrity === candidate.framework.integrity) {
      if (!cli.versions[version]) return candidate // Previous run stopped between publishes.
      if (cli.latest === version && cli.versions[version].dist.integrity === candidate.generator.integrity)
        return candidate // Both are live. Only the smoke test needs to run again.
    }
  }
  return pack(versionOf(Math.max(minimum, current + 1)))
}

function pack(version) {
  execFileSync(process.execPath, ['tools/npm/pack.mjs'], {
    stdio: 'inherit', env: { ...process.env, VESSEL_NPM_VERSION: version }
  })
  const release = JSON.parse(readFileSync(manifest))
  assert.equal(release.version, version)
  return release
}

export function needsPublish(state, item, version) {
  assert.ok(number(version) >= highest(state), 'A newer version exists. Run the workflow again on main.')
  const existing = state.versions[version]
  if (!existing) return true
  assert.equal(state.latest, version, item.name + ' is no longer latest')
  assert.equal(existing.dist.integrity, item.integrity, item.name + ' version already has different bytes')
  return false
}

function digest(file, algorithm) {
  return createHash(algorithm).update(readFileSync(file)).digest('base64')
}

const platforms = ['darwin-arm64', 'linux-arm64', 'linux-x64']

export function runtimeInputs({runtimes}) {
  assert.deepEqual(Object.keys(runtimes ?? {}).sort(),platforms,'Incomplete runtime inventory')
  return platforms.map(platform=>{
    const item = runtimes[platform]
    const name = 'vessel-react-runtime-' + platform
    number(item.version)
    assert.equal(item.name, name)
    assert.equal(item.filename,name + '-' + item.version + '.tgz')
    assert.match(item.descriptor,/^[a-f0-9]{64}$/)
    assert.match(item.integrity,/^sha512-[A-Za-z0-9+/]{86}==$/)
    return item
  })
}

// The release identity covers only the SDK and installer. Their build inputs
// have independent versions and must be available before either latest moves.
export async function requireRuntimes(release, request = fetch) {
  await Promise.all(runtimeInputs(release).map(async item=>{
    const label = item.name + '@' + item.version
    const response = await request(registry + item.name + '/' + item.version,{signal:AbortSignal.timeout(20000)})
    assert.ok(response.ok, label + ' returned HTTP ' + response.status + '. Release the verified runtime first.')
    const data = await response.json()
    assert.equal(data.name,item.name)
    assert.equal(data.version,item.version)
    assert.equal(data.dist.integrity,item.integrity,label + ' has different bytes')
    assert.equal(data.dist.tarball,registry + item.name + '/-/' + item.filename)
  }))
}

function verify(release) {
  assert.ok(number(release.version) >= minimum)
  for (const item of runtimeInputs(release)) {
    assert.equal('sha512-' + digest(join(directory, item.filename), 'sha512'), item.integrity)
  }
  for (const [key, name] of Object.entries(names)) {
    const item = release[key]
    assert.equal(item.name, name)
    assert.equal(item.filename, name + '-' + release.version + '.tgz')
    assert.equal('sha512-' + digest(join(directory, item.filename), 'sha512'), item.integrity)
  }
}

const npmArgs = item => ['publish', join(directory, item.filename), '--ignore-scripts',
  '--access=public', '--tag=latest', '--registry=' + registry]

async function prepare() {
  const release = plan(await Promise.all(Object.values(names).map(lookup)), pack)
  verify(release)
  for (const item of [...runtimeInputs(release),release.framework,release.generator]) {
    const result = JSON.parse(execFileSync('npm', [...npmArgs(item), '--dry-run', '--json']))
    assert.equal(result.name, item.name)
    assert.equal(result.version, item.version)
    assert.equal(result.integrity, item.integrity)
    console.log('Reviewed ' + result.id + ' · ' + result.entryCount + ' files')
  }
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, 'version=' + release.version + '\ndigest=' + digest(manifest, 'sha256') + '\n')
  }
}

// npm can acknowledge a publish several minutes before the version and
// latest tag reach the registry. Poll the read side only. Never retry a PUT.
export async function waitForRegistry(item, version, read = lookup, sleep = wait) {
  for (let attempt = 0; attempt <= 72; attempt++) {
    const state = await read(item.name)
    if (state.latest === version) {
      assert.equal(needsPublish(state, item, version), false)
      return
    }
    assert.ok(highest(state) <= number(version), 'A newer version reached npm')
    if (attempt === 72) throw Error('Timed out verifying ' + item.name + '@' + version)
    if (attempt % 6 === 0) console.log('Waiting for npm to process ' + item.name + '@' + version)
    await sleep(10000)
  }
}

async function publish() {
  const { GITHUB_REPOSITORY, GITHUB_REF, GITHUB_ACTIONS, RELEASE_DIGEST } = process.env
  assert.equal(GITHUB_ACTIONS, 'true')
  assert.equal(GITHUB_REPOSITORY, 'handotdev/vessel.js')
  assert.equal(GITHUB_REF, 'refs/heads/main')
  assert.equal(digest(manifest, 'sha256'), RELEASE_DIGEST)
  const release = JSON.parse(readFileSync(manifest))
  verify(release)
  await requireRuntimes(release)
  const { version, framework, generator } = release
  // Check both packages before writing either. Recheck the installer after
  // the SDK reaches the public registry. Never repoint an existing tag.
  needsPublish(await lookup(generator.name), generator, version)
  for (const item of [framework, generator]) {
    if (needsPublish(await lookup(item.name), item, version)) {
      execFileSync('npm', npmArgs(item), { stdio: 'inherit' })
      await waitForRegistry(item, version)
    }
    console.log('Verified ' + item.name + '@' + version + ' on npm')
  }
}

if (process.argv[1] === import.meta.filename) {
  if (process.argv[2] === 'prepare') await prepare()
  else if (process.argv[2] === 'publish') await publish()
  else if (process.argv[2] === 'check-runtimes') {
    const release = JSON.parse(readFileSync(manifest))
    verify(release)
    await requireRuntimes(release)
    console.log('All three pinned runtimes are available on npm.')
  } else throw Error('Use prepare, check-runtimes or publish.')
}
