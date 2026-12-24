// All comparisons pair the same round, route, client count and variant.
// Averages across unrelated workloads or changing pool sizes are misleading.
import assert from 'node:assert/strict'
import {spread} from '../../bench/report.mjs'
import {round} from '../../bench/http.mjs'
import {thresholds,representative} from './plan.mjs'

const quantiles=['p50','p95','p99']
const latencies=(blocks,field)=>Object.fromEntries(quantiles.map(q=>[q,spread(blocks.map(b=>b[field][q]))]))
const label=(arm,workers)=>arm==='pool8'||(arm==='standalone'&&workers===8)?'pool8':arm

// Keep matching raw blocks and score all arms including direct Node and
// Blood with Node. Controlled comparisons use the same production process tree.
export function rates(job,run) {
  const shop=job==='shop'
  return (shop?run.blocks:run.http).map(b=>{
    const count=shop?run.samples:b.count
    const engine=shop?b.arm:b.engine
    const arm=label(engine,run.config?.workers)
    assert(b.cost.stable && b.cost.cpuMs>0)
    const info={job,arm,index:b.index,clients:shop?b.clients:b.concurrency,
      workload:shop?'shop':b.workload,count,errors:shop?0:b.failed,
      timeouts:shop?0:b.timeouts,disconnects:shop?0:b.disconnects,
      rate:shop?b.rate:b.okPerSecond,rss:b.cost.rssMiB,cpu:1000*b.cost.cpuMs/count,
      cores:b.cost.cpuPercent/100,processes:b.cost.processes,
      ttfb:shop?b.stats.ttfb:b.ttfb,full:shop?b.stats.completion:b.complete}
    assert(info.rate>0 && info.rss>0)
    return info
  })
}

export function throughput(blocks) {
  const groups=new Map()
  for(const block of blocks){
    const {job,arm,workload,clients}=block
    const key=[job,workload,clients,arm].join('/')
    if(!groups.has(key))groups.set(key,{job,arm,workload,clients,raw:[]})
    groups.get(key).raw.push(block)
  }
  const rows=[],ratios=[]
  for (const {job,arm,workload,clients,raw} of groups.values()) {
    const values=name=>raw.map(b=>b[name])
    const total=name=>values(name).reduce((n,b)=>n+b,0)
    const ranges=Object.fromEntries(['rate','rss','cpu','cores','processes'].map(k=>[k,spread(values(k))]))
    const rounds=raw.length
    assert.deepEqual(values('index'),Array.from({length:rounds},(_,i)=>i))
    assert.equal(total('errors'),0)
    rows.push({job,arm,workload,clients,rounds,requests:total('count'),errors:total('errors'),
      timeouts:total('timeouts'),disconnects:total('disconnects'),...ranges,
      ttfb:latencies(raw,'ttfb'),full:latencies(raw,'full')})
    if(arm==='node'||arm==='next')continue
    for(const control of arm==='blood'?['node']:['node','blood','next']){
      const ref=groups.get([job,workload,clients,control].join('/'))?.raw
      if(!ref)continue
      assert.equal(rounds,ref.length)
      const ratio=get=>raw.map((r,i)=>get(r)/get(ref[i]))
      const speed=ratio(r=>r.rate)
      const p95=ratio(r=>r.full.p95),p99=ratio(r=>r.full.p99)
      const higher=speed.filter(x=>x>1).length
      const doubled=speed.filter(x=>x>=thresholds.dynamic).length
      ratios.push({job,arm,workload,clients,rounds,control,higher,doubled,
        speed:spread(speed),rss:spread(ratio(r=>r.rss)),cpu:spread(ratio(r=>r.cpu)),
        p95:spread(p95),p99:spread(p99),first95:spread(ratio(r=>r.ttfb.p95)),
        first99:spread(ratio(r=>r.ttfb.p99))})
    }
  }
  const sorted=(a,b)=>a.job.localeCompare(b.job,'en')||a.workload.localeCompare(b.workload,'en')||
    a.clients-b.clients||a.arm.localeCompare(b.arm,'en')||(a.control??'').localeCompare(b.control??'','en')
  return {rows:rows.sort(sorted),ratios:ratios.sort(sorted)}
}

export function cold(job,run,summary) {
  const arms=run.config.workers
  const durations=['readyMs','verifiedMs','interactiveMs','navMs']
  return summary.browser.map(row=>{
    const same=r=>r.slug===row.slug
    const actual=run.browser.filter(r=>same(r)&&r.engine===row.engine)
    const base=run.browser.filter(r=>same(r)&&r.engine==='node')
    assert.equal(actual.length,base.length)
    const divided={}
    for(const key of durations)divided[key]=spread(actual.map((r,i)=>{
      assert.equal(r.index,base[i].index)
      assert(base[i][key]>0)
      return r[key]/base[i][key]
    }))
    const {slug,ready,verified,interactive,navigation,js,extraJS,total,navTotal,navigationData,inline}=row
    return {job,arm:label(row.engine,arms),slug,rounds:row.trials,ready,html:verified,click:interactive,
      nav:navigation,js,extraJS,total,navTotal,navigationData,inline,vsNode:divided}
  })
}

export function objectives({ratios,cold,edits,graphs}) {
  assert.deepEqual(graphs.before,graphs.after)
  const result={}
  for(const [arm,job] of [['standalone','primary'],['pool8','tuned']]){
    const ref=ratios.filter(r=>r.control==='node'&&r.arm===arm&&(r.job===job||r.job==='shop'))
    const ssr=ref.find(r=>r.workload==='ssr' && r.clients===32)
    assert.equal(ssr.rounds,10)
    const clicks=cold.filter(r=>r.arm===arm&&r.job===job)
    assert.equal(clicks.length,2)
    const cases=ref.filter(r=>representative.includes(r.workload))
    assert.equal(cases.length,representative.length*2)
    for (const r of cases)assert.equal(r.rounds,10)
    const doubled=cases.filter(r=>r.speed.median>=thresholds.dynamic &&
      r.doubled/r.rounds>=thresholds.fraction && r.p95.median<=thresholds.tail && r.p99.median<=thresholds.tail)
    result[arm]={
      fresh32:{met:ssr.speed.median>thresholds.ssr,ratio:ssr.speed.median,wins:ssr.higher},
      steady32:{met:ssr.rss.median<=thresholds.memory,ratio:ssr.rss.median,reductionPercent:round((1-ssr.rss.median)*100)},
      halfClick:{met:clicks.every(c=>c.vsNode.interactiveMs.median<=thresholds.click),
        ratios:Object.fromEntries(clicks.map(r=>[r.slug,r.vsNode.interactiveMs.median]))},
      doubleDynamic:{met:doubled.length>0,eligible:cases.length,
        qualified:doubled.map(r=>({workload:r.workload,clients:r.clients,throughput:r.speed.median,p95:r.p95.median,p99:r.p99.median,
          roundsAtLeastTwice:r.doubled}))}
    }
  }
  result.browser={met:true,...graphs.before}
  result.edits=edits.map(({engine,baseline,release,pairedDeltaMs})=>{
    const ratio=release.editMs.median/baseline.editMs.median
    return {engine,ratio:round(ratio),pairedDeltaMs,met:ratio<=thresholds.edit}
  })
  return result
}
