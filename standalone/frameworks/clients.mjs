// Multiple independent drivers for measuring throughputs above the limit
// of one JS client. Same HTTP implementation, parser, verifier and sample
// format as the original benchmarks. Spawn no other servers.
import assert from 'node:assert/strict'
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {trial,round,stats,timingStats} from '../../bench/http.mjs'

if(!isMainThread){
  const {gate,options}=workerData
  let step=0
  function snapshot(){
    const key=step++
    if(key===0){
      parentPort.postMessage({kind:'ready',timeOrigin:performance.timeOrigin})
      assert.notEqual(Atomics.wait(gate,0,0,90000),'timed-out')
      return performance.now()
    }
    // Hold result serialization until the last sibling finishes.
    const end=performance.now()
    parentPort.postMessage({kind:'finished',end})
    assert.notEqual(Atomics.wait(gate,1,0,90000),'timed-out')
    return end
  }
  const result=await trial({...options,snapshot,seen:new Set()})
  parentPort.postMessage({kind:'result',result})
}

export async function concurrent({snapshot,seen,threads=4,...options}){
  assert(isMainThread)
  const {workload,engine,count,warmup,concurrency}=options
  assert(['ssr','json','static','wave','miss'].includes(workload))
  assert([concurrency,warmup,count].every(n=>n>0&&n%threads===0))
  const gate=new Int32Array(new SharedArrayBuffer(8))
  const jobs=[],segments=new Array(threads)
  let first,ms,before,after,ready=0,finished=0
  const release=i=>{Atomics.store(gate,i,1);Atomics.notify(gate,i)}
  function signal(i,msg){
    if(msg.kind==='ready'){
      assert.equal(msg.timeOrigin,performance.timeOrigin)
      if(++ready===threads){
        before=snapshot()
        first=performance.now()
        release(0)
      }
    }else if(msg.kind==='finished'){
      assert(msg.end>=first)
      if(++finished===threads){
        ms=round(performance.now()-first)
        after=snapshot()
        release(1)
      }
    }else{
      assert.equal(msg.kind,'result')
      segments[i]=msg.result
    }
  }
  try{
    await Promise.all(Array.from({length:threads},(_,i)=>new Promise((resolve,reject)=>{
      const settings={...options,concurrency:concurrency/threads,count:count/threads,warmup:warmup/threads}
      const w=new Worker(new URL(import.meta.url),{workerData:{gate,options:settings}})
      jobs.push(w)
      w.once('error',reject)
      w.on('message',msg=>{try{signal(i,msg)}catch(error){reject(error)}})
      w.once('exit',status=>status===0&&segments[i]?resolve():reject(Error('Load generator exited '+status)))
    })))
  }finally{
    release(0)
    release(1)
    await Promise.all(jobs.map(w=>w.terminate()))
  }
  assert.equal(finished,threads)
  const {columns,exampleHeaders}=segments[0]
  const lanes=[],samples=[]
  for(const [driver,part] of segments.entries()){
    assert.equal(part.samples.length,count/threads)
    assert.equal(part.engine,engine)
    assert.equal(part.workload,workload)
    assert.deepEqual(part.columns,columns)
    const start=round(part.before-first)
    const end=round(part.after-first)
    assert(start>=0&&end>start&&end<=ms+.001&&part.ms<=end-start+.001)
    lanes.push({driver,start,end,duration:part.ms,prefix:part.prefix,clients:part.concurrency,
      count:part.count,reused:part.reused,failures:part.failed})
    // Re-index in actual send order, retaining source driver and local index.
    for(const row of part.samples){
      if(row[8]){
        assert(!seen.has(row[8]),'Duplicate UUID across load generators')
        seen.add(row[8])
      }
      row.push(driver,row[0])
      row[1]=round(row[1]+start)
      samples.push(row)
    }
  }
  samples.sort((a,b)=>a[1]-b[1])
  for(let i=0;i<samples.length;i++)samples[i][0]=warmup+i
  assert.equal(samples.length,count)
  const ok=samples.filter(r=>!r[9]),errors=samples.filter(r=>r[9])
  return {engine,workload,concurrency,count,warmup,ms,lanes,exampleHeaders,
    failed:errors.length,errorRate:errors.length/count,
    errors:[...new Set(errors.map(r=>r[9]))],okPerSecond:round(1000*ok.length/ms),
    reused:ok.filter(r=>r[7]).length,ttfb:stats(ok.map(r=>r[2])),headers:stats(ok.map(r=>r[3])),
    complete:stats(ok.map(r=>r[4])),bytes:stats(ok.map(r=>r[6])),
    before,after,phases:timingStats(samples),columns:[...columns,'driver','localIndex'],samples}
}
