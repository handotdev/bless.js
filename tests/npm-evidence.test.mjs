// Keep the two local studies auditable without rerunning hardware timings in CI.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { join } from 'node:path'
import { digest, json, root } from './support.mjs'
import { summarize } from '../tools/npm/benchmarks/summary.mjs'

const npm = join(root,'tools/npm')
const original = json(join(npm,'releases/0.2.0-alpha.2.json'))
const result = name => json(join(npm,'benchmarks/results',name+'.json'))

for (const stage of ['initial','final']) test('Reproduce the '+stage+' lightweight study from its saved blocks',()=>{
  const report = result(stage)
  const packages = result(stage==='initial'?'initial-packages':'packages')
  assert.equal(report.mode,'study')
  assert(Date.parse(report.finished)>Date.parse(report.started))
  assert.deepEqual(report.options,{pages:100,rounds:12,requests:10000,warmup:1500,edits:10})
  const {baseline,candidate} = report.inputs
  assert.equal(baseline.integrity,original.framework.integrity)
  assert.equal(baseline.bytes,original.framework.size)
  assert.equal(candidate.integrity,packages.framework.integrity)
  assert.equal(candidate.bytes,packages.framework.size)
  assert.equal(candidate.runtimeBytes,packages.runtimes[report.platform].size)
  assert(candidate.dependencyBytes+candidate.runtimeBytes < baseline.dependencyBytes)
  assert.deepEqual(baseline.fixture,candidate.fixture)
  assert.equal(baseline.host,candidate.host)
  assert.deepEqual(baseline.js,candidate.js)
  if (stage==='final') {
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
    assert.equal(report.wire.baseline[mode].jsBytes,72551)
    assert.equal(report.wire.candidate[mode].jsBytes,0)
    assert.deepEqual(report.wire.candidate[mode].scripts,[])
  }
  assert.deepEqual(summarize(report),report.summary)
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
