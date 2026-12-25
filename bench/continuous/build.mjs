import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { closeSync, mkdirSync, openSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { adapters, fingerprint, read, save, targets, validate } from './suite.mjs'
import { fixture, lockFor, pack } from './fixture.mjs'

export const appDirectory = (apps, target) =>
  join(apps, target.role === 'reference' ? 'reference' : 'current', adapters[target.adapter].app)

function npm(dir, log, ...args) {
  const fd = openSync(log, 'wx', 0o600)
  try {
    execFileSync('npm', args, {
      cwd: dir, stdio: ['ignore',fd,fd], timeout: 300000,
      env: { ...process.env, CI: '1', NODE_ENV: args[0] === 'ci' ? 'development' : 'production',
        NEXT_TELEMETRY_DISABLED: '1', NEXT_AGENT_RULES: '0', NITRO_TELEMETRY_DISABLED: '1',
        npm_config_registry: 'https://registry.npmjs.org/', npm_config_audit: 'false',
        npm_config_fund: 'false', npm_config_fetch_retries: '2' }
    })
  } catch (error) {
    console.error(readFileSync(log,'utf8').slice(-3000))
    throw error
  } finally {
    closeSync(fd)
  }
}

function fileHash(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}

export function build(config, work, evidence, control=false) {
  validate(config)
  assert.equal(process.versions.node, config.node)
  assert(['linux','darwin'].includes(process.platform))
  assert(['arm64','x64'].includes(process.arch))
  const apps = join(work,'apps')
  const anchor = lockFor(config,'vessel').packages['node_modules/vessel-react']
  const revision = process.env.BENCH_COMMIT ?? 'HEAD'
  if (process.env.GITHUB_ACTIONS) assert.equal(revision, 'HEAD', 'CI must use the triggering revision')
  const candidate = pack(work, anchor.version, revision)
  const { sha, tree, integrity } = candidate
  const baseRevision = control ? sha : process.env.BENCH_BASE
  const base = baseRevision ? pack(join(work,'base'), anchor.version, baseRevision) : null
  if (control) assert.equal(base.integrity, integrity, 'Same-code packages have different contents')
  const reference = base ? { sha:base.sha, tree:base.tree, integrity:base.integrity }
    : { version:anchor.version, integrity:anchor.integrity }
  console.log('Compare', sha, 'with', reference.sha ?? reference.version)
  const builds = {}
  mkdirSync(join(evidence, 'logs'), { recursive: true })
  for (const target of targets(config)) {
    const { id, adapter, role } = target
    console.log('Build', id)
    const { entry } = adapters[adapter]
    const cwd = appDirectory(apps, target)
    const archive = role === 'candidate' ? candidate : role === 'reference' ? base : null
    const receipt = fixture(config, target, cwd, archive)
    const module = join(cwd,'node_modules',entry)
    const lock = join(cwd, 'package-lock.json')
    const resolved = fileHash(lock)
    const log = join(evidence,'logs',id)
    npm(cwd, log + '.install.log', 'ci','--include=dev','--include=optional','--ignore-scripts','--prefer-offline')
    const installed = read(join(module,'package.json'))
    assert.equal(installed.version, receipt.version)
    assert.equal(installed.name, entry)
    if (role !== 'peer') {
      assert.deepEqual(installed.dependencies, anchor.dependencies,
        'Vessel SDK dependencies changed. Refresh the reference lock before comparing.')
      // Check actual installed bytes, even when the two npm version strings match.
      const verified = read(join(cwd, 'node_modules/.package-lock.json')).packages['node_modules/vessel-react']
      assert.equal(verified.integrity, receipt.integrity, 'Installed a different Vessel SDK')
      assert.equal(verified.resolved, archive ? 'file:candidate.tgz' : anchor.resolved)
      const source = {}
      for (const item of readdirSync(module, { recursive:true, withFileTypes:true })) {
        if (!item.isFile()) continue
        const path = join(item.parentPath,item.name)
        const name = path.slice(module.length + 1)
        if (/^(src|bin)\//.test(name)) source[name] = fileHash(path)
      }
      assert(Object.keys(source).length > 10)
      receipt.sdkHash = fingerprint(Object.entries(source).sort())
    }
    for (const name of ['react','react-dom']) {
      assert.equal(read(join(cwd,'node_modules',name,'package.json')).version, receipt.react)
    }
    const start = performance.now()
    const flags = adapter === 'standalone' ? ['--','--standalone'] : []
    npm(cwd, log + '.build.log', 'run','build', ...flags)
    receipt.buildMs = performance.now() - start
    if (adapter === 'standalone') receipt.executable = fileHash(join(cwd,'dist/listening-room'))
    assert.equal(fileHash(lock), resolved, 'Build changed a lockfile')
    builds[id] = { ...target, ...receipt, resolvedLock: resolved }
    if (role === 'reference') {
      assert.equal(receipt.sourceHash, builds[adapter].sourceHash)
      assert.equal(receipt.lockHash, builds[adapter].lockHash)
    }
  }
  assert.equal(new Set(Object.values(builds).map(b=>b.react)).size, 1, 'Match React versions')
  const result = { sha, tree, integrity, reference, builds, npm:execFileSync('npm',['--version'],{encoding:'utf8'}).trim() }
  save(join(evidence, 'build.json'), result)
  return result
}
