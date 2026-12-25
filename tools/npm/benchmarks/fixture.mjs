// Use installed npm packages with the scorecard app, never workspace SDK code.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, closeSync, constants, copyFileSync, existsSync, openSync, readSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { bench, generate, root } from '../../../bench/fixture.mjs'
import { round } from '../../../bench/http.mjs'
import { tabIcon } from '../../../standalone/frameworks/projects.mjs'
import { digest, json, text } from '../../../tests/support.mjs'

const release = join(root, '.work/npm-release')
const original = json(join(root, 'tools/npm/releases/0.2.0-alpha.2.json'))

export function reference(directory) {
  const record = join(resolve(directory),'reference.json')
  if (!existsSync(record)) return original
  const expected = json(join(import.meta.dirname,'results/main-packages.json'))
  assert.deepEqual(json(record),expected,'Unexpected comparison packages')
  return expected
}
const target = process.platform + '-' + process.arch
const save = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + '\n')
const timed = fn => {
  const start = performance.now()
  const value = fn()
  return { value, ms:round(performance.now()-start) }
}

function copyArchive(archive, pin, file) {
  const data = readFileSync(archive)
  assert.equal(data.byteLength, pin.size)
  assert.equal('sha512-' + createHash('sha512').update(data).digest('base64'), pin.integrity, archive)
  copyFileSync(archive, file, constants.COPYFILE_FICLONE)
}

// Use npm's actual installed tree, excluding optional packages for other
// platforms. Sum unique archive bytes, not install time or unpacked sizes.
function installedBytes(app, cache, pin) {
  const seen = new Set()
  let bytes = 0
  for (const { integrity } of Object.values(json(join(app,'node_modules/.package-lock.json')).packages)) {
    if (seen.has(integrity)) continue
    seen.add(integrity)
    if (integrity === pin.integrity) { bytes += pin.size; continue }
    assert(integrity.startsWith('sha512-'))
    const hex = Buffer.from(integrity.slice(7),'base64').toString('hex')
    bytes += statSync(join(cache,'_cacache/content-v2/sha512',hex.slice(0,2),hex.slice(2,4),hex.slice(4))).size
  }
  assert(seen.has(pin.integrity))
  return bytes
}

// When disk space is tight a benchmark may reuse physical storage for
// identical hosts. Only the fresh, temporary install is touched. Both arms
// still use regular private files and the installation timer is over.
function shareStorage(file, platform) {
  const base = process.env.VESSEL_BENCH_HOSTS
  if (!base) return
  const sha = json(join(root,'standalone/production/packages/manifest.json')).hosts[platform].sha256
  assert.equal(digest(file),sha)
  const clone = file+'.clone'
  const original = join(resolve(base),platform,'vessel')
  assert(!existsSync(clone))
  if (process.platform === 'darwin') execFileSync('/bin/cp',['-c',original,clone])
  else copyFileSync(original,clone,constants.COPYFILE_EXCL | constants.COPYFILE_FICLONE_FORCE)
  assert.equal(digest(clone),sha)
  chmodSync(clone,statSync(file).mode & 0o777)
  renameSync(clone,file)
}

export function prepare(dir, arm, { old, pages = 100, baseline = original, prefetch = true } = {}) {
  const info = json(join(release, 'manifest.json'))
  const pin = arm === 'baseline' ? { ...baseline.framework, version:baseline.version } : info.framework
  const sdk = arm === 'baseline' ? resolve(old) : join(release, pin.filename)
  const home = join(dir, 'home')
  const app = join(dir, 'listening-room')
  const archive = arm === 'candidate' ? join(release, info.generator.filename) : join(dirname(resolve(old)),baseline.generator.filename)
  const generator = arm === 'candidate' ? info.generator : baseline.generator
  const bytes = readFileSync(archive)
  assert.equal(bytes.length,generator.size)
  assert.equal('sha512-' + createHash('sha512').update(bytes).digest('base64'),generator.integrity)
  const unpack = name => JSON.parse(execFileSync('tar', ['-xOzf',archive,'package/'+name]))
  const pkg = unpack('template/package.json')
  const lock = unpack('runtime/starter-lock.json')
  const entry = lock.packages['node_modules/vessel-react']
  const dep = 'file:vendor/vessel-react.tgz'
  pkg.name = lock.name = lock.packages[''].name = 'listening-room'
  pkg.dependencies['vessel-react'] = lock.packages[''].dependencies['vessel-react'] = dep
  Object.assign(entry, {version:pin.version, integrity:pin.integrity, resolved:dep})
  mkdirSync(home, {recursive:true})
  mkdirSync(join(app,'vendor'), {recursive:true})
  copyArchive(sdk, pin, join(app,'vendor/vessel-react.tgz'))
  save(join(app,'package.json'), pkg)
  save(join(app,'package-lock.json'), lock)
  const env = {
    PATH:process.env.PATH.split(':').filter(p=>!p.includes('node_modules')).join(':'),
    HOME:home, CI:'1', LANG:'en_US.UTF-8', NO_COLOR:'1',
    npm_config_audit:'false', npm_config_fund:'false', npm_config_offline:'true',
    npm_config_cache:process.env.npm_config_cache || join(root,'.work/npm'),
    npm_config_userconfig:'/dev/null', npm_config_globalconfig:join(home,'empty-npmrc'),
    npm_config_update_notifier:'false', VESSEL_RUNTIME_CACHE:join(home, 'cache')
  }
  const run = (cmd,args) => execFileSync(cmd,args,{cwd:app,env,encoding:'utf8',timeout:120000,stdio:['ignore','pipe','pipe']})
  const install = timed(()=>run('npm',['ci','--offline']))
  const bin = join(app,'node_modules/.bin/vessel')
  const resolved = name => json(join(app,'node_modules',name,'package.json'))
  const actual = resolved('vessel-react')
  assert.equal(actual.version,pin.version)
  assert.deepEqual(actual.dependencies,entry.dependencies)
  const versions = Object.fromEntries(['react','react-dom','typescript','esbuild'].map(name=>[name,resolved(name).version]))
  const details = { version:pin.version, bytes:pin.size, integrity:pin.integrity, installMs:install.ms, versions }
  details.dependencyBytes = installedBytes(app,env.npm_config_cache,pin)
  if (arm === 'baseline' && process.env.VESSEL_BENCH_HOSTS) {
    const dir = join(app,'node_modules/vessel-react/bin/standalone')
    for (const t of Object.keys(info.runtimes)) shareStorage(join(dir,t,'vessel'),t)
  }
  if (arm !== 'baseline' && prefetch) {
    // Simulate a preloaded npm mirror with an integrity-pinned archive. No
    // network time is estimated. Measure this one-off cost separately.
    const runtime = info.runtimes[target]
    const vendor = join(app,'vendor',runtime.filename)
    copyArchive(join(release,runtime.filename), runtime, vendor)
    details.prefetchMs = timed(()=>run(process.execPath,[bin,'runtime','--offline'])).ms
    details.runtimeBytes = runtime.size
    rmSync(vendor)
    shareStorage(join(env.VESSEL_RUNTIME_CACHE,target+'-'+runtime.descriptor,'vessel'),target)
  }
  details.fixture = generate('bless',pages,app)
  for (const file of readdirSync(join(app,'app'),{recursive:true})) {
    if (!file.endsWith('.tsx')) continue
    const path = join(app,'app',file)
    writeFileSync(path,text(path).replaceAll('from "blessjs"','from "vessel-react"'))
  }
  copyFileSync(join(bench,'bless/tsconfig.json'),join(app,'tsconfig.json'))
  tabIcon(app)
  return { app, run, bin, env, details, view:join(app,'app/view.tsx'), exe:join(app,'dist/listening-room') }
}

// The standalone payload starts with a length-prefixed route table and
// server program. Inspect them directly after timing. Version metadata and
// the macOS code signature legitimately differ between releases.
export function program(exe, start) {
  const fd = openSync(exe, 'r')
  const word = Buffer.alloc(4)
  function item() {
    assert.equal(readSync(fd,word,0,4,start),4)
    const size = word.readUInt32LE(0)
    assert(size > 0 && size < 64 * 1024 * 1024)
    const bytes = Buffer.alloc(size+1)
    assert.equal(readSync(fd,bytes,0,size+1,start+4),size+1)
    assert.equal(bytes[size],0)
    start += size+5
    return createHash('sha256').update(bytes.subarray(0,size)).digest('hex')
  }
  try {
    assert(Number.isSafeInteger(start) && start > 0)
    return {table:item(),server:item()}
  } finally { closeSync(fd) }
}

export function build(fixture, clean = true) {
  const { app, exe, run } = fixture
  if (clean) for (const file of ['.vessel','dist','tsconfig.tsbuildinfo'])
    rmSync(join(app,file),{recursive:true,force:true})
  const { ms } = timed(()=>run('npm',['run','build','--','--standalone']))
  const report = json(join(app,'.vessel/build/standalone.json'))
  const manifest = json(join(app,'.vessel/build/manifest.json'))
  assert.equal(report.sha256,digest(exe))
  const page = manifest.routes.find(r=>r.pattern==='/records/[slug]')
  assert(page.loader)
  assert(page.js.length)
  const js = page.js.map(path => {
    const meta = manifest.assets.find(a=>a.path===path)
    return {path, bytes:meta.bytes, digest:digest(join(app,'.vessel/build',meta.file))}
  })
  return { ms, compilerMs:report.totalMs, sha256:report.sha256, host:report.hostSha256,
    bytes:report.bytes, program:program(exe,report.hostBytes), js, pages:manifest.routes.filter(r=>r.kind==='page').length }
}
