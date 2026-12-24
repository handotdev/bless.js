// Reconcile per-save timings with compiler output. The difference includes
// watcher delay, transport, work in Chrome and the two animation frames.
// It is not a separate instrument on the compositor.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {stats,round} from '../../bench/http.mjs'
import {spread} from '../../bench/report.mjs'
import {evidence,utilization} from './collect.mjs'
import {digest,json,print,save} from '../vessel/shared.mjs'

export function edits(tag){
  const dir=evidence(tag)
  const file=join(dir,'run.json'),score=join(dir,'summary.json')
  const run=json(file),summary=json(score)
  assert(run.passed&&run.tag===tag&&summary.tag===tag)
  assert.deepEqual(summary.test,run.test)
  assert.equal(summary.source,digest(file))
  const rows=run.test.arms.map(arm=>{
    const series=run.rows.filter(r=>r.arm===arm)
    assert.equal(series.length,run.test.rounds)
    const internal=['vessel','prior','node'].includes(arm)
    const blocks=series.map(({index,log,samples,documents})=>{
      assert.deepEqual(documents,['/records/blue-hour'])
      const updates=internal?[...log.matchAll(/Updated in (\d+) ms/g)].map(m=>Number(m[1])):[]
      const complete=internal&&updates.length===samples.length
      const times=samples.map(({elapsed,start,end},i)=>{
        assert(elapsed>0)
        const load=utilization(start,end)
        return {elapsed,load:Number.isFinite(load)?load:null,
          ...complete?{rebuild:updates[i],residual:round(elapsed-updates[i])}:{}}
      })
      return {index,logLines:internal?updates.length:null,complete,times}
    })
    const all=blocks.flatMap(b=>b.times)
    assert.equal(all.length,run.test.rounds*run.test.edits)
    const dist=key=>{
      const ns=all.map(t=>t[key]).filter(Number.isFinite)
      return ns.length?{...spread(ns),...stats(ns)}:null
    }
    const first=spread(blocks.map(b=>b.times[0].elapsed))
    const rest=spread(blocks.flatMap(b=>b.times.slice(1).map(t=>t.elapsed)))
    const paint=dist('elapsed')
    const logged=blocks.every(b=>b.complete)
    assert.equal(paint.median,summary.rows.find(r=>r.arm===arm).timings.median)
    return {arm,paint,first,rest,logged,rebuild:logged?dist('rebuild'):null,residual:logged?dist('residual'):null,
      load:dist('load'),blocks}
  })
  return {tag,summary:digest(score),source:digest(import.meta.filename),rows}
}
if(process.argv[1]===import.meta.filename){
  const [tag,flag]=process.argv.slice(2)
  const result=edits(tag),file=join(evidence(tag),'edits.json')
  if(flag==='--check')assert.deepEqual(json(file),result)
  else if(flag!=='--print')save(file,print(result))
  console.table(result.rows.map(b=>({arm:b.arm,n:b.paint.n,first:b.first.median,later:b.rest?.median,
    paint:b.paint.median,p95:b.paint.p95,compiler:b.rebuild?.median,other:b.residual?.median,busy:b.load?.median})))
}
