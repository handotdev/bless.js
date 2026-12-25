// Keep the local studies auditable without rerunning hardware timings in CI.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { join } from 'node:path'
import { digest, json, root } from './support.mjs'
import { firstInstall, summarize } from '../tools/npm/benchmarks/summary.mjs'

const npm = join(root,'tools/npm')
const original = json(join(npm,'releases/0.2.0-alpha.2.json'))
const result = name => json(join(npm,'benchmarks/results',name+'.json'))

for (const stage of ['initial','final','matched']) test('Reproduce the '+stage+' lightweight study from its saved blocks',()=>{
  const report = result(stage)
  const packages = result(stage==='final'?'packages':stage+'-packages')
  const prior = stage==='matched' ? result('main-packages') : original
  assert.equal(report.mode,'study')
  assert(Date.parse(report.finished)>Date.parse(report.started))
  assert.deepEqual(report.options,{pages:100,rounds:12,requests:10000,warmup:1500,edits:10})
  const {baseline,candidate} = report.inputs
  assert.equal(baseline.integrity,prior.framework.integrity)
  assert.equal(baseline.bytes,prior.framework.size)
  assert.equal(candidate.integrity,packages.framework.integrity)
  assert.equal(candidate.bytes,packages.framework.size)
  assert.equal(candidate.runtimeBytes,packages.runtimes[report.platform].size)
  assert(candidate.dependencyBytes+candidate.runtimeBytes < baseline.dependencyBytes)
  assert.deepEqual(baseline.fixture,candidate.fixture)
  assert.equal(baseline.host,candidate.host)
  assert.deepEqual(baseline.js,candidate.js)
  if (stage==='matched') {
    assert.equal(report.reference,prior.revision)
    assert.equal(baseline.version,prior.version)
    assert.equal(candidate.version,prior.version)
    assert.equal(baseline.exe,candidate.exe)
    assert.match(candidate.exe,/^[a-f0-9]{64}$/)
    assert.equal(baseline.exeBytes,candidate.exeBytes)
    assert.equal(candidate.js.length,7)
  }
  if (stage!=='initial') {
    for (const key of ['server','table']) assert.match(candidate.program[key],/^[a-f0-9]{64}$/)
    assert.deepEqual(baseline.program,candidate.program)
  }
  // Check complete and counterbalanced blocks even if a damaged report
  // lost both members of a pair and still has a plausible median.
  const order = Array.from({length:12},(_,i)=>(i%2 ? ['candidate','baseline'] : ['baseline','candidate'])
    .map(arm=>[i,arm])).flat()
  const check = rows => assert.deepEqual(rows.map(({i,arm})=>[i,arm]),order)
  check(report.build)
  for (const phase of ['clean','unchanged','edit','restored'])
    for (const row of report.build) assert(row[phase].ms>0 && row[phase].compilerMs>0)
  for (const concurrency of [1,32]) check(report.http.filter(r=>r.concurrency===concurrency))
  assert.equal(report.http.length,48)
  for (const schedule of ['fixed','varied']) check(report.edit.filter(r=>r.schedule===schedule))
  assert.equal(report.edit.length,48)
  for (const visit of report.edit) {
    assert.equal(visit.samples.length,10)
    for (const s of visit.samples) assert(0<=s.lower && s.lower<=s.upper && s.upper<=s.elapsed+.11)
  }
  for (const mode of ['blood','standalone']) {
    const measured = report.wire.baseline[mode]
    assert.equal(measured.jsBytes,stage==='matched'?72791:72551)
    assert.equal(measured.jsBytes,measured.scripts.reduce((sum,s)=>sum+s.bytes,0))
    assert.equal(report.wire.candidate[mode].htmlBytes,189)
    assert.equal(report.wire.candidate[mode].jsBytes,0)
    assert.deepEqual(report.wire.candidate[mode].scripts,[])
  }
  assert.deepEqual(summarize(report),report.summary)
})

test('The fresh-install comparison measured both default starters with cold caches',()=>{
  const report = result('first')
  const before = result('main-packages')
  const after = result('matched-packages')
  const sdk = after.runtimes[report.target]
  assert.equal(report.revision,before.revision)
  assert.equal(report.mode,'study')
  assert.equal(report.rounds,12)
  assert(Date.parse(report.finished)>Date.parse(report.started))
  assert.equal(report.inputs.baseline,before.framework.integrity)
  assert.equal(report.inputs.candidate,after.framework.integrity)
  assert.deepEqual(report.builds.baseline,report.builds.candidate)
  const build = report.builds.baseline
  assert.match(build.hash,/^[a-f0-9]{64}$/)
  assert(build.bytes>0 && build.scripts.length>0)
  for (const [,hash] of build.scripts) assert.match(hash,/^[a-f0-9]{64}$/)
  assert.equal(build.host,result('matched').inputs.baseline.host)
  for (const [arm,release] of [['baseline',before],['candidate',after]]) {
    const {packages,downloads,installBytes,runtimeBytes} = report.transfers[arm]
    assert.equal(installBytes,packages.reduce((sum,p)=>sum+p.bytes,0))
    for (const item of [release.generator,release.framework])
      assert(packages.some(p=>p.path.endsWith('/'+item.filename) && p.bytes===item.size))
    assert(!packages.some(p=>p.path.includes('vessel-react-runtime-')))
    assert.deepEqual(downloads,arm==='baseline'?[]:[{path:'/'+sdk.name+'/-/'+sdk.filename,bytes:sdk.size}])
    assert.equal(runtimeBytes,arm==='baseline'?0:sdk.size)
  }
  const {baseline,candidate} = report.transfers
  assert(candidate.installBytes+candidate.runtimeBytes<baseline.installBytes)
  const order = Array.from({length:12},(_,i)=>(i%2?['candidate','baseline']:['baseline','candidate'])
    .map(arm=>[i,arm])).flat()
  assert.deepEqual(report.rows.map(({i,arm})=>[i,arm]),order)
  for (const {install,build,elapsed} of report.rows)
    assert(install>0 && build>0 && Math.abs(install + build - elapsed)<0.00002)
  for (const phase of Object.values(firstInstall(report))) assert.equal(phase.pairs,12)
})

test('One-client crossover includes all six orders and a byte-identical control',()=>{
  const control = result('control')
  assert.equal(control.study,digest(join(npm,'benchmarks/results/final.json')))
  const {inputs} = result('final')
  assert.equal(control.hashes.baseline,inputs.baseline.exe)
  assert.equal(control.hashes.candidate,inputs.candidate.exe)
  assert.equal(control.hashes.control,control.hashes.baseline)
  assert.notEqual(control.hashes.baseline,control.hashes.candidate)
  assert(Date.parse(control.finished)>Date.parse(control.started))
  assert.equal(control.trials.length,36)
  assert.equal(control.requests,10000)
  const orders = new Map()
  for (let i=0;i<12;i++) {
    const trial = control.trials.filter(r=>r.i===i)
    const labels = trial.map(r=>r.arm)
    const key = labels.join('/')
    assert.deepEqual(labels.sort(),['baseline','candidate','control'])
    orders.set(key,(orders.get(key)??0)+1)
    for (const row of trial) {
      assert.equal(row.failed,0)
      assert.equal(row.complete.n,control.requests)
      assert(row.okPerSecond>0 && row.complete.p95>0)
    }
  }
  assert.deepEqual([...orders.values()],[2,2,2,2,2,2])
})
