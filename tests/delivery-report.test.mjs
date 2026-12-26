import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { load, median, report, validate, validateSoak } from '../native/experiments/phase1/report.mjs'

test('delivery tables are reproducible from complete paired server measurements',()=>{
  assert.equal(median([4,1,3,8]),3.5)
  const path = new URL('../native/experiments/phase1/RESULTS.md',import.meta.url)
  assert.equal(report(),readFileSync(path,'utf8'))
})

test('reject a missing round, changed body or accidentally public private read',()=>{
  const source=load('macos')
  for (const change of [
    data=>data.rows.pop(),
    data=>{data.rows[0].logical='0'.repeat(64)},
    data=>{data.rows.find(r=>r.name==='private').decision='prerender'},
    data=>{data.rows.find(r=>r.name==='repeat' && r.id==='blood').bytes=262144},
    data=>{data.rows.find(r=>r.name==='mixed').bulk.count++},
    data=>{data.rows.find(r=>r.pace).pace.p95=-1},
    data=>{data.idle[0].processes++},
    data=>{data.binaries.blood=data.binaries.reference}
  ]) {
    const data=structuredClone(source)
    change(data)
    assert.throws(()=>validate(data,'darwin-arm64'),assert.AssertionError)
  }
})

test('reject changed redirect targets and recovery evidence without replacement',()=>{
  const data=load('linux-arm64-routing')
  data.rows.find(r=>r.name==='redirect').location='/wrong'
  assert.throws(()=>validate(data,'linux-arm64',true),assert.AssertionError)
  const soak=load('soak')
  for (const window of soak.windows) window.replaced=false
  assert.throws(()=>validateSoak(soak),assert.AssertionError)
})
