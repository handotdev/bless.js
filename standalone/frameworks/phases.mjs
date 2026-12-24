// Replay Server-Timing for matched, uncached React requests. Subtract
// the observed handler on each request before computing any percentile.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {stats} from '../../bench/http.mjs'
import {spread} from '../../bench/report.mjs'
import {json,text,digest,hash} from '../vessel/shared.mjs'
import {evidence} from './collect.mjs'
import {tagOf} from './run.mjs'

const ids=['vessel','node','blood']
const names={vessel:'Vessel',node:'Direct Node',blood:'Blood + Node'}
const machines={direct:'Mac arm64',linux:'Linux arm64'}
const result=join(import.meta.dirname,'PHASES.md')
const number=(value,n=0)=>value.toLocaleString('en-US',{minimumFractionDigits:n,maximumFractionDigits:n})
const us=ms=>number(ms*1000,1)
const table=(head,rows)=>[head,head.map(()=>'---'),...rows].map(cells=>{
  assert.equal(cells.length,head.length)
  return '| '+cells.join(' | ')+' |'
}).join('\n')
const phase=b=>{
  const out={}
  for(const field of b.split(',')){
    const m=field.trim().match(/^([a-z]+);dur=([0-9]+(?:\.[0-9]+)?)$/)
    assert(m&&!Object.hasOwn(out,m[1]),b)
    out[m[1]]=Number(m[2])
  }
  for(const name of ['modules','load','render','handler'])assert(Number.isFinite(out[name]))
  return out
}
function unpack(dir,b){
  const bytes=readFileSync(join(dir,b.file))
  assert.equal(hash(bytes),b.sha256)
  const samples=JSON.parse(gunzipSync(bytes))
  assert.equal(samples.length,b.count)
  assert.equal(b.columns[10],'serverTiming')
  assert.equal(b.failed,0)
  const rest=[],phases={modules:[],load:[],render:[],handler:[]}
  for(const sample of samples){
    const [, ,first,headers,complete,status,size, ,uuid,error,server]=sample
    assert(!error&&status===200&&uuid&&size>0)
    assert(first<=headers&&headers<=complete)
    const report=phase(server)
    const extra=complete-report.handler
    assert(extra>=-0.001,'Handler exceeds end-to-end time by more than one timing tick')
    rest.push(extra)
    for(const f of Object.keys(phases))phases[f].push(report[f])
  }
  for(const [k,values] of Object.entries(phases)){
    const recomputed=stats(values)
    for(const q of ['n','p50','p95','p99'])assert.equal(recomputed[q],b.phases[k][q])
  }
  return stats(rest)
}
export function summarize(key){
  const tag=tagOf(key),dir=evidence(tag)
  const s=json(join(dir,'summary.json')),file=join(dir,'run.json'),r=json(file)
  assert.equal(digest(file),s.run)
  assert(r.passed&&!s.errors)
  const {samples,rounds}=s.test
  const blocks=[]
  for(const b of r.http){
    if(!ids.includes(b.id)||b.workload!=='ssr'||![1,32].includes(b.concurrency))continue
    assert.equal(b.count,samples)
    blocks.push({...b,rest:unpack(dir,b)})
  }
  assert.equal(blocks.length,6*rounds)
  const group=(id,n)=>blocks.filter(b=>b.id===id&&b.concurrency===n)
  const rows=[1,32].flatMap(n=>ids.map(id=>{
    const series=group(id,n)
    assert.deepEqual(series.map(b=>b.index),Array.from({length:rounds},(_,i)=>i))
    const median=f=>spread(series.map(f)).median
    const mid=k=>median(b=>b.phases[k].p50)
    const row={key,id,n,modules:mid('modules'),load:mid('load'),render:mid('render'),handler:mid('handler'),
      first:median(b=>b.ttfb.p50),p50:median(b=>b.complete.p50),p95:median(b=>b.complete.p95),
      extra:median(b=>b.rest.p50),outside95:median(b=>b.rest.p95),handler95:median(b=>b.phases.handler.p95),
      rate:median(b=>b.okPerSecond),cpu:median(b=>1000*b.cost.cpuMs/b.count)}
    const existing=s.rows.find(b=>b.arm===id&&b.workload==='ssr'&&b.clients===n)
    assert(Math.abs(existing.rate.median-row.rate)<0.001)
    assert(Math.abs(existing.cpu.median-row.cpu)<0.001)
    return row
  }))
  const shifts=[1,32].flatMap(n=>ids.slice(1).map(id=>{
    const a=group('vessel',n),b=group(id,n)
    const paired=fn=>{
      const numbers=a.map((x,i)=>fn(x)-fn(b[i]))
      return {median:spread(numbers).median,fewer:numbers.filter(v=>v<0).length}
    }
    return {key,id,n,rounds,handler:paired(x=>x.phases.handler.p50),extra:paired(x=>x.rest.p50),
      full:paired(x=>x.complete.p50),cpu:paired(x=>1000*x.cost.cpuMs/x.count)}
  }))
  return {key,rows,shifts,tag,rounds,count:samples*blocks.length,archive:s.archive??r.identity?.archive,app:s.inventory?.sha256??s.binary.sha256}
}
function render(){
  const d=Object.keys(machines).map(summarize)
  const rows=d.flatMap(x=>x.rows),shifts=d.flatMap(x=>x.shifts)
  const total=d.reduce((s,r)=>s+r.count,0)
  const name=r=>[machines[r.key],r.n,names[r.id]]
  const latency=table(['Host','Clients','Server','Req/s','First byte','End','Handler','Outside','CPU/req'],rows.map(b=>[
    ...name(b),number(b.rate),us(b.first),us(b.p50),us(b.handler),us(b.extra),number(b.cpu,1)]))
  const change=table(['Host','Clients','Relative to','Handler Δ','Outside Δ','End Δ','End lower','CPU Δ'],shifts.map(b=>[
    ...name(b),us(b.handler.median),us(b.extra.median),us(b.full.median),b.full.fewer+'/'+b.rounds,number(b.cpu.median,1)]))
  const detail=table(['Host','Clients','Server','Setup','Load','React + HTML','Handler p95','Outside p95','End p95'],rows.map(b=>[
    ...name(b),us(b.modules),us(b.load),us(b.render),us(b.handler95),us(b.outside95),us(b.p95)]))
  const simple=shifts.find(s=>s.key==='linux'&&s.n===1&&s.id==='node')
  const pressure=shifts.find(s=>s.key==='linux'&&s.n===32&&s.id==='node')
  const phrase=(n,unit='µs')=>number(Math.abs(n),1)+' '+unit+' '+(n<0?'less':'more')
  const intro='In the Linux VM at one client, Vessel spent **'+phrase(1000*simple.handler.median)+
    '** in the reported handler and **'+phrase(1000*simple.extra.median)+'** outside it compared with direct Node. '+
    'The full request took '+phrase(1000*simple.full.median)+'. With 32 clients the full request took '+phrase(1000*pressure.full.median)+
    ' and the server used '+phrase(pressure.cpu.median)+' CPU time per response.'
  return `# Where does the request time go?

[Scorecard](SCORECARD.md) · [Framework comparisons](results.html) · [Engine and build experiments](EXPERIMENTS.md)

${intro}

**Read all times in microseconds.** These are ${number(total)} complete, uncached HTML requests to a real React page, drawn from the single-driver ${d.map(s=>'['+machines[s.key]+' study](../evidence/bench/'+s.tag+'/summary.json) ('+s.rounds+' rounds)').join(' and ')}. Every row uses one JS worker. The app has 100 pages. The Linux guest runs on the same Mac.

## What the visitor waited for

First byte and end measure elapsed time in the client. The handler records its own duration in `+'`Server-Timing`'+`. **Outside** is the remaining time on each individual request, including any time queued, both sides of the connection, unmeasured native steps and work in the load client. It cannot isolate the cost of a thread switch or socket. CPU/req is the CPU time of the entire server process tree divided by responses. It excludes the load client and can overlap with other requests.

${latency}

## Compare the same round

Each Δ subtracts the comparison server from Vessel within that round. A negative value means Vessel used less time. The count is how often Vessel had a shorter median client completion time. Take the median of those differences only after pairing each round.

${change}

## What the handler measured

The [Node handler](../../packages/blessjs/src/runtime.mjs) starts before route selection. Its setup clock includes preparing a Request and loading the route modules together. When Blood forwards to Node, the listener also routes and transfers the request before that clock. The [standalone handler](../../packages/blessjs/src/standalone/renderer.mjs) starts after Blood dispatches to the worker. Its module timer starts after request construction. Setup is therefore a different span in the two implementations. Both render clocks include React and HTML assembly. Vessel can reuse a prepared document structure. Neither render clock includes sending the finished response.

${detail}

Every percentile is calculated inside a block and then aggregated across rounds by median. Quantiles cannot be added. The handler fields are rounded to 1 µs, so a zero can represent less than half a microsecond. A busy worker, renderer, transport or client can contribute to end-to-end delay. Read throughput together with CPU consumption before attributing a difference to the JavaScript engine.

[Replay script](phases.mjs) · `+'`node standalone/frameworks/phases.mjs --check`'+` verifies the raw hashes, replays the per-request phases and compares this file. The full benchmark verifier checks bodies, application hashes, process accounting, fresh values and sample order.
`
}
if(import.meta.filename===process.argv[1]){
  const option=process.argv[2]
  assert(option===undefined||option==='--check')
  const output=render()
  if(!option)writeFileSync(result,output)
  assert.equal(output,text(result))
  console.log('Verified per-request timing breakdown',digest(result))
}
