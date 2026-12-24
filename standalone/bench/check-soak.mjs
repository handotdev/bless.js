// Reconstruct the windows and end-state checks from both compressed streams.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {dirname,basename,join,resolve} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'
import {root,json,digest} from '../../tests/support.mjs'
import {round,stats} from '../../bench/http.mjs'
import {shopColumns,shopStats} from './shop-traffic.mjs'

export function checkSoak(path,release='final'){
  const r=json(path),bin=join(root,'standalone/artifacts',release,r.target,'record-shop')
  assert.equal(r.sha256,digest(bin))
  assert.equal(r.controller,digest(join(import.meta.dirname,'soak.mjs')))
  assert.equal(r.traffic,digest(join(import.meta.dirname,'shop-traffic.mjs')))
  assert(r.passed && r.trafficPassed)
  assert(r.elapsedMs>=r.seconds*1000-1)
  assert.equal(r.errors,0); assert.equal(r.timeouts,0)
  assert.equal(r.lanes,32)
  assert.deepEqual(r.columns,shopColumns)
  assert.deepEqual(r.restart,{sessions:r.lanes,guest:true,latestTitle:true})
  assert.equal(r.sqlite.integrity,'ok');assert.equal(r.sqlite.foreignKeys,'ok')
  assert.equal(r.sqlite.verifiedSessions,r.lanes)
  for (const [i,probe] of r.probes.entries()){
    assert.deepEqual(probe,{cycle:i+1,expected:[400,404,500],cancelled:1,delayed:1,paused:1,recovered:1,invalidations:1})
  }
  assert(r.probes.length>=Math.floor(r.seconds/30)-2)
  function decode(ref,suffix){
    assert.equal(ref.path,basename(path)+suffix)
    const file=join(dirname(path),ref.path)
    assert.equal(digest(file),ref.sha256)
    const gz=readFileSync(file)
    assert.equal(gz.length,ref.bytes)
    return JSON.parse(gunzipSync(gz))
  }
  const rows=decode(r.samples,'.rows.gz'),metrics=decode(r.metrics,'.vm.gz')
  assert.deepEqual(shopStats(rows),r.summary)
  assert(rows.length>=r.seconds*5)
  for(const row of rows){
    assert.equal(row.length,r.columns.length)
    assert(row[2]===200 && row[3]>=0 && row[4]>=row[3] && row[5]>=row[4] && row[6]>0)
  }
  let n=0
  for (const window of r.windows){
    assert.deepEqual(shopStats(rows.slice(n,n+window.count)),window)
    n+=window.count
  }
  assert.equal(n,rows.length)
  const stamps=rows.map(r=>r[0]).sort((a,b)=>a-b)
  const gap=round(stamps.reduce((max,t,i)=>Math.max(max,t-(stamps[i-1]??0)),0))
  assert.equal(gap,r.maxRequestGapMs)
  assert(gap<5000)
  const totals={served:0,aborted:0,errors:0}
  let queuePeak=0,heapMax=0
  assert.equal(r.vm.length,r.workers)
  for (let i=0;i<r.workers;i++){
    const sample=metrics.filter(x=>x.worker===i)
    const end=sample.at(-1)
    assert(sample.length>=Math.max(2,Math.floor(r.seconds/5)-3))
    assert.deepEqual(end,r.vm[i].last)
    for(const field of ['active','queue','fetches','timers','errors'])assert.equal(end[field],0)
    for(const field of ['heap','allocated','queue','queuePeak','active'])assert.deepEqual(stats(sample.map(x=>x[field])),r.vm[i][field])
    queuePeak=Math.max(queuePeak,r.vm[i].queuePeak.max)
    heapMax=Math.max(heapMax,r.vm[i].heap.max)
    for(const key of Object.keys(totals))totals[key]+=end[key]
  }
  assert.deepEqual(totals,r.totals)
  assert(totals.aborted>=r.probes.length)
  assert(r.process.length>=Math.floor(r.seconds/31))
  const active=r.process.slice(0,-1)
  assert(active.every(row=>Number.isFinite(row.observerMs)&&row.observerMs>=0))
  const resources=name=>{
    const seq=active.map(row=>row[name]),k=Math.min(10,Math.max(1,Math.floor(seq.length/3)))
    return {first:stats(seq.slice(0,k)).p50,last:stats(seq.slice(-k)).p50,max:Math.max(...seq),drained:r.process.at(-1)[name]}
  }
  const cpuMs=r.process.at(-1).cpuMs-r.process[0].cpuMs
  assert(cpuMs>0)
  return {target:r.target,workers:r.workers,seconds:r.seconds,sha256:r.sha256,count:rows.length,
    faults:r.probes.length,totals,errors:r.errors,timeouts:r.timeouts,ttfb:r.summary.ttfb,complete:r.summary.completion,
    cpuMs:round(cpuMs),maxGapMs:gap,observerMs:stats(active.map(row=>row.observerMs)),
    rssMiB:resources('rssMiB'),fds:resources('fds'),queuePeak,
    maxWorkerHeapMiB:round(heapMax/1048576),sqlite:r.sqlite}
}
export function allSoaks(label='final',release='final'){
  return ['soak/'+label+'-darwin-arm64-1.json','soak/'+label+'-darwin-arm64-8.json',...['arm64','x64'].map(arch=>
    'linux/'+label+'-'+arch+'-mixed.soak.json')].map(path=>{
    const file=join(root,'standalone/evidence',path)
    const result=checkSoak(file,release)
    if(result.target.startsWith('linux-')){
      const container=json(file.replace('.soak.json','.json'))
      assert(container.passed && container.restart && container.binarySha256===result.sha256)
    }
    return {path,...result}
  })
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [run='final',release='final']=process.argv.slice(2)
  console.log(JSON.stringify(run.endsWith('.json')?checkSoak(resolve(run),release):allSoaks(run,release),null,2))
}
