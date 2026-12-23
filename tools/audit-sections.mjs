// Recompute both large-index trials from the actual per-request browser log.
// The second trial also records the explain manifest and failure injection.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spread } from '../bench/report.mjs'

for (const label of ['section-index','section-confirm']) {
  const report=JSON.parse(readFileSync('evidence/bench/'+label+'/run.json','utf8'))
  assert.equal(report.passed,true)
  assert.equal(report.rows.length,40)
  assert.notEqual(report.artifacts.sections,report.artifacts.single)
  if (label==='section-confirm') {
    assert.equal(report.index.deferred.count,1)
    assert.equal(report.index.deferred.forPath.prefix,'sets')
    assert.deepEqual(report.recovery.map(r=>r.map),['root','section'])
    for (const r of report.recovery) {
      assert.ok(r.failures>0)
      assert.deepEqual(r.requests,['document'])
    }
  }
  const computed=[]
  for (const role of ['single','sections']) for (const intent of [false,true]) {
    const rows=report.rows.filter(r=>r.role===role && r.intent===intent)
    assert.deepEqual(rows.map(r=>r.trial),Array.from({length:10},(_,i)=>i))
    const totals={initial:[],intent:[],navigation:[]}
    for (const {assets,clickToStateMs} of rows) {
      assert.ok(Number.isFinite(clickToStateMs) && clickToStateMs>0)
      const maps=assets.filter(a=>a.index)
      const phases=role==='single'?['initial']:['initial',intent?'intent':'navigation']
      assert.deepEqual(maps.map(a=>a.phase),phases)
      assert.equal(assets.filter(a=>a.path==='/sets/s0001').length,1)
      assert.ok(assets.every(a=>a.phase!=='intent'||a.index))
      assert.ok(maps.every(a=>a.gzip>0 && a.raw>0 && a.path.startsWith('/_bless/routes-')))
      if (report.index && role==='sections') {
        assert.deepEqual(maps.map(a=>[a.path,a.raw,a.gzip]),
          [report.index,report.index.deferred.forPath].map(a=>[a.url,a.bytes,a.gzip]))
      }
      for (const [name,bytes] of Object.entries(totals))
        bytes.push(maps.filter(a=>a.phase===name).reduce((sum,item)=>sum+item.gzip,0))
    }
    computed.push({role,intent,initial:spread(totals.initial),anticipation:spread(totals.intent),
      navigation:spread(totals.navigation),ms:spread(rows.map(r=>r.clickToStateMs))})
  }
  assert.deepEqual(report.summary,computed)
  console.log(label+' · 40 browser visits, phase bytes and click-to-state timings match')
}
