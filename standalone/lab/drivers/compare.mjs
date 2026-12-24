// Within each setting compare against every peer, then pair each server
// with itself in the adjacent one / four load-generator rounds.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {writeFileSync} from 'node:fs'
import {evidence} from '../../frameworks/collect.mjs'
import {json,text,digest} from '../../vessel/shared.mjs'

const result=join(import.meta.dirname,'RESULTS.md')
const tag='drivers-study-01',hostTag='drivers-mac-study-01'
const number=(x,k=0)=>x.toLocaleString('en-US',{minimumFractionDigits:k,maximumFractionDigits:k})
const change=x=>(x>1?'+':'')+number(100*(x-1),1)+'%'
const names={vessel:'Vessel',two:'Vessel ×2',node:'Direct Node',blood:'Blood + Node',next:'Next.js App',
  start:'TanStack Start','router-node':'React Router Node',router:'React Router'}
const titles={ssr:'Fresh React HTML',json:'Fresh JSON',static:'Small SVG',wave:'Large SVG'}
const table=(head,rows)=>[head,head.map(()=>'---'),...rows].map(r=>{
  assert.equal(r.length,head.length)
  return '| '+r.join(' | ')+' |'
}).join('\n')
export function report(key=tag){
  const dir=evidence(key),s=json(join(dir,'summary.json'))
  const t=s.test,n=t.rounds/2
  assert.equal(s.tag,key)
  assert.equal(s.run,digest(join(dir,'run.json')))
  assert.equal(s.errors+s.timeouts+s.disconnects,0)
  assert.deepEqual(s.series.map(i=>i.drivers),[1,4])
  assert.equal(s.requests,2*n*t.samples*t.arms.length*t.lanes.length)
  const mac=!!s.inventory
  const os=mac?'macOS':'Linux'
  const source=mac?s.build:'vessel-linux-01'
  const file=mac?s.inventory.vessel:s.binary
  assert.match(file.sha256,/^[a-f0-9]{64}$/)
  if(key===tag||key===hostTag){
    assert.equal(mac,key===hostTag)
    assert.equal(n,mac?12:16)
    assert.equal(t.samples,10000)
    assert.equal(t.warmup,1024)
    assert.deepEqual(t.lanes.map(([w])=>w),mac?['ssr','json','static','wave']:['ssr','json','static'])
  }
  const row=(k,arm,w)=>s.series[k].rows.find(r=>r.arm===arm&&r.workload===w)
  const effects=(arm,w)=>s.changes.find(b=>b.arm===arm&&b.workload===w)
  const vs=(k,w,arm)=>s.series[k].matches.find(m=>m.control===arm&&m.workload===w)
  const sections=t.lanes.map(([w,clients])=>{
    assert.equal(clients,32)
    const chart=t.arms.map(arm=>{
      const a=row(0,arm,w),b=row(1,arm,w),v=effects(arm,w)
      assert([a,b].every(d=>d.rate.n===n&&d.clientCores.n===n))
      return [names[arm],number(a.rate.median),number(b.rate.median),change(v.rate.median),v.wins+'/'+n,
        number(a.full.p95.median,3),number(b.full.p95.median,3),v.fasterTail+'/'+n]
    }).sort((a,b)=>Number(b[2].replaceAll(',',''))-Number(a[2].replaceAll(',','')))
    const cost=t.arms.map(arm=>{
      const both=s.series.map((_,i)=>row(i,arm,w))
      return [names[arm],...['clientCores','cores','clientCPU','cpu'].flatMap(field=>both.map(r=>number(r[field].median,2)))]
    })
    const relation=t.arms.filter(arm=>arm!=='vessel').map(arm=>[
      names[arm],...s.series.flatMap((_,k)=>{
        const m=vs(k,w,arm)
        assert.equal(m.rounds,n)
        return [number(m.speed.median,3)+'×',m.wins+'/'+n,m.fasterTail+'/'+n,m.cheaper+'/'+n]
      })])
    return [
      '### '+titles[w], '',
      table(['Server','Req/s ①','Req/s ④','Paired change','Faster ④','p95 ① ms','p95 ④ ms','Lower p95 ④'],chart),'',
      '#### CPU use for '+titles[w].toLowerCase(),'',
      table(['Server','Client cores ①','Client cores ④','Server cores ①','Server cores ④',
        'Client µs ①','Client µs ④','Server µs ①','Server µs ④'],cost),'',
      '#### One-worker Vessel versus peers on '+titles[w].toLowerCase(),'',
      'The multiple is Vessel throughput divided by peer throughput in each matching round, then summarized by median. Counts are rounds where Vessel had higher throughput, lower p95 or lower server CPU per request. Compare within the same driver count.','',
      table(['Peer','Rate ①','Faster ①','Lower p95 ①','Less CPU ①','Rate ④','Faster ④','Lower p95 ④','Less CPU ④'],relation)
    ].join('\n')
  })
  return [
    '## '+os+' on Apple silicon','',
    '[Method and commands](README.md) · [Full summary](../../evidence/bench/'+key+'/summary.json) · [Original production results](../../evidence/bench/'+source+'/summary.json)','',
    '**32 active clients throughout.** ① and ④ mark the number of load-generating JavaScript threads. The first tables compare four drivers against one for each server. Values are medians over '+n+' rounds per setting. Paired changes use adjacent rounds. Each p95 is computed on one block. CPU time is per request. Cores include all threads in the respective process trees. The four drivers share one load process.','',
    number(s.requests)+' measured responses at '+number(t.samples)+' per block. No errors, timeouts or disconnects. '+(mac?'Median host CPU utilization was '+number(s.busy.median,1)+'% during blocks.':'The native arm64 VM ran on the same Mac as the other studies. Median guest CPU utilization was '+number(s.busy.median,1)+'% during blocks. Host utilization averaged '+number(s.hostBusy,1)+'% over the test.')+' The release executable matched the original '+os+' build, SHA-256 '+file.sha256+'.','',
    sections.join('\n\n')
  ].join('\n').trimEnd()+'\n'
}
if(process.argv[1]===import.meta.filename){
  const option=process.argv[2]
  assert([undefined,'--check'].includes(option))
  const content=['# How the load generator affects throughput',
    'A gain with more drivers shows that the result depends on how traffic is generated. Request spacing, scheduling and CPU contention can all change. Both tests measure local loopback traffic.',
    'Read the paired comparisons within each operating system. The number of load threads (① and ④) is independent of the number of server workers. Only Linux includes an optional two-worker Vessel row.',
    ...[hostTag,tag].map(k=>report(k).trimEnd())].join('\n\n')+'\n'
  if(!option)writeFileSync(result,content)
  assert.equal(text(result),content)
  console.log('Verified client comparison',digest(result))
}
