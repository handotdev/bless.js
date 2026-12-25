// Keep the local studies auditable without rerunning hardware timings in CI.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { join } from 'node:path'
import { digest, json, root } from './support.mjs'
import { firstInstall, summarize } from '../tools/npm/benchmarks/summary.mjs'

const npm = join(root,'tools/npm')
const original = json(join(npm,'releases/0.2.0-alpha.2.json'))
const result = name => json(join(npm,'benchmarks/results',name+'.json'))
function checkOrder(rows,rounds=12) {
  const order = Array.from({length:rounds},(_,i)=>(i%2 ? ['candidate','baseline'] : ['baseline','candidate'])
    .map(arm=>[i,arm])).flat()
  assert.deepEqual(rows.map(({i,arm})=>[i,arm]),order)
}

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
    const partial = result('matched-interrupted')
    const restart = report.browserRestart
    assert(!partial.finished)
    assert.equal(restart.checkpoint,digest(join(npm,'benchmarks/results/matched-interrupted.json')))
    assert.equal(restart.visits,partial.edit.length)
    assert(Date.parse(report.started)<Date.parse(restart.time) && Date.parse(restart.time)<Date.parse(report.finished))
    for (const key of ['started','options','reference','chrome','inputs','build','http'])
      assert.deepEqual(report[key],partial[key],key)
    for (const [i,visit] of partial.edit.entries()) assert.notDeepEqual(visit.samples,report.edit[i].samples)
  }
  if (stage!=='initial') {
    for (const key of ['server','table']) assert.match(candidate.program[key],/^[a-f0-9]{64}$/)
    assert.deepEqual(baseline.program,candidate.program)
  }
  // Check complete and counterbalanced blocks even if a damaged report
  // lost both members of a pair and still has a plausible median.
  checkOrder(report.build)
  for (const phase of ['clean','unchanged','edit','restored'])
    for (const row of report.build) assert(row[phase].ms>0 && row[phase].compilerMs>0)
  for (const concurrency of [1,32]) checkOrder(report.http.filter(r=>r.concurrency===concurrency))
  assert.equal(report.http.length,48)
  for (const schedule of ['fixed','varied']) checkOrder(report.edit.filter(r=>r.schedule===schedule))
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

for (const [name,rounds] of [['mixed',12],['mixed-repeat',48],['mixed-prepared',48]]) test('Reproduce '+name+' across '+rounds+' pairs of mixed sites',()=>{
  const report = result(name)
  const matched = result('matched')
  const prepared = name==='mixed-prepared'
  const before = result('mixed-initial-packages')
  const preview = prepared ? result('matched-packages') : before
  const initialRun = result('mixed')
  assert.equal(report.mode,'mixed')
  assert(Date.parse(report.finished)>Date.parse(report.started))
  assert.equal(report.reference,matched.reference)
  assert.deepEqual(report.options,{...matched.options,rounds})
  for (const arm of ['baseline','candidate']) {
    const input = report.inputs[arm]
    const pkg = arm==='candidate' ? preview : result('main-packages')
    assert.equal(input.integrity,pkg.framework.integrity)
    assert.equal(input.bytes,pkg.framework.size)
    assert.equal(input.host,matched.inputs[arm].host)
    assert.deepEqual(input.fixture,matched.inputs[arm].fixture)
    assert.match(input.plain,/<h1>Hello<\/h1>/)
    const initial = initialRun.inputs[arm]
    if (arm==='candidate' && prepared) {
      assert.notEqual(input.exe,initial.exe)
      assert.notEqual(input.program.server,initial.program.server)
      assert.notEqual(preview.framework.integrity,before.framework.integrity)
      assert.equal(input.program.table,initial.program.table)
    } else assert.equal(input.exe,initial.exe)
    assert.deepEqual(input.js,initial.js)
  }
  const {baseline,candidate} = report.inputs
  assert.equal(baseline.plain,candidate.plain)
  assert.deepEqual([baseline.plainBytes,candidate.plainBytes],[1006,302])
  assert.deepEqual(baseline.js,candidate.js)
  assert.equal(candidate.js.length,7)
  assert.equal(baseline.program.table,candidate.program.table)
  assert.notEqual(baseline.program.server,candidate.program.server)
  assert.notEqual(baseline.exe,candidate.exe)
  assert.equal(report.http.length,4*rounds)
  for (const concurrency of [1,32])
    checkOrder(report.http.filter(r=>r.concurrency===concurrency),rounds)
  for (let i=0;i<rounds;i++)
    assert.deepEqual(report.http.slice(i*4,i*4+4).map(r=>r.concurrency),
      Math.floor(i/2)%2 ? [32,1,32,1] : [1,32,1,32])
  assert.deepEqual(summarize(report),report.summary)
})

test('The fresh-install comparison measured both default starters with cold caches',()=>{
  const report = result('first')
  const before = result('main-packages')
  const after = result('matched-packages')
  const runtime = after.runtimes[report.target]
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
    assert.deepEqual(downloads,arm==='baseline'?[]:[{path:'/'+runtime.name+'/-/'+runtime.filename,bytes:runtime.size}])
    assert.equal(runtimeBytes,arm==='baseline'?0:runtime.size)
  }
  const {baseline,candidate} = report.transfers
  assert(candidate.installBytes+candidate.runtimeBytes<baseline.installBytes)
  checkOrder(report.rows)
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
