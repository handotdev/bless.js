// Run from the repository root. No production servers, network or npm dependencies.
// Verify every historical point against the run records, independently of the
// framework report generator. For the request-level checks see verify-raw.mjs.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
const json = path => JSON.parse(readFileSync(path))
const report = json(process.env.BENCHMARK_JSON ?? 'examples/docs/reports/evidence/published.json')
const versions = report.versions
const publicVersion = id => report.frameworks[id].version
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const round = n => +n.toFixed(5)
const sum = a => a.reduce((n,v)=>n+v,0)
const sorted = a => a.toSorted((x,y)=>x-y)
function median(a) {
  assert.ok(a.length && a.every(Number.isFinite))
  const x=sorted(a), i=Math.floor(x.length/2)
  return (x[i]+x[x.length-1-i])/2
}
function byIndex(rows,n) {
  const result=rows.toSorted((a,b)=>a.index-b.index)
  assert.deepEqual(result.map(x=>x.index),Array.from({length:n},(_,i)=>i))
  return result
}
const sources = {
  production:'vessel-production-01', linux:'vessel-linux-01', pages:'vessel-pages-01',
  store:'vessel-store-01', assets:'vessel-assets-01', builds:'vessel-builds-01',
  dev:'vessel-dev-01', preview:'p0-store-overlap-01'
}
const load = id => {
  const tag=sources[id], preview=id==='preview'
  const dir=preview?'standalone/production/evidence/store/overlap':'standalone/evidence/bench/'+tag
  const bytes=readFileSync(dir+(preview?'/run.json.gz':'/run.json'))
  const run=JSON.parse(preview?gunzipSync(bytes):bytes)
  const summary=json(dir+'/summary.json')
  const digest=preview?'e067a5ad08f11c3c0de5eb195df446af4f9ff23a04d717ac40ff152b9d375063':id==='dev'?summary.source:summary.run
  assert.equal(hash(bytes),digest,tag)
  assert.equal(run.tag,tag)
  assert.equal(summary.tag,tag)
  assert.equal(run.passed,true)
  assert.equal(run.started.slice(0,10),report.date)
  assert.ok(run.ended>run.started)
  const host=run.host??run.machine
  assert.equal(host.driver,'v'+(versions.macClient??versions.client))
  assert.equal(host.sdk.version,versions.nodeServer)
  assert.deepEqual([host.cpu,host.cores,host.macOS],['Apple M4 Pro',14,'26.6.2'])
  if(id==='linux') {
    assert.equal(run.machine.arch,'arm64')
    assert.equal(run.machine.node,'v'+(versions.linuxClient??versions.nodeServer))
  }
  if(run.chrome)assert.equal(run.chrome,versions.chrome)
  const apps=run.controls??run.input??run.apps??run.inputs
  for(const [name,pkg] of Object.entries({vessel:'vesseljs',start:'@tanstack/react-start',next:'next',
    pages:'next',router:'react-router','router-node':'@react-router/node'})) {
    const deps=apps[name]?.versions
    if(!deps)continue
    assert.equal(deps[pkg],publicVersion(name),tag+' '+name)
    assert.equal(deps.react,versions.react)
    assert.equal(deps['react-dom'],versions.react)
  }
  if(run.input?.next?.compiledReact)assert.equal(run.input.next.compiledReact,versions.nextAppReact)
  if(run.test?.pages===100&&run.checks)
    for(const check of run.checks)assert.ok(check.verified&&check.pages===100&&check.requests===107)
  return run
}
const runs=Object.fromEntries(Object.keys(sources).map(k=>[k,load(k)]))
const alpha1 = json('standalone/evidence/vessel/checklist.json').app
assert.deepEqual([runs.store.release,runs.store.archive,runs.store.generator,publicVersion('vessel')],
  [alpha1.tag,alpha1.archive,alpha1.generator,alpha1.version])
assert.ok(readFileSync('standalone/artifacts/vessel/SHA256SUMS','utf8').includes(runs.store.binary+'  darwin-arm64/record-shop'))
const alpha2=json('standalone/production/evidence/apps.json')
assert.equal(runs.preview.version,alpha2.version)
assert.equal(runs.preview.binary,alpha2.apps['record-shop'].outputs['darwin-arm64'].sha256)
assert.equal(runs.pages.executable.sha256,runs.production.builds.find(x=>x.id==='vessel').executable.sha256)
const plans = [
  ['ssr',32,'production','ssr'],['ssr',1,'production','ssr'],
  ['pages',32,'pages','ssr'],['pages',1,'pages','ssr'],
  ['shop',32,'store'],['shop',1,'store'],
  ['json',32,'production','json'],['json',1,'assets','json'],
  ['static',32,'production','static'],['static',1,'assets','static'],['wave',32,'assets','wave'],
  ['linux',32,'linux','ssr'],['linux',1,'linux','ssr'],
  ['linux-json',32,'linux','json'],['linux-static',32,'linux','static'],
  ['preview-overlap',32,'preview'],['preview-overlap',1,'preview']
]
const all=['vessel','start','router-node','router','next']
const shop=['vessel','start','router-node','pages','next']
const dev=['vessel','router','start','next']
const fields=['rate','first','median','end','tail','cpu','rss']
const audit={blocks:0,requests:0,roundValues:0,metricValues:0}
const study=(key,clients)=>report.studies.find(s=>s.key===key&&s.clients===clients)
function measure(b,run) {
  const {before,after,ms,cost}=b
  const data=b.traffic??b.stats??b
  const complete=data.completion??data.complete
  assert.equal(data.count,(run.test??run.config).samples)
  assert.equal(complete.n,data.count)
  assert.equal(data.ttfb.n,data.count)
  if(b.workload) {
    assert.equal(b.warmup,run.test.warmup)
    assert.equal(b.failed+b.timeouts+b.disconnects,0)
    assert.equal(b.okPerSecond,round(data.count*1000/ms))
  }
  assert.equal(cost.stable,true)
  assert.deepEqual(before.processes.map(x=>x[0]).sort(),after.processes.map(x=>x[0]).sort())
  const {clk,page}=run.machine
  for(const snap of [before,after]) {
    const cpu=sum(snap.processes.map(p=>clk?(p[2]+p[3])*1000/clk:p[1]))
    const rss=sum(snap.processes.map(p=>page?p[4]*page:p[2]))/1048576
    assert.ok(Math.abs(snap.cpuMs-cpu)<0.000006)
    assert.ok(Math.abs(snap.rssMiB-rss)<0.000006)
  }
  const cpuMs=round(after.cpuMs-before.cpuMs)
  const rss=Math.max(before.rssMiB,after.rssMiB)
  assert.equal(cpuMs,cost.cpuMs)
  assert.equal(rss,cost.rssMiB)
  return {rate:round(1000*data.count/ms),first:data.ttfb.p95,median:complete.p50,
    end:complete.p95,tail:complete.p99,cpu:round(cpuMs*1000/data.count),rss:round(rss)}
}
assert.equal(report.studies.length,plans.length)
assert.deepEqual(Object.keys(report.units).sort(),[...fields].sort())
for (const [key,clients,src,workload] of plans) {
  const st=study(key,clients), run=runs[src], cfg=run.test??run.config
  assert.equal(st.source,run.tag)
  assert.equal(st.vesselVersion,src==='preview'?runs.preview.version:alpha1.version)
  assert.deepEqual([st.samples,st.rounds,st.warmup],[cfg.samples,cfg.rounds,cfg.warmup])
  assert.deepEqual(st.series.map(b=>b.id),key==='pages'?['vessel','pages']:!workload?shop:all)
  for(const row of st.series) {
    const arm=key==='pages'&&row.id==='pages'?'next':row.id
    const blocks=byIndex((run.http??run.blocks).filter(b=>b.id===arm&&
      b.workload===workload&&(b.concurrency??b.clients)===clients),cfg.rounds)
    const points=blocks.map(b=>measure(b,run))
    for(const f of fields)assert.deepEqual(row[f],points.map(x=>x[f]),[key,clients,arm,f].join('/'))
    audit.blocks+=blocks.length
    audit.requests+=blocks.length*cfg.samples
    audit.roundValues+=fields.length*blocks.length
  }
}
// Resolve the specific record, build phase and dev observations for each chart.
const server={latency:['linux','median'],cpu:['linux','cpu'],memory:['linux','rss'],
  median:['ssr','median'],rss:['ssr','rss']}
const browser={click:'interactiveMs',nav:'navMs',html:'verifiedMs',js:'jsGzip'}
const builds={build:'clean',rebuild:'edit'}
const keys=[...Object.keys(server),...Object.keys(browser),...Object.keys(builds),'startup','edit']
assert.deepEqual(report.metrics.map(m=>m.key).sort(),keys.sort())
const launchPairs={}
for(const metric of report.metrics) {
  const groups={}
  const k=metric.key
  const ids=(server[k]||browser[k])?all:dev
  assert.deepEqual(metric.values.map(x=>x.id),ids)
  for(const {id,value} of metric.values) {
    let samples,unit,source,div=1
    if(server[k]) {
      const [name,f]=server[k],st=study(name,32)
      source=st.source
      samples=st.series.find(b=>b.id===id)[f]
      unit=({rss:'MiB',cpu:'µs'})[f]??'ms'
    } else if(browser[k]) {
      source=sources.production
      const visits=byIndex(runs.production.browser.filter(b=>b.id===id&&b.slug==='blue-hour'),12)
      samples=visits.map(b=>{
        assert.ok(/^Picks [1-9]/.test(b.button)&&b.serial&&b.interactiveMs>=b.ready&&b.navMs>0)
        assert.equal(b.initial.jsGzip,sum(b.initial.resources.filter(x=>x.script).map(x=>x.gzip)))
        return k==='js'?b.initial.jsGzip:b[browser[k]]
      })
      if(k==='js')div=1024
      unit=k==='js'?'KiB':'ms'
    } else if(builds[k]) {
      source=sources.builds
      const phases=byIndex(runs.builds.builds.filter(b=>b.id===id&&b.phase===builds[k]),8)
      samples=phases.map(b=>b.ms)
      if(id==='vessel')assert.ok(phases.every(x=>x.command.includes('--standalone')))
      div=1000
      unit='s'
    } else {
      source=sources.dev
      const launches=byIndex(runs.dev.rows.filter(b=>b.arm===id),12)
      assert.ok(launches.every(b=>b.samples.length===10&&b.documents.length===1))
      samples=k==='edit'?launches.flatMap(b=>b.samples.map(x=>x.elapsed)):launches.map(b=>b.click)
      unit='ms'
    }
    assert.deepEqual([metric.source,metric.count,metric.unit],[source,samples.length,unit],k)
    assert.equal(value,round(median(samples))/div,k+' '+id)
    if(!server[k]) {
      // Treat ten edits made to one running process as a single cluster.
      const perLaunch=k==='edit'?Array.from({length:12},(_,i)=>median(samples.slice(i*10,i*10+10))):samples
      groups[id]=perLaunch.map(x=>x/div)
    }
    audit.metricValues++
  }
  if(!server[k])launchPairs[k]=Object.fromEntries(ids.slice(1).map(id=>[id,describe(groups.vessel,groups[id])]))
}
const [v,...peers]=study('linux',32).series, next=peers.find(b=>b.id==='next')
const reduction=f=>round(100*(1-median(v[f])/median(next[f])))
assert.deepEqual(report.headline,{median:median(v.median),reduction:reduction('median'),
  cpuReduction:reduction('cpu'),memoryReduction:reduction('rss'),
  wins:v.median.filter((x,i)=>x<next.median[i]).length,ttfb:round(median(v.first))})
const log=process.argv.includes('--pairs')?console.error:console.log
log('Verified historical benchmark values',audit,report.headline)
log('HTTP driver versions',{mac:runs.production.machine.driver,linux:runs.linux.machine.node})

// One observation per *paired block*. A conservative interval for the population
// median uses order statistics from a two-sided sign test, assuming independent,
// exchangeable rounds. No adjustment for comparing many metrics or machines.
function describe(a,b,higher=false) {
  assert.equal(a.length,b.length)
  const change=(x,y)=>100*(x/y-1)*(higher?1:-1)
  const diffs=a.map((x,i)=>change(x,b[i])), xs=sorted(diffs), n=xs.length
  let k=0, p=2**-n, lower=0
  while(lower+p<=0.025) {
    lower+=p
    p*=(n-k)/(k+1)
    ++k
  }
  assert.ok(k>0 && k<=n/2)
  const omit=a.map((_,i)=>change(median(a.toSpliced(i,1)),median(b.toSpliced(i,1))))
  return {n,vessel:round(median(a)),peer:round(median(b)),
    relativeGain:round(change(median(a),median(b))),
    wins:xs.filter(x=>x>0).length,ties:xs.filter(x=>x===0).length,pairedGain:round(median(xs)),
    coverage:round(100*(1-2*lower)),interval:[round(xs[k-1]),round(xs[n-k])],
    omitOneRange:[round(Math.min(...omit)),round(Math.max(...omit))]}
}
const comparison={}
for(const st of report.studies){
  const [v,...peers]=st.series
  const table=comparison[st.key+'-'+st.clients]={}
  for(const p of peers){
    table[p.id]=Object.fromEntries(fields.map(k=>[k,describe(v[k],p[k],k==='rate')]))
  }
}
const linux=runs.linux.http.filter(b=>b.workload==='ssr'&&b.concurrency===32)
const order={}
for(const [label,first] of [['vesselFirst',true],['nextFirst',false]]) {
  const paired=v.median.map((x,i)=>100*(1-x/next.median[i])).filter((_,i)=>{
    const sequence=linux.filter(b=>b.index===i).map(b=>b.id)
    return (sequence.indexOf('vessel')<sequence.indexOf('next'))===first
  })
  order[label]={n:paired.length,pairedGain:round(median(paired))}
}
log('Linux SSR, 32 clients, positive % favors Vessel',comparison['linux-32'].next.median,order)
if(process.argv.includes('--pairs'))console.log(JSON.stringify({http:comparison,launches:launchPairs,order},null,2))
