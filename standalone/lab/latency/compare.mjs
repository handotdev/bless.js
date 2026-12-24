// Compare complete release blocks and instrumented blocks. Do not add
// percentiles or compare phase measurements belonging to different requests.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {writeFileSync} from 'node:fs'
import {spread} from '../../../bench/report.mjs'
import {digest,json,text} from '../../vessel/shared.mjs'
import {evidence} from '../../frameworks/collect.mjs'
import {analyze,clocks} from './decode.mjs'

const file=join(import.meta.dirname,'RESULTS.md')
const names={ssr:'HTML',json:'JSON'}
const hosts={vessel:'Release',clocked:'Timed queues',node:'Direct Node'}
const num=(n,d=0)=>{
  assert(Number.isFinite(n))
  return n.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})
}
const delta=n=>(n>=1?'+':'')+num(100*(n-1),1)+'%'
const avg=v=>v.reduce((s,x)=>s+x,0)/v.length
const table=(head,rows)=>[head,head.map(()=>'---'),...rows].map(row=>{
  assert.equal(row.length,head.length)
  assert(!row.includes(undefined))
  return '| '+row.join(' | ')+' |'
}).join('\n')
const lane=(w,n)=>[names[w],n]
const us=x=>num(x,2)

export function report(tag='latency-study-01',pilot=false){
  const root=evidence(tag),run=join(root,'run.json')
  const r=json(run),s=json(join(root,'summary.json'))
  assert.equal(s.run,digest(run))
  assert(s.errors===0&&s.disconnects===0&&s.timeouts===0)
  const {test:t,stages}=s
  assert.equal(t.mode,pilot?'test':'study')
  assert.equal(t.rounds,pilot?1:18)
  assert.equal(stages.measured,t.samples*t.lanes.length*t.rounds)
  assert.equal(s.requests,stages.measured*3)
  assert.deepEqual(stages,analyze(r))
  const throughput=table(['Page','Clients','Server','Requests/s','p50 µs','p95 µs','CPU µs/request'],
    t.lanes.flatMap(([w,n])=>t.arms.map(id=>{
      const row=s.rows.find(b=>b.arm===id&&b.workload===w&&b.clients===n)
      return [...lane(w,n),hosts[id],num(row.rate.median),us(row.full.p50.median*1000),us(row.full.p95.median*1000),us(row.cpu.median)]
    })))
  const changes=table(['Page','Clients','Timed vs release','Faster','p95 change','CPU change','Release vs Node','Faster'],
    t.lanes.map(([w,n])=>{
      const group=id=>r.http.filter(b=>b.workload===w&&b.concurrency===n&&b.id===id)
      function pair(a,b,field){
        const ref=group(b)
        const ratios=group(a).map((item,i)=>{
          assert.equal(item.index,ref[i].index)
          return field(item)/field(ref[i])
        })
        assert.equal(ratios.length,t.rounds)
        return {rate:delta(spread(ratios).median),above:ratios.filter(x=>x>1).length+'/'+t.rounds}
      }
      const compare=f=>pair('clocked','vessel',f)
      const speed=b=>b.okPerSecond
      const time=compare(speed),direct=pair('vessel','node',speed)
      return [...lane(w,n),time.rate,time.above,compare(b=>b.complete.p95).rate,
        compare(b=>b.after.cpuMs-b.before.cpuMs).rate,direct.rate,direct.above]
    }))
  const percentile=p=>table(['Page','Clients','Parse','In','Worker','Out','Write','In + out','Submit to write'],
    stages.rows.map(row=>[...lane(row.workload,row.clients),...clocks.map(k=>us(row.parts[k][p].median))]))
  const means=table(['Page','Clients','Parse','In','Handler','Worker rest','Out','Write','Remainder','End'],
    t.lanes.map(([w,n])=>{
      const blocks=stages.blocks.filter(b=>b.workload===w&&b.clients===n)
      assert.equal(blocks.length,t.rounds)
      const values=['parse','incoming','handler','binding','outgoing','write','residual','end']
        .map(k=>avg(blocks.map(b=>b.parts[k]?.mean??b.mean[k])))
      assert(Math.abs(values.slice(0,-1).reduce((a,b)=>a+b,0)-values.at(-1))<0.001)
      return [...lane(w,n),...values.map(us)]
    }))
  return ['# Where does the Linux request spend its time?',
    '[Method and commands](README.md) · [Summary](../../evidence/bench/'+tag+'/summary.json) · [Raw blocks](../../evidence/bench/'+tag+'/run.json) · [Handler comparison](../../frameworks/PHASES.md)',
    '**'+num(s.requests)+' timed responses** with zero errors, timeouts or disconnects. '+num(stages.measured)+' requests have complete timing records on both sides of the worker. Production builds ran inside the same offline arm64 Linux VM on Apple silicon, with '+num(t.rounds)+' interleaved rounds, '+num(t.samples)+' measured requests and '+num(t.warmup)+' warmups per block. Median CPU utilization in the guest was '+num(s.busy.median,1)+'%. Host CPU utilization averaged '+num(s.hostBusy,1)+'% during the test.',
    '## Observer cost',throughput,
    'Each value above is the median of the corresponding block statistics. The table below compares matching rounds before taking medians. The first comparison measures the effect of adding the clocks to Vessel. The last comparison uses the unchanged Vessel executable and direct Node. Faster counts rounds with higher throughput.',changes,
    '## Inside the instrumented executable',
    '**p50, microseconds.** Parse covers HTTP headers and route selection. In ends when the JS thread takes a request. Worker includes the handler, bindings and response preparation. Out ends when the listener takes that response. Write ends after the full nonblocking write returns. Submit to write excludes Parse. The last two columns combine stages for each request before calculating percentiles.',
    percentile('p50'),'**p95, microseconds.** Values in this table are medians of block percentiles. The slowest events in two columns can come from different requests.',percentile('p95'),
    '## Mean time in microseconds',
    'This breakdown adds up to the client’s mean completion time, allowing for rounding. All blocks have equal sample counts. The handler comes from each response’s Server-Timing field. Worker rest includes all remaining time between taking the request and queuing the response. The remainder includes client and kernel work, reading and writing the connection outside the recorded spans, scheduling and gaps between clocks. The client can start reading before the server’s write call returns.',
    means,
    'An occupied worker makes the incoming queue longer. Multiple simultaneous responses can spend time waiting for the same listener to write. Queue intervals include scheduling, lock and memory costs. They do not establish the cost of a context switch or a language speed difference. The control and traced executable use [identical application data](../../evidence/bench/'+tag+'/summary.json).'].join('\n\n')+'\n'
}
if(import.meta.filename===process.argv[1]){
  const mode=process.argv[2]
  assert(!mode||mode==='--check')
  const result=report()
  if(!mode)writeFileSync(file,result)
  assert.equal(text(file),result)
  console.log('Verified Linux stage summary',digest(file))
}
