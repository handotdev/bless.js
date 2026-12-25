// Start with an empty HOME, npx, npm and Vessel cache for each trial. The
// loopback registry measures actual requested archive sizes without modeling
// internet bandwidth, DNS or TLS. Keep this separate from the 100-page app.
import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { cpus, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { round } from '../../../bench/http.mjs'
import { localRegistry } from '../../../tests/npm-registry.mjs'
import { digest, json, root } from '../../../tests/support.mjs'
import { program, reference } from './fixture.mjs'

const [tag, directory, mode='smoke'] = process.argv.slice(2)
assert(/^[a-z0-9-]+$/.test(tag ?? '') && directory && ['smoke','study'].includes(mode))
const rounds = mode==='study' ? 12 : 1
const paths = {baseline:resolve(directory), candidate:join(root,'.work/npm-release')}
const pinned = reference(paths.baseline)
const { revision, ...prior } = pinned
assert(revision)
assert.deepEqual(json(join(paths.baseline,'manifest.json')), prior)
const candidate = json(join(paths.candidate,'manifest.json'))
assert.equal(candidate.version,prior.version)
const target = process.platform+'-'+process.arch
const report = {
  mode, rounds, started:new Date(), cpu:cpus()[0].model, target, node:process.version,
  npm:execFileSync('npm',['--version'],{encoding:'utf8'}).trim(), revision,
  inputs:{baseline:prior.framework.integrity, candidate:candidate.framework.integrity},
  transfers:{}, builds:{}, rows:[]
}
const out = join(root,'.work/npm-benchmarks')
mkdirSync(out,{recursive:true})
const file = join(out,tag+'.json')
writeFileSync(file,'{}\n',{flag:'wx'})
const save = () => writeFileSync(file, JSON.stringify(report,null,2)+'\n')
const exec = promisify(execFile)
const total = list => list.reduce((sum, item)=>sum+item.bytes,0)

async function trial(i,arm) {
  const home = realpathSync(mkdtempSync(join(tmpdir(),'vessel-first-')))
  let registry
  try {
    const app = join(home,'my-app')
    const mirror = await localRegistry(paths[arm],home,app)
    registry = mirror.registry
    const { env, downloads } = mirror
    async function timed(cwd,bin,args) {
      const start = performance.now()
      await exec(bin,args,{cwd,env,timeout:120000})
      return round(performance.now()-start)
    }
    const install = await timed(home,'npx',['--yes','create-vessel-app@latest','my-app'])
    const packages = downloads.splice(0).sort((a,b)=>a.path.localeCompare(b.path))
    const manifest = arm==='baseline' ? prior : candidate
    for(const {filename,size} of [manifest.generator,manifest.framework])
      assert(packages.some(d=>d.path.endsWith('/'+filename) && d.bytes===size))
    assert(!packages.some(d=>d.path.includes('vessel-react-runtime-')))
    const build = await timed(app,'npm',['run','build','--','--standalone'])
    const extra = candidate.runtimes[target]
    assert.deepEqual(downloads, arm==='baseline'?[]:[{path:'/'+extra.name+'/-/'+extra.filename, bytes:extra.size}])
    const transfer = {installBytes:total(packages),runtimeBytes:total(downloads),packages,downloads}
    report.transfers[arm] ??= transfer
    assert.deepEqual(transfer,report.transfers[arm])
    const info = json(join(app,'.vessel/build/standalone.json'))
    assert.equal(info.target,target)
    const exe = join(app,'dist/my-app')
    const hash = digest(exe)
    assert.equal(info.sha256,hash)
    const graph = json(join(app,'.vessel/build/manifest.json'))
    const scripts = graph.assets.filter(asset=>asset.path.endsWith('.js')).map(asset=>[asset.path,digest(join(app,'.vessel/build',asset.file))])
    const result = { hash, host:info.hostSha256, bytes:info.bytes, program:program(exe,info.hostBytes), scripts }
    report.builds[arm] ??= result
    assert.deepEqual(result,report.builds[arm])
    const elapsed = round(install+build)
    report.rows.push({i,arm,install,build,elapsed})
    console.log(i,arm,'create',Math.round(install),'build',Math.round(build),'total',Math.round(elapsed))
    save()
  } finally {
    registry?.close()
    registry?.closeAllConnections()
    rmSync(home,{recursive:true,force:true})
  }
}

for(let i=0;i<rounds;i++) for (const arm of i%2 ? ['candidate','baseline'] : ['baseline','candidate'])
  await trial(i,arm)
assert.deepEqual(report.builds.baseline,report.builds.candidate,'Default starter output changed')
report.finished = new Date()
save()
console.log('Saved',file)
