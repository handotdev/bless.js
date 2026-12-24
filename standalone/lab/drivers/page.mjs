// Keep this supplemental study apart from the 17-study framework totals.
// The two load settings are paired by adjacent rounds in the same trial.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {readFileSync,writeFileSync} from 'node:fs'
import {spread} from '../../../bench/report.mjs'
import {rates} from '../../bench/compare.mjs'
import {evidence} from '../../frameworks/collect.mjs'
import {digest,json,root,text,area,hash} from '../../vessel/shared.mjs'

const home=import.meta.dirname
export const output=join(home,'results.html')
const tags={mac:'drivers-mac-study-01',linux:'drivers-study-01'}
const names={vessel:'Vessel',two:'Vessel × 2',node:'Direct Node',blood:'Blood + Node',next:'Next.js App',
  router:'React Router Serve','router-node':'React Router Node',start:'TanStack Start'}
const lanes={ssr:'Fresh React HTML',json:'JSON API',static:'Small SVG',wave:'Large SVG'}
const metrics={
  rate:['Throughput','requests/s',0,1,'The driver validates each response before issuing its next request. Throughput counts successful requests per second, including the time spent validating responses.'],
  p95:['p95 latency','ms',3,-1,'A block’s p95 is the time by which 95% of its requests finished. Each request runs from dispatch through the final byte.'],
  p99:['p99 latency','ms',3,-1,'A block’s p99 is the time by which 99% of its requests finished. Longer bars show a slower tail.'],
  cpu:['Server CPU per request','µs',2,-1,'CPU time consumed by all server processes, divided by successful responses. A smaller number means less server work per response.'],
  clientCPU:['Client CPU per request','µs',2,-1,'CPU time consumed by the generator and its worker threads, divided by responses. These costs belong to the test client.'],
  clientCores:['Client CPU usage','cores',2,0,'One core corresponds to one second of CPU time per second elapsed. The parent process and all background threads count. Even a single driver can use more than one core.'],
  cores:['Server CPU usage','cores',2,0,'CPU time across all server processes divided by elapsed time. Compare CPU per request to distinguish extra work from higher throughput.'],
  rss:['Server memory','MiB',1,-1,'Resident memory of the server process tree during each block. Shared pages can appear in multiple processes.']
}
function study(os,pilot){
  const tag=pilot&&os==='linux'?'drivers-test-02':tags[os]
  const dir=evidence(tag),file=join(dir,'summary.json')
  const s=json(file),run=join(dir,'run.json'),r=json(run)
  assert.equal(s.run,digest(run))
  assert(r.passed&&r.started<r.ended)
  assert.equal(s.tag,tag)
  assert.equal(s.errors+s.timeouts+s.disconnects,0)
  assert.deepEqual(s.test,r.test)
  const {arms,rounds,lanes,samples}=r.test
  const count=rounds/2
  assert.equal(count,os==='mac'?12:pilot?1:16)
  assert.equal(s.requests,rounds*lanes.length*samples*arms.length)
  assert.deepEqual(s.series.map(x=>x.drivers),[1,4])
  const blocks=rates(tag,{http:r.http.map(b=>({...b,engine:b.id}))}).map((b,i)=>{
    const {after,before,drivers,ms}=r.http[i]
    const cost=after.driver.user+after.driver.system-before.driver.user-before.driver.system
    return {...b,drivers,clientCPU:cost/b.count,clientCores:cost/1000/ms,p95:b.full.p95,p99:b.full.p99}
  })
  const first=s.series[0].eligible.map((index,i)=>{
    const other=s.series[1].eligible[i]
    assert.deepEqual([index,other].sort((a,b)=>a-b),[i*2,i*2+1])
    return index<other?1:4
  })
  assert.equal(first.length,count)
  if(count>1)assert.equal(first.filter(n=>n===1).length,count/2)
  const panels={}
  for(const [workload,n] of lanes){
    assert.equal(n,32)
    const series={}
    for(const id of arms){
      assert(names[id])
      const rows=s.series.map(v=>v.rows.find(b=>b.arm===id&&b.workload===workload))
      const effects=s.changes.find(v=>v.arm===id&&v.workload===workload)
      const raw=s.series.map(({drivers,eligible})=>{
        const group=blocks.filter(b=>b.arm===id&&b.workload===workload&&b.drivers===drivers)
        assert.deepEqual(group.map(b=>b.index),eligible)
        assert(group.every(x=>x.clients===n&&x.count===samples&&!x.errors))
        return group
      })
      const pairs={}
      for(const field of Object.keys(metrics)){
        const values=raw.map((blocks,i)=>{
          const v=blocks.map(b=>b[field])
          assert(v.every(x=>Number.isFinite(x)&&x>0))
          assert.deepEqual(spread(v),field.startsWith('p')?rows[i].full[field]:rows[i][field])
          return v
        })
        const ratios=values[0].map((a,i)=>values[1][i]/a)
        const relative=spread(ratios).median
        if(Object.hasOwn(effects,field))assert.deepEqual(spread(ratios),effects[field])
        const higher=ratios.filter(v=>v>1).length,lower=ratios.filter(v=>v<1).length
        if(field==='rate')assert.equal(higher,effects.wins)
        if(field==='p95')assert.equal(lower,effects.fasterTail)
        pairs[field]={one:spread(values[0]).median,four:spread(values[1]).median,relative,higher,lower,values}
      }
      series[id]=pairs
    }
    panels[workload]=series
  }
  return {tag,summary:digest(file),start:r.started,end:r.ended,samples,first,panels,requests:s.requests,
    binary:(os==='mac'?s.inventory.vessel:s.binary).sha256}
}
export function data(pilot=false){
  const mac=study('mac',pilot),linux=study('linux',pilot)
  assert(mac.end<linux.start||linux.end<mac.start)
  return {pilot,names,lanes,metrics,mac,linux}
}
export function render(d){
  const brand=join(root,'standalone/brand')
  const font=readFileSync(join(brand,'sora.woff2')).toString('base64')
  const license=text(join(brand,'sora-LICENSE.txt')).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  const mark=text(join(brand,'mark.svg')).trim()
  return text(join(home,'results.html.in'))
    .replace('@@SORA@@',()=>font).replace('@@NOTICE@@',()=>license).replace('@@MARK@@',()=>mark)
    .replace('@@DATA@@',()=>JSON.stringify(d).replaceAll('<','\\u003c'))
}
if(process.argv[1]===import.meta.filename){
  const mode=process.argv[2]
  assert(!mode||['--check','--pilot','--inspect'].includes(mode))
  const pilot=mode==='--pilot'||mode==='--inspect'
  const d=data(pilot)
  if(mode!=='--inspect'){
    const page=render(d),dest=pilot?join(area,'driver-preview.html'):output
    if(mode!=='--check')writeFileSync(dest,page)
    assert(text(dest)===page,'Regenerate the load-driver comparison')
    console.log(dest,hash(page))
  }
  for(const os of ['mac','linux'])console.log(d[os].tag,d[os].requests,d[os].first.length,'pairs')
}
