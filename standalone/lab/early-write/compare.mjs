// Compute ratios from corresponding raw blocks, including run-order and
// omit-one sensitivity. This report never rewrites the framework scoreboard.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {json,text,digest,label} from '../../vessel/shared.mjs'
import {paired} from '../../frameworks/replay.mjs'
import {rates} from '../../bench/compare.mjs'
import {evidence} from '../../frameworks/collect.mjs'
import {design} from './design.mjs'

const name={ssr:'Fresh HTML',json:'Fresh JSON',static:'Static SVG'}
const server={vessel:'Release',early:'Early write',node:'Direct Node'}
const fmt=(x,n=0)=>{
  assert(Number.isFinite(x))
  return x.toLocaleString('en-US',{minimumFractionDigits:n,maximumFractionDigits:n})
}
const delta=v=>(v>=1?'+':'')+fmt((v-1)*100,1)+'%'
const table=(header,lines)=>{
  const row=fields=>{
    assert.equal(header.length,fields.length)
    assert(!fields.includes(undefined))
    return '| '+fields.join(' | ')+' |'
  }
  return [row(header),row(header.map(()=>'---')),...lines.map(row)].join('\n')
}

export function section(tag,platform,pilot=false){
  const dir=evidence(label(tag)),summary=join(dir,'summary.json'),f=join(dir,'run.json')
  const s=json(summary),r=json(f),t=s.test
  assert.equal(s.tag,tag)
  assert.equal(s.run,digest(f))
  assert(r.passed&&r.tag===tag&&r.ended>r.started)
  assert.deepEqual(t,design(pilot?'test':'study'))
  assert.deepEqual(r.test,t)
  assert.equal(r.machine.arch,'arm64')
  assert.equal(platform==='linux'?r.machine.platform:r.machine.os,platform)
  assert.equal(s.requests,t.rounds*t.arms.length*t.lanes.length*t.samples)
  assert.equal(s.errors+s.timeouts+s.disconnects,0)
  const b=rates('comparisons',{http:r.http.map(x=>({...x,engine:x.id}))})
  const match=paired(b,t.arms,t.lanes,'early')
  const base=paired(b,t.arms,t.lanes,'vessel')
  const mac=platform==='darwin'
  const release=mac?s.original:s.binary.sha256
  const modified=mac?s.early.sha256:s.variant.entries.early.sha256
  const payload=mac?s.payload:s.variant.payload
  assert.notEqual(release,modified)
  for(const id of [release,modified,payload])assert.match(id,/^[0-9a-f]{64}$/)
  const raw=table(['Route','Clients','Process','req/s','p50 µs','p95 µs','p99 µs','CPU µs/req','MiB'],
    t.lanes.flatMap(([w,n])=>t.arms.map(id=>{
      const v=s.rows.find(u=>u.arm===id&&u.workload===w&&u.clients===n)
      assert(v&&v.rounds===t.rounds&&v.requests===t.rounds*t.samples&&v.errors===0)
      return [name[w],n,server[id],fmt(v.rate.median),...['p50','p95','p99'].map(q=>fmt(v.full[q].median*1000,2)),
        fmt(v.cpu.median,2),fmt(v.rss.median,1)]
    })))
  const pair=(a,w,n,id)=>a.find(m=>m.workload===w&&m.clients===n&&m.control===id)
  const relative=table(['Route','Clients','Throughput','Wins','p95','Lower p95','CPU','Lower CPU','First','Second','Omit one'],
    t.lanes.map(([w,n])=>{
      const m=pair(match,w,n,'vessel'),count=k=>m[k]+'/'+t.rounds
      assert.equal(m.rounds,t.rounds)
      if(!pilot)assert.equal(m.before.n,m.after.n)
      const col=k=>m[k]?delta(m[k].median):'—'
      return [name[w],n,col('speed'),count('wins'),col('p95'),count('fasterTail'),col('cpu'),count('cheaper'),col('before'),
        col('after'),m.leaveOneOut?delta(m.leaveOneOut.min)+' to '+delta(m.leaveOneOut.max):'—']
    }))
  const control=table(['Route','Clients','Release vs Node','Wins','Early vs Node','Wins','p95 vs Node','CPU vs Node'],
    t.lanes.map(([w,n])=>{
      const before=pair(base,w,n,'node'),after=pair(match,w,n,'node')
      return [name[w],n,delta(before.speed.median),before.wins+'/'+t.rounds,delta(after.speed.median),
        after.wins+'/'+t.rounds,delta(after.p95.median),delta(after.cpu.median)]
    }))
  const util=mac?'The client and servers shared the Mac.':'Host utilization averaged '+fmt(s.hostBusy,1)+'%. The guest ran without external networking.'
  return ['## '+(mac?'macOS arm64':'Linux arm64 VM'),
    '['+fmt(s.requests)+' responses](../../evidence/bench/'+tag+'/summary.json) · [Raw blocks](../../evidence/bench/'+tag+'/run.json) · [Execution checks](../../evidence/vessel/early-write/'+s.proof+'/'+platform+'-arm64.json)',
    'Median CPU utilization during the timed blocks was '+fmt(s.busy.median,1)+'%. '+util,
    '### Early write versus release',relative,'### Both versus direct Node',control,'### Absolute medians',raw,
    'The release executable was `'+release+'`. The experimental executable was `'+modified+'`. Their application payloads shared SHA-256 `'+payload+'`.'
  ].join('\n\n')
}
export function generate(){
  return ['# What changes when the worker starts the reply?',
    '[Implementation and tests](README.md) · [Worker timing](../latency/RESULTS.md) · [Release benchmarks](../../frameworks/SCORECARD.md)',
    'Each system ran 18 interleaved rounds at 10,000 requests per block, with 1,024 warmups. One connection used one load thread. The 32-connection test used four independent load threads. All servers used a single application worker. All 6,480,000 timed requests passed. Static files use the same Blood path in both executables and provide a control.',
    'Percentage changes are medians of same-round ratios. Higher throughput and lower latency or CPU are better. First and second report the change in throughput when the experiment ran before or after the release. Omit one shows the range after leaving out each round. Absolute latency percentiles are medians of per-block percentiles. The clocks cover full request completion.',
    section('early-mac-study-01','darwin'),section('early-linux-study-01','linux')].join('\n\n')+'\n'
}
if(import.meta.filename===process.argv[1]){
  const [arg,tag,os]=process.argv.slice(2)
  if(arg==='--pilot')console.log(section(tag,os,true).length,'characters')
  else{
    assert(!arg||arg==='--check')
    const page=join(import.meta.dirname,'RESULTS.md')
    const md=generate()
    if(!arg)writeFileSync(page,md)
    assert.equal(text(page),md)
    console.log('Verified native write comparison',digest(page))
  }
}
