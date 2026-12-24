// Keep every interleaved round. Compare within round, including the
// negative control where static requests bypass the worker entirely.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {writeFileSync} from 'node:fs'
import {rates} from '../../bench/compare.mjs'
import {paired} from '../../frameworks/replay.mjs'
import {evidence} from '../../frameworks/collect.mjs'
import {digest,json,text} from '../../vessel/shared.mjs'

const target=join(import.meta.dirname,'RESULTS.md')
const names={vessel:'Release',event:'Counter',idle:'Condition',combined:'Both',node:'Direct Node'}
const human=w=>({ssr:'React HTML',json:'JSON',static:'SVG'})[w]
const number=(n,k=0)=>n.toLocaleString('en-US',{minimumFractionDigits:k,maximumFractionDigits:k})
const pct=n=>(n>1?'+':'')+number((n-1)*100,1)+'%'
const table=(header,rows)=>[header,header.map(()=>'---'),...rows].map(r=>{
  assert.equal(header.length,r.length)
  return '| '+r.join(' | ')+' |'
}).join('\n')
function report(tag){
  const dir=evidence(tag),info=join(dir,'run.json')
  const s=json(join(dir,'summary.json')),r=json(info)
  assert(s.test.mode==='study'&&s.tag===tag&&s.run===digest(info))
  assert.equal(s.requests,s.test.rounds*s.test.samples*s.test.lanes.length*s.test.arms.length)
  assert.equal(s.errors,0)
  const data=rates('comparisons',{http:r.http.map(b=>({...b,engine:b.id}))})
  const by=id=>paired(data,s.test.arms,s.test.lanes,id)
  assert.deepEqual(by('vessel'),s.matches)
  const pairs=s.test.arms.flatMap(by)
  const arms=['vessel','event','idle','combined','node']
  const app=(arm,w,n)=>s.rows.find(b=>b.workload===w&&b.clients===n&&b.arm===arm)
  const vs=(arm,w,n,control='vessel')=>pairs.find(b=>b.control===control&&b.candidate===arm&&b.workload===w&&b.clients===n)
  const effects=table(['Change','Clients','HTML rate','Faster','Lower p95','p95 change','CPU/req','JSON rate','SVG rate'],arms.slice(1).flatMap(arm=>[1,32].map(n=>{
    const diff=vs(arm,'ssr',n)
    return [names[arm],n,pct(diff.speed.median),diff.wins+'/'+diff.rounds,diff.fasterTail+'/'+diff.rounds,
      pct(diff.p95.median),pct(diff.cpu.median),pct(vs(arm,'json',n).speed.median),pct(vs(arm,'static',n).speed.median)]
  })))
  const consistency=table(['Change','First half','Last half','Earlier','Later','Drop any one round','p99 change'],arms.slice(1).map(arm=>{
    const b=vs(arm,'ssr',1)
    return [names[arm],...[b.first,b.last,b.before,b.after].map(p=>pct(p.median)),
      pct(b.leaveOneOut.min)+' to '+pct(b.leaveOneOut.max),pct(b.p99.median)]
  }))
  const absolute=table(['Work','Clients','Server','Requests/s','p50 ms','p95 ms','p99 ms','CPU µs/response','RSS MiB'],
    s.test.lanes.flatMap(([w,n])=>arms.map(id=>{
      const b=app(id,w,n)
      return [human(w),n,names[id],number(b.rate.median),...[b.full.p50,b.full.p95,b.full.p99].map(t=>number(t.median,3)),
        number(b.cpu.median,1),number(b.rss.median,1)]
    })))
  const shape=table(['Change','Ordinary notification','With condition variable'],
    [1,32].map(n=>['Counter vs pipe, '+n+' '+(n===1?'client':'clients'),
      pct(vs('event','ssr',n).speed.median),pct(vs('combined','ssr',n,'idle').speed.median)]))
  return `# Worker notifications on Linux arm64

[Design and commands](README.md) · [Run record](../../evidence/bench/${tag}/run.json) · [Full results](../../evidence/bench/${tag}/summary.json) · [Regression tests](../../evidence/vessel/wake/wake-check-01.json)

One native arm64 VM on the same Mac, ${s.test.rounds} interleaved rounds, ${number(s.test.samples)} requests per block and ${number(s.requests)} total. Zero failed timed requests. Median guest CPU utilization during blocks was ${number(s.busy.median,1)}%. Host utilization averaged ${number(s.hostBusy,1)}% over the experiment. Each program runs one rendering worker. The alternate hosts are experimental.

## How much did each change help?

These are median paired changes from the shipping executable. Higher throughput, lower p95 and lower CPU are better. The counts refer to fresh React HTML. A static request does not use the worker, so fluctuations in SVG rate show how much can change even outside the code under study. The Node comparison changes the renderer and listener together.

${effects}

A counter changes only the notification descriptor. The second column below uses the ordinary queue. The third compares the two experiments that use a condition variable when there is no native I/O or deadline. Each number is a paired change in fresh HTML throughput.

${shape}

## How stable was the one-client result?

Each cell except the last is a paired change in React HTML throughput versus the release. Earlier and later use only pairs where the alternative ran before or after the release in the same round. The range recomputes the median after dropping one complete round at a time. These partitions are sensitivity checks on measurements from a single machine.

${consistency}

## All six workloads

Each absolute number is the median of the corresponding block statistics. Guest process accounting has a ${number(1000/s.machine.clk,1)} ms tick, equivalent to ${number(1e6/s.machine.clk/s.test.samples,2)} µs per request at this block size. Small CPU changes should be read accordingly.

${absolute}

The shipping executable matched the original [Linux study](../../evidence/bench/vessel-linux-01/summary.json) byte for byte. The payload hash shared by all four Blood hosts was ${s.wake.payload}.

Run `+'`node standalone/lab/wake/run.mjs '+tag+' --check`'+` to verify the samples, then `+'`node standalone/lab/wake/compare.mjs --check`'+` to check these tables.
`
}
if(import.meta.filename===process.argv[1]){
  const option=process.argv[2]
  assert(!option||option==='--check')
  const result=report('wake-study-01')
  if(!option)writeFileSync(target,result)
  assert.equal(text(target),result)
  console.log('Verified wake-up comparison',digest(target))
}
