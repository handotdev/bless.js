import assert from 'node:assert/strict'
import test from 'node:test'
import {join} from 'node:path'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {round,stats} from '../../bench/http.mjs'
import {digest,json,hash,root,replay} from '../vessel/shared.mjs'
import {evidence} from './release.mjs'

const builds=json(join(evidence,'apps.json')).apps
const old=json(join(root,'standalone/evidence/vessel/releases/candidate-02/release.json'))
const median=values=>stats(values).p50
const pairMedian=values=>{
  const sorted=values.toSorted((a,b)=>a-b)
  assert.equal(sorted.length,10)
  return round((sorted[4]+sorted[5])/2)
}
for(const target of ['darwin-arm64','linux-arm64'])test(target+' paired medians use all runs and matching release inputs',()=>{
  const result=json(join(evidence,'performance',target+'.json'))
  assert.equal(result.target,target)
  assert.equal(result.driver,digest(join(import.meta.dirname,'compare.mjs')))
  assert(result.passed && old.passed)
  for(const app of ['stress','record-shop']){
    const prior=old.builds.find(r=>r.pass===1 && r.name===app && r.target===target)
    assert.equal(result.hashes.prior[app],prior.sha256)
    assert.equal(result.hashes.current[app],builds[app].outputs[target].sha256)
  }
  let verified=0
  assert.equal(result.runs.length,40)
  assert.equal(result.summary.length,8)
  for(const workers of [1,8]){
    const group=result.runs.filter(run=>run.workers===workers)
    const concurrency=workers===1?1:32
    assert.equal(group.length,20)
    for(const [i,run] of group.entries()){
      const repeat=Math.floor(i/2)
      assert.equal(run.concurrency,concurrency)
      assert.equal(run.repeat,repeat)
      assert.equal(run.variant,(repeat+i)%2?'current':'prior')
      for(const m of Object.values(run.measurements)){
        assert.equal(m.count,workers===1?1600:6400)
        assert(m.rps>0 && m.p50>0 && m.p95>=m.p50 && m.p99>=m.p95)
        verified+=m.count
      }
      assert.equal(run.measurements.shop.counts.pick,run.measurements.shop.count/10)
    }
    for(const workload of ['api','ssr','static','shop']){
      const row=result.summary.find(s=>s.workers===workers&&s.workload===workload)
      assert.equal(row.concurrency,concurrency)
      for(const key of ['rps','p50','p95','p99','ttfb']){
        for(const variant of ['current','prior'])
          assert.equal(pairMedian(group.filter(r=>r.variant===variant).map(r=>r.measurements[workload][key])),row[variant][key])
        assert.equal(row.changePercent[key],round(100*(row.current[key]/row.prior[key]-1)))
      }
    }
  }
  assert.equal(result.verified,verified)
  assert.equal(verified,640000)
})

for(const workers of [1,8])test(workers+' workers retained bounded state under repeated shop traffic',()=>{
  const dir=join(evidence,'memory',String(workers))
  const summary=json(join(dir,'summary.json'))
  const raw=gunzipSync(readFileSync(join(dir,'run.json.gz')))
  assert.equal(hash(raw),summary.run)
  const r=JSON.parse(raw)
  replay(r.source)
  assert.equal(r.passed,true)
  assert.equal(summary.binary,builds['record-shop'].outputs['darwin-arm64'].sha256)
  assert.equal(r.sha256,summary.binary)
  assert.equal(r.policy.workers,workers)
  assert.equal(r.samples.length,160)
  const vm=readFileSync(join(dir,'vm.json.gz'))
  assert.equal(hash(vm),r.metrics)
  const data=JSON.parse(gunzipSync(vm))
  const rss=[],fds=[]
  let count=0,writes=0
  for(const [i,s] of r.samples.entries()){
    assert.equal(s.index,i)
    assert.equal(s.summary.count,10240)
    assert.equal(s.summary.counts.pick,1024)
    assert.equal(s.after.processes.length,1)
    assert.equal(s.after.processes[0][0],r.startup.processes[0][0])
    count+=s.summary.count
    writes+=s.summary.counts.pick
    rss.push(s.after.rssMiB)
    fds.push(s.after.fds)
  }
  assert.equal(count,summary.requests)
  assert.equal(writes,summary.writes)
  assert.equal(rss.at(-1),summary.rss.final)
  assert.equal(Math.max(...rss),summary.rss.peak)
  assert.deepEqual([0,40,80,120].map(i=>median(rss.slice(i,i+40))),summary.rss.quartiles)
  assert.deepEqual(stats(fds),summary.fds)
  assert.equal(Math.max(...fds),Math.min(...fds))
  for(let worker=0;worker<workers;worker++){
    const samples=data.filter(s=>s.worker===worker)
    const last=samples.at(-1)
    for(const field of ['active','queue','fetches','timers','errors','aborted','dbBusy','dbErrors',
      'dbRollbacks','uploadBytes','inputBytes','responseBytes','capacityRefusals'])assert.equal(last[field],0,field)
    assert.equal(last.served,summary.heaps[worker].served)
    assert.equal(samples.length,summary.heaps[worker].samples)
    assert(last.dbReuses>0 && last.dbPrepares>0)
  }
  assert.deepEqual(r.restart,{integrity:'ok',foreignKeys:'ok',sessions:32,guest:true,picks:32})
  assert.deepEqual(r.restart,summary.restart)
})
