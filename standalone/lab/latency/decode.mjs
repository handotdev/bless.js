// Pair the two independently captured streams by Blood's connection key
// and per-connection sequence. No dependence on global response order.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {stats,round} from '../../../bench/http.mjs'
import {order} from '../../../bench/options.mjs'
import {spread} from '../../../bench/report.mjs'
import {hash} from '../../vessel/shared.mjs'
import {evidence} from '../../frameworks/collect.mjs'

export const clocks=['parse','incoming','worker','outgoing','write','crossings','submittedToWrite']
const rowBytes=32
const event=(data,index)=>[0,8,16,24].map(i=>data.readBigUInt64LE(index*rowBytes+i))
const us=ns=>{
  assert(ns>=0n&&ns<60000000000n,'Invalid timestamp order or interval')
  return Number(ns)/1e3
}
export function durations(data,total){
  assert.equal(data.length,total*rowBytes*2)
  const connections=new Map()
  let last=0n
  const pairs=[]
  for(let i=0;i<total;i++){
    const [key,parse,start,taken]=event(data,i)
    assert(key>1n&&start>=last&&taken>=start)
    last=start
    if(!connections.has(key))connections.set(key,{entries:[],used:0,sent:0n})
    connections.get(key).entries.push({parse,start,taken})
  }
  last=0n
  for(let i=0;i<total;i++){
    const [key,ready,returned,sent]=event(data,total+i)
    const q=connections.get(key)
    assert(q&&q.used<q.entries.length,'Completion without a matching request')
    const req=q.entries[q.used++]
    assert(req.start>=q.sent&&returned>=last&&sent>=returned)
    q.sent=last=sent
    const incoming=us(req.taken-req.start),outgoing=us(returned-ready)
    const result={parse:us(req.parse),incoming,worker:us(ready-req.taken),outgoing,write:us(sent-returned),
      crossings:round(incoming+outgoing),submittedToWrite:us(sent-req.start)}
    const sum=result.crossings+result.worker+result.write
    assert(Math.abs(sum-result.submittedToWrite)<0.00001)
    pairs.push({key,start:req.start,sent,result})
  }
  for(const q of connections.values())assert.equal(q.used,q.entries.length)
  return pairs
}
// Match only at the block level when there is more than one client.
// Concurrent HTTP samples are in issue order while writes can complete in
// another order. Means still describe the identical set of messages.
function compareClient(tag,b,samples,parts){
  const raw=readFileSync(join(evidence(tag),b.file))
  assert.equal(hash(raw),b.sha256)
  const records=JSON.parse(gunzipSync(raw))
  assert.equal(records.length,samples.length)
  assert.equal(b.reused,samples.length)
  assert.equal(b.columns[10],'serverTiming')
  let handler=0,end=0
  for(const [i,s] of records.entries()){
    const match=s[10]?.match(/(?:^|,\s*)handler;dur=([\d.]+)(?:,|$)/)
    assert(match&&s[5]===200&&!s[9])
    const elapsed=Number(match[1])*1e3
    // Durations on the wire are rounded to whole microseconds.
    if(b.concurrency===1)assert(elapsed<=samples[i].result.worker+1.01)
    handler+=elapsed/samples.length
    end+=s[4]*1e3/samples.length
  }
  const binding=parts.worker.mean-handler
  assert(binding>=-1.01)
  const residual=end-parts.submittedToWrite.mean-parts.parse.mean
  return {handler:round(handler),binding:round(binding),end:round(end),residual:round(residual)}
}
const summarize=v=>({...stats(v),mean:round(v.reduce((a,b)=>a+b,0)/v.length)})
export function analyze(r){
  const {tag,test:t}=r
  const width=t.warmup+t.samples
  const blocks=[]
  const used=r.processes.filter(p=>p.trace)
  assert.equal(used.length,t.rounds)
  for(const [index,p] of used.entries()){
    assert.equal(p.id,'clocked')
    assert.equal(p.index,index)
    assert.equal(p.trace.file,'samples/'+index+'-queues.bin.gz')
    const bytes=readFileSync(join(evidence(tag),p.trace.file))
    assert.equal(hash(bytes),p.trace.sha256)
    const pairs=durations(gunzipSync(bytes),width*t.lanes.length)
    const measured=r.http.filter(b=>b.id===p.id&&b.index===index)
    assert.deepEqual(measured.map(b=>[b.workload,b.concurrency]),order(t.lanes,index))
    let end=0n
    for(const [lane,b] of measured.entries()){
      const group=pairs.slice(width*lane,width*(lane+1))
      const first=group.slice(0,t.warmup),samples=group.slice(t.warmup)
      assert.equal(samples.length,t.samples)
      assert(first.every(v=>v.start>=end))
      const afterWarmup=first.at(-1).sent
      assert(samples.every(v=>v.start>=afterWarmup))
      end=samples.at(-1).sent
      const keys=new Set(samples.map(v=>v.key))
      assert.equal(keys.size,b.concurrency,'Connections changed within the block')
      const parts=Object.fromEntries(clocks.map(k=>[k,summarize(samples.map(v=>v.result[k]))]))
      const mean=compareClient(tag,b,samples,parts)
      blocks.push({index,workload:b.workload,clients:b.concurrency,valid:b.count,parts,mean})
    }
  }
  const rows=t.lanes.map(([workload,clients])=>{
    const subset=blocks.filter(b=>b.workload===workload&&b.clients===clients)
    assert.equal(subset.length,t.rounds)
    const parts=Object.fromEntries(clocks.map(key=>[key,Object.fromEntries(['p50','p95','p99','mean'].map(stat=>
      [stat,spread(subset.map(b=>b.parts[key][stat]))]))]))
    return {workload,clients,parts}
  })
  return {unit:'microseconds',measured:blocks.reduce((n,b)=>n+b.valid,0),blocks,rows}
}
