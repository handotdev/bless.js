// All changes are ratios within the same round, worker count and load.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {writeFileSync} from 'node:fs'
import {digest,evidence,json,text} from '../../vessel/shared.mjs'
import {audit} from './shop.mjs'

const median=xs=>{
  const a=[...xs].sort((x,y)=>x-y)
  assert(a.length&&a.every(Number.isFinite))
  return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2
}
const num=(x,n=0)=>x.toLocaleString('en-US',{minimumFractionDigits:n,maximumFractionDigits:n})
const delta=x=>(x>=1?'+':'')+num(100*(x-1),1)+'%'
const table=(head,body)=>[head,head.map(()=>'---'),...body].map(row=>{
  assert.equal(row.length,head.length)
  return '| '+row.join(' | ')+' |'
}).join('\n')
function section(s,os){
  const {plan,blocks,tag,settings}=s
  assert.equal(s.target,os==='mac'?'darwin-arm64':'linux-arm64')
  const latency=b=>b.timed.completion.p95
  const changes=[],numbers=[]
  for(const [workers,clients] of plan.lanes){
    const lane=blocks.filter(b=>b.workers===workers&&b.clients===clients)
    const group=id=>lane.filter(b=>b.id===id)
    const ref=group('release'),variant=group('queue')
    const ratios=f=>variant.map((b,i)=>{
      assert.equal(b.round,ref[i].round)
      assert.equal(b.round,i)
      assert.deepEqual(b.timed.counts,ref[i].timed.counts)
      assert.deepEqual(b.recovery.counts,ref[i].recovery.counts)
      return f(b)/f(ref[i])
    })
    const rate=ratios(b=>b.rate),cpu=ratios(b=>b.cpu),p95=ratios(latency)
    assert.equal(rate.length,plan.rounds)
    const count=(a,better)=>a.filter(better).length+'/'+plan.rounds
    const first=rate.filter((_,i)=>variant[i].index<ref[i].index)
    const second=rate.filter((_,i)=>variant[i].index>ref[i].index)
    const omit=rate.length===1?rate:rate.map((_,k)=>median(rate.filter((v,i)=>i!==k)))
    const positions=a=>a.length?delta(median(a)):'—'
    if(rate.length>1)assert.equal(first.length,second.length)
    changes.push([workers,clients,delta(median(rate)),count(rate,x=>x>1),
      delta(median(p95)),count(p95,x=>x<1),delta(median(cpu)),positions(first),positions(second),
      delta(Math.min(...omit))+' to '+delta(Math.max(...omit))])
    for(const [id,b] of [['Release',ref],['Queue-aware',variant]]){
      const field=(f,n=2)=>num(median(b.map(f)),n)
      numbers.push([workers,clients,id,field(x=>x.rate,0),field(x=>x.timed.ttfb.p95),field(x=>x.timed.completion.p50),
        field(latency),field(x=>x.timed.completion.p99),field(x=>x.cpu,1),field(x=>x.rss,1),field(x=>x.recovery.completion.p95)])
    }
  }
  const relative=table(['Workers','Clients','Rate','Higher','p95','Lower','CPU','First','Second','Omit one'],changes)
  const absolute=table(['Workers','Clients','Server','Req/s','TTFB p95','p50','p95','p99','CPU µs','RSS MiB','Probe p95'],numbers)
  const link='../../evidence/bench/'+tag+'/'
  const text=os==='mac'?'Apple silicon on AC power':'Linux arm64 guest with the network disabled'
  const identity=plan.exe
  return [
    '## '+(os==='mac'?'macOS arm64':'Linux arm64'),
    text+', Node '+settings.node+' for the test driver, '+settings.cores+' reported cores. Median whole-system utilization during the timed intervals was '+num(median(blocks.map(b=>b.busy)),1)+'%.',
    '[Trial summaries]('+link+'summary.json) · [Timing, database and recovery checks]('+link+'run.json) · [Request samples]('+link+'samples/)',
    '### Queue-aware write compared with the release',relative,'### Absolute medians',absolute,
    'The release file had SHA-256 `'+identity.release+'`. The queue-aware file had SHA-256 `'+identity.queue+'`.'
  ].join('\n\n')
}
function report(pilot){
  let k=0,timed=0,active=0
  const sections=['mac','linux'].map(os=>{
    const tag='backlog-shop-'+os+'-'+(pilot?'test':'study')+'-01'
    const s=audit(tag)
    assert.deepEqual(s,json(join(evidence,'../bench',tag,'summary.json')))
    k+=s.blocks.length
    timed+=s.requests
    active+=s.active
    return section(s,os)
  })
  return [
    '# What happens in the record shop?',
    '[Scheduling policy](README.md) · [Fresh HTML and JSON](RESULTS.md) · [Shipping results](../../frameworks/SCORECARD.md)',
    '**'+num(timed)+' timed responses** and **'+num(active)+' more responses during recovery checks** passed, including '+num((timed+active)/10)+' changes to saved records. Every ordinary request returned the expected status and body on time. All sessions survived and every database check passed. Warmups and deliberately interrupted requests are separate.',
    'Each block started the same application in a new process with a new SQLite database. Only the native host changed. The release and the candidate alternated order across rounds. A single driver used persistent connections for a 20-request cycle of pages, data, artwork, guest and signed-in APIs and private saves. Each server had 32 private sessions, with the indicated number active during steady timing.',
    'Every timed interval finished before the recovery traffic began. In each of the '+num(k)+' recovery checks, 32 clients made regular requests alongside a paused reader, a slow page, an aborted fetch, expected HTTP 400, 404 and 500 responses, and 64 additional client closes. Across the runs this tested '+num(64*k)+' additional closes. A dropped reader can close before or after the server sees that request. The probe also updated an album and checked cache invalidation. After each stop the same file reopened the database, verified every private list, and passed an independent SQLite integrity and foreign-key check.',
    'Percentages are medians of within-round ratios. Higher rate and lower latency and CPU favor the candidate. First and second split throughput by order. Omit one gives the range of median throughput changes after removing each round in turn. Absolute times are medians of block percentiles in milliseconds. Probe p95 covers ordinary requests during the recovery exercise. CPU is server process time per timed response. Linux reports it in scheduler ticks. The client and server share the same machine.',
    ...sections
  ].join('\n\n')+'\n'
}
const mode=process.argv[2]
assert(!mode||mode==='--pilot'||mode==='--check')
const doc=report(mode==='--pilot')
if(mode==='--pilot')console.log('Pilot passed',doc.length)
else{
  const file=join(import.meta.dirname,'SHOP.md')
  if(!mode)writeFileSync(file,doc)
  assert.equal(doc,text(file))
  console.log('Replayed paired shop trials',digest(file))
}
