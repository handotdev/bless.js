// Read-only trial audit. A complete set can generate the combined report.
// Run each large sample replay in a fresh process to bound memory.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {parseArgs} from 'node:util'
import {gzipSync} from 'node:zlib'
import {digest,json,root} from '../../tests/support.mjs'
import {spread} from '../../bench/report.mjs'
import {round} from '../../bench/http.mjs'
import {configFrom} from './config.mjs'
import {rates,throughput,cold,objectives} from './compare.mjs'
import {profile,variants} from './attribution.mjs'
import {engineStudy} from './engine-study.mjs'
import {jobs,releaseJobs,thresholds,trialArgs} from './plan.mjs'
import {allSoaks} from './check-soak.mjs'

const {values:{prefix,check,job}}=parseArgs({options:{
  prefix:{type:'string',default:'release'},check:{type:'boolean'},job:{type:'string'}
}})
assert.match(prefix,/^[a-z0-9-]+$/)
if(job)assert(releaseJobs.includes(job))
const base=join(root,'standalone'),artifacts=join(base,'artifacts')
const evidence=join(base,'evidence'),bench=join(evidence,'bench')
const release=json(join(evidence,'release-final/release.json'))
const pkg=json(join(artifacts,'packages/manifest.json'))
assert(release.passed)
for(const k of ['framework','generator']) {
  assert.equal(pkg[k].sha256,release[k])
  assert.equal(digest(join(artifacts,'packages',pkg[k].file)),pkg[k].sha256)
}
const blocks=[],starts=[],processes=[],builds=[],suites={},executables={}
const measuredSource=path=>/^(packages\/|native\/|bench\/|standalone\/(native|engine)\/|standalone\/bench\/(apps|config|run|plan|trials|profile|suite|processes|report|audit|refresh|refresh-input|shop|shop-traffic)\.mjs)/.test(path)
const audit=(...argv)=>execFileSync(process.execPath,argv,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','inherit']})
const fileText=path=>readFileSync(path,'utf8')
let machine,versions={},chrome,shopMix,edits,graphs
function verifyMachine(host,run){
  const {os,release,macOS,arch,cpu,cores,memory,node,standalone}=host
  const hardware={os,release,macOS,arch,cpu,cores,memory,node,standalone,nodeDigest:host.hashes['Node executable']}
  machine??=hardware
  assert.deepEqual(hardware,machine)
  assert.equal(standalone.sha256,pkg.hosts.find(h=>h.target===standalone.target).sha256)
  for(const [path,hash] of Object.entries(host.hashes)){
    if(measuredSource(path))assert.equal(digest(join(root,path)),hash,path)
  }
  for(const k of ['framework','generator'])assert.equal(host.hashes['standalone/artifacts/packages/'+pkg[k].file],pkg[k].sha256)
  for(const [key,value] of Object.entries(host.versions)){
    versions[key]??=value
    assert.equal(versions[key],value,key)
  }
  if(run.chrome){chrome??=run.chrome;assert.equal(chrome,run.chrome)}
}
function checkClock(label,job,run,meta){
  const args=trialArgs(label,job)
  assert.deepEqual(meta.command,['node',...args])
  assert.equal(meta.source,digest(join(import.meta.dirname,'suite.mjs')))
  assert.equal(meta.code,0)
  assert.equal(meta.signal,null)
  const samples=meta.readings,first=samples[0],last=samples.at(-1)
  const t=Date.parse(run.started??run.start),end=Date.parse(run.finished??run.ended)
  assert(Date.parse(first.at)<=t && t<end && end<=Date.parse(last.at))
  const busy=[]
  for(let i=1;i<samples.length;i++){
    const before=samples[i-1].cpuTotals,after=samples[i].cpuTotals
    assert(Date.parse(samples[i].at)>Date.parse(samples[i-1].at))
    const total=Object.keys(before).reduce((acc,key)=>acc+after[key]-before[key],0)
    if(total>0)busy.push(100*(1-(after.idle-before.idle)/total))
  }
  return {label,command:meta.command,started: first.at,ended:last.at,seconds:round((end-t)/1000),
    power:[...new Set(samples.map(s=>s.power??'unavailable'))],hostSamples:samples.length,
    busyPercent:spread(busy),load:spread(samples.map(s=>s.loadAverage[0])),
    minFreeDiskMiB:Math.floor(Math.min(...samples.map(s=>s.freeDisk))/1048576)}
}
for (const name of job?[job]:releaseJobs) {
  const label=prefix+'-'+name.toLowerCase(),path=join(bench,label),script=jobs[name][0]
  const runFile=join(path,script==='profile'?'profile.json':'run.json')
  const metaFile=join(path,'host.json'),run=json(runFile),meta=json(metaFile)
  console.log('Auditing',label)
  verifyMachine(run.host,run)
  if(script==='run'||script==='profile'){
    assert.equal(run.installed.archive,release.framework)
    assert.equal(run.installed.native,digest(join(root,'packages/blessjs/bin/bless-'+machine.os+'-'+machine.arch)))
    for(const [key,hash] of Object.entries(run.installed.inputs))assert.equal(digest(join(root,'packages/blessjs/src',key)),hash)
  }
  const suite=suites[name]={...checkClock(label,name,run,meta),run:digest(runFile),host:digest(metaFile)}
  if(script==='run'){
    assert.equal(run.format,4)
    assert.equal(run.status,'checked')
    assert.deepEqual(run.config,configFrom(meta.command.slice(2)))
    assert.equal(run.config.quick,false)
    assert(run.config.rounds>=5 && run.config.concurrency.join()==='1,32')
    audit('standalone/bench/audit.mjs',path)
    const summary=json(join(path,'summary.json'))
    assert(run.audit.errors===0 && run.audit.timeouts===0 && run.audit.disconnects===0)
    const binary=run.artifacts.standalone.executable
    assert.equal(binary.hostSha256,machine.standalone.sha256)
    assert.equal(digest(join(root,run.savedExecutable)),binary.sha256)
    assert.equal(gzipSync(readFileSync(join(root,run.savedExecutable)),{level:6}).length,binary.gzip6)
    executables[name]={path:run.savedExecutable,sha256:binary.sha256,bytes:binary.bytes,gzip:binary.gzip6,
      host:binary.hostBytes,sizes:binary.sizes,fixture:run.fixtures.standalone,browser:run.artifacts.standalone.browser}
    Object.assign(suite,{pages:run.config.pages,workers:run.config.workers??1,rounds:run.config.rounds,
      warmup:run.config.warmup,samples:run.config.samples,...run.audit,
      reuse:round(run.http.reduce((n,r)=>n+r.reused,0)/run.audit.requests),
      loadDuringBlocks:spread(run.http.map(r=>r.hostBusyPercentIncludingWarmup))})
    blocks.push(...rates(name,run))
    if(run.config.only.includes('build'))builds.push(...summary.build.map(b=>({job:name,...b})))
    if(run.config.only.includes('browser'))starts.push(...cold(name,run,summary))
    for (const p of summary.processes)
      processes.push({job:name,...p,engine:p.engine==='standalone'&&run.config.workers===8?'pool8':p.engine})
  } else if(script==='shop'){
    assert(run.passed && run.rounds===10 && run.samples===10240)
    assert.equal(run.executable,digest(join(artifacts,'final',machine.standalone.target,'record-shop')))
    assert.equal(run.framework,release.framework)
    assert.equal(run.generator,release.generator)
    audit('standalone/bench/shop.mjs','--audit='+path)
    shopMix={executable:run.executable,counts:run.blocks[0].stats.counts,cache:run.blocks[0].stats.cache}
    Object.assign(suite,{requests:run.blocks.length*run.samples,blocks:run.blocks.length,rounds:run.rounds,
      warmup:run.warmup,samples:run.samples,errors:0,timeouts:0,disconnects:0})
    blocks.push(...rates('shop',run))
  } else if(script==='refresh'){
    assert(run.passed && run.rounds===12 && run.edits===10 && run.graphCheck)
    audit('standalone/bench/refresh.mjs',label,'audit')
    graphs={before:run.packages.baseline.browser,after:run.packages.release.browser}
    edits=run.summary
    Object.assign(suite,{rounds:run.rounds,trials:run.rows.length,saves:run.rows.length*run.edits})
  } else {
    assert.equal(script,'profile')
    assert(run.passed)
    suite.measured=profile(label)
  }
}
if(job) {
  console.log('Verified',job,'with',suites[job].hostSamples,'host samples')
  process.exit(0)
}

const timeline=Object.values(suites).sort((a,b)=>a.started.localeCompare(b.started))
for(let i=1;i<timeline.length;i++)assert(timeline[i-1].ended<=timeline[i].started,'Overlapping decisive comparisons')
for(const [a,b] of [['primary','tuned'],['primary','control'],['scale','largeControl']]) {
  assert.deepEqual(executables[a].fixture,executables[b].fixture)
  assert.equal(executables[a].sha256,executables[b].sha256)
}
assert.deepEqual(graphs.after,executables.primary.browser)
assert.equal(suites.profile.measured.executable,executables.primary.sha256)
const totals=Object.fromEntries(['blocks','requests','errors','timeouts','disconnects','browserLoads']
  .map(k=>[k,timeline.reduce((n,row)=>n+(row[k]??0),0)]))
const {rows,ratios}=throughput(blocks)
assert.equal(totals.requests,rows.reduce((total,r)=>total+r.requests,0))
assert.equal(totals.blocks,rows.reduce((total,r)=>total+r.rounds,0))
const test=objectives({ratios,cold:starts,edits,graphs})
const experiments={variants:variants(),profiles:['profile-first','profile-template'].map(profile)}
const micro=experiments.engines=engineStudy(prefix+'-engines',prefix+'-primary')
assert.equal(micro.info.executable,executables.primary.sha256)
assert.equal(micro.info.js,machine.standalone.js)
assert.equal(micro.info.react,versions.react)
for(const field of ['nodeDigest','node','arch','os','release','cpu','cores'])assert.equal(micro.host[field],machine[field],field)
for(const suite of timeline)assert(micro.ended<=suite.started || micro.started>=suite.ended,'Overlapping engine study')
const soaks=allSoaks('sustained','final')
const proof=json(join(evidence,'soak/sustained-summary.json'))
assert.deepEqual(soaks,proof)
for(const run of soaks){
  const {maxDriverSlipMs,driverStalls}=json(join(evidence,run.path))
  Object.assign(run,{maxDriverSlipMs,driverStalls:driverStalls.length})
}
const objects=json(join(evidence,'native/macos-objects.json'))
assert.equal(objects.source,digest(join(base,'tools/object-sizes.mjs')))
const compiles=['cpu-a','cpu-b'].map(name=>json(join(evidence,'native',name,'build.json')))
const native=pkg.hosts.map(host=>{
  const target=host.target
  const passes=compiles.map(r=>r.builds[target])
  assert(passes.every(p=>p.host.sha256===host.sha256))
  return {target,bytes:passes[0].bytes,sha256:host.sha256,seconds:passes.map(x=>x.seconds)}
})
const sizes=release.builds.filter(b=>b.pass===1).map(b=>({target:b.target,app:b.name,bytes:b.bytes,gzip:b.compressed,
  host:b.hostBytes,...b.sizes,sha256:b.sha256}))
const walkthrough=json(join(evidence,'walkthrough-shipped.json'))
const {framework,generator}=release
assert(walkthrough.passed && walkthrough.framework===framework && walkthrough.generator===generator)
const results={passed:true,prefix,framework,generator,thresholds,machine,versions,chrome,totals,suites,objectives:test,
  packages:{framework:pkg.framework.size,generator:pkg.generator.size},native,objects,sizes,executables,
  walkthrough:{html:walkthrough.creationToHTMLms,click:walkthrough.creationToClickMs},
  shopMix,graphs,edits,rows,ratios,builds,processes,cold:starts,experiments,soaks}
const {tables}=await import('./tables.mjs')
const {dashboard}=await import('./dashboard.mjs')
const stem=prefix==='release'?'':prefix+'-'
const names=text=>text.replaceAll('bench/results.json','bench/'+stem+'results.json')
  .replaceAll('href="RESULTS.md"','href="'+stem+'RESULTS.md"')
  .replaceAll('](results.html)',']('+stem+'results.html)')
const outputs=[
  ['evidence/bench/'+stem+'results.json',JSON.stringify(results,null,2)+'\n'],
  ['bench/'+stem+'RESULTS.md',names(tables(results))],
  ['bench/'+stem+'results.html',names(dashboard(results))]
]
for(const [filename,text] of outputs){
  if(check){
    assert(fileText(join(base,filename))===text,filename+' has changed. Recompute with the scoring command.')
  } else writeFileSync(join(base,filename),text)
}
console.log(check?'Rechecked':'Generated',outputs.length,'results from',totals.requests,'requests',totals)
