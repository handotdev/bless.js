// Recompute the early four-way renderer comparison and the traced profiles.
// These are attribution experiments, separate from the release benchmarks.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {stats,round,timingStats} from '../../bench/http.mjs'
import {spread} from '../../bench/report.mjs'
import {root,digest,json} from '../../tests/support.mjs'

const base=join(root,'standalone/evidence/bench')
const distributions=xs=>{
  const a=xs.filter(x=>x>=0).sort((a,b)=>a-b)
  const result={n:a.length}
  if(a.length)Object.assign(result,{p50:a[Math.floor(.5*a.length)],p95:a[Math.floor(.95*a.length)]})
  return result
}

export function profile(label) {
  const dir=join(base,label), file=join(dir,'timings.jsonl.gz')
  const data=json(join(dir,'profile.json'))
  assert(data.passed && data.source.pages===100)
  assert.equal(digest(file),data.timingFile)
  const rows=gunzipSync(readFileSync(file)).toString().trim().split('\n').map(line=>JSON.parse(line))
  assert.equal(rows.length,3600)
  assert.equal(new Set(rows.map(r=>r.payload)).size,1)
  const result={label,executable:data.binary,trace:data.timingFile,fixture:data.source.app.sha256}
  for(const kind of ['html','data','api']){
    const group=rows.filter(r=>r.kind===kind && r.status===200)
    assert.equal(group.length,1200)
    const measured=group.slice(200)
    const stages={}
    for(const key of ['routing','ingress','handler','modules','load','render'])
      stages[key]=distributions(measured.map(row=>row[key]))
    stages.remainder=distributions(measured.map(r=>r.handler-Math.max(r.load,0)-Math.max(r.modules,0)-Math.max(r.render,0)))
    assert.deepEqual(stages,data[kind],label+' '+kind)
    result[kind]=stages
  }
  return result
}

export function variants(){
  const dir=join(base,'render-changes'), run=json(join(dir,'run.json'))
  const seen=new Set(), names=['base','templates','headers','both']
  assert.equal(run.passed,true)
  assert.equal(run.blocks.length,96)
  assert.equal(new Set(names.map(k=>run.apps[k].sha256)).size,4)
  for(const name of names) {
    const app=run.apps[name]
    assert.deepEqual(app.fixture,run.apps.base.fixture)
    for(const [path,hash] of Object.entries(app.sources))assert.equal(digest(join(dir,'inputs',name,path+'.txt')),hash)
  }
  const sourceHashes={}
  for(const block of run.blocks){
    assert.equal(block.raw,[block.round,block.name,block.workload].join('-')+'.json.gz')
    assert.equal(block.concurrency,1)
    assert.equal(block.count,1500)
    assert.equal(block.warmup,160)
    assert.equal(block.failed,0)
    const file=join(dir,block.raw)
    sourceHashes[block.raw]=digest(file)
    const rows=JSON.parse(gunzipSync(readFileSync(file)))
    assert.equal(rows.length,block.count)
    for (const [i,row] of rows.entries()){
      const [ordinal,start,first,headers,end,status,bytes,,id,error]=row
      assert.equal(ordinal,block.warmup+i)
      assert(!error && id && !seen.has(id))
      seen.add(id)
      assert(status===200 && bytes>0 && start>=0 && first>0 && first<=headers && headers<=end && start+end<=block.ms+.001)
    }
    for(const [key,c] of [['ttfb',2],['headers',3],['complete',4],['bytes',6]])assert.deepEqual(stats(rows.map(r=>r[c])),block[key])
    assert.deepEqual(timingStats(rows),block.phases)
    assert.equal(round(rows.length*1000/block.ms),block.okPerSecond)
  }
  const changes=[]
  for(const workload of ['ssr','json']){
    const order=Array.from({length:12},(_,i)=>i)
    const rates=name=>{
      const rows=run.blocks.filter(b=>b.workload===workload&&b.name===name)
      assert.deepEqual(rows.map(r=>r.round),order)
      return rows.map(b=>b.okPerSecond)
    }
    const baseRates=rates('base')
    for(const name of names) {
      const current=rates(name)
      const paired=current.map((v,i)=>v/baseRates[i])
      changes.push({workload,name,rate:spread(current),ratio:spread(paired),wins:paired.filter(x=>x>1).length})
    }
  }
  return {changes,requests:seen.size,apps:run.apps,digests:sourceHashes}
}
