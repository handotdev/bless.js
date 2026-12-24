// Paired one-host experiment. No code in the product uses this script.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdirSync,mkdtempSync,statfsSync,copyFileSync,readFileSync,renameSync,writeFileSync,rmSync} from 'node:fs'
import {cpus,loadavg} from 'node:os'
import {join,relative} from 'node:path'
import {gzipSync} from 'node:zlib'
import {setTimeout as pause} from 'node:timers/promises'
import {root,digest,json} from '../../../tests/support.mjs'
import {checkSamples} from '../../../bench/audit.mjs'
import {trial,round} from '../../../bench/http.mjs'
import {processCost,spread} from '../../../bench/report.mjs'
import {browserTrial,newPage,openBrowser} from '../../../bench/browser.mjs'
import {prepareMeter,identifyServer,snapshot} from '../../../bench/system.mjs'
import {order} from '../../../bench/options.mjs'
import {machine,prepare} from '../../bench/apps.mjs'
import {configFrom} from '../../bench/config.mjs'
import {prepareRelease} from '../../bench/refresh-input.mjs'
import {buildAll,withServer} from '../../bench/processes.mjs'
import {checkRoutes,failures} from '../../bench/trials.mjs'
import {rates,throughput} from '../../bench/compare.mjs'

const evidence=join(root,'standalone/evidence/bench')
const labelOK=label=>assert.match(label,/^[a-z0-9-]+$/)
const dir=label=>{labelOK(label);return join(evidence,label)}
const primary=json(join(dir('release-primary'),'run.json'))
const path=join(root,primary.savedExecutable)
const original=primary.artifacts.standalone.executable.sha256
const asJson=data=>JSON.stringify(data,null,2)+'\n'
const today=()=>new Date().toISOString()
const route='listening-room'
const engine=arm=>['node','blood'].includes(arm)?arm:'standalone'
const settings=(config,arm)=>({...config,executable:['quickjs','pool8'].includes(arm)?route:arm,workers:arm==='pool8'?8:undefined})
const lanes=[['ssr',1],['ssr',32],['json',32]]
const plan=(engines,quick)=>({
  arms:['node','blood','quickjs','pool8',...engines],
  rounds:quick?1:(4+engines.length)*2,
  samples:quick?96:10000,warmup:quick?64:384,
  idleMs:quick?175:1000,
  lanes
})
const host=()=>{
  const stat=statfsSync(root)
  const totals=cpus().reduce(([idle,total],{times})=>[idle+times.idle,total+Object.values(times).reduce((a,b)=>a+b,0)],[0,0])
  return {at:today(),free:stat.bavail*stat.bsize,load:loadavg(),totals}
}
const power=()=>execFileSync('/usr/bin/pmset',['-g','batt'],{encoding:'utf8'}).match(/drawing from '(.+?)'/)?.[1]??'unknown'
const percent=(a,b)=>round(100*(1-(b.totals[0]-a.totals[0])/(b.totals[1]-a.totals[1])))

function candidate(label){
  labelOK(label)
  const work=join(root,'.work/standalone/lab-'+label)
  const build=json(join(work,'build.json'))
  const exe=join(work,'service',route)
  assert.equal(build.label,label)
  assert.equal(build.target,'darwin-arm64')
  assert(['apple','v8','v8-batch'].includes(build.engine))
  for(const [name,sha] of Object.entries(build.source))assert.equal(digest(join(root,name)),sha,name)
  assert.equal(build.apps[route].original,original)
  assert.equal(build.apps[route].sha256,digest(exe))
  return {build,exe}
}
async function collect(label,labels,quick){
  const alternatives=labels.map(candidate)
  const builds=alternatives.map(a=>a.build)
  const engines=builds.map(b=>b.engine)
  assert(engines.length>0 && new Set(engines).size===engines.length)
  const test=plan(engines,quick)
  const output=dir(label)
  assert(host().free>(quick?96:378)*1024**2,'Insufficient temporary space')
  assert.equal(digest(path),original)
  mkdirSync(output)
  mkdirSync(join(output,'samples'))
  const scratch=mkdtempSync(join(root,'.work/paired-'))
  const config=configFrom(['--engines=node,blood','--only=check','--pages=100','--workloads=ssr,json'])
  const {work,installed}=prepareRelease(scratch)
  const data={label,started:today(),command:['node',relative(root,import.meta.filename),...process.argv.slice(2)],
    source:digest(import.meta.filename),quick,config,test,installed,host:machine(config),variants:builds,
    original,workspace:relative(root,work),fixtures:{},artifacts:{},builds:[],checks:[],browser:[],
    servers:[],http:[],power:[],passed:false}
  const save=()=>{
    const file=join(output,'run.json')
    writeFileSync(file+'.tmp',asJson(data))
    renameSync(file+'.tmp',file)
  }
  const seen=new Set()
  function run(arm,fn){return withServer(work,engine(arm),settings(config,arm),fn)}
  try{
    save()
    data.fixtures.bless=prepare(join(work,'bless'),'bless',config)
    await buildAll(work,data,save)
    assert.deepEqual(data.fixtures.bless,primary.fixtures.bless)
    assert.deepEqual(data.artifacts.bless.browser,primary.artifacts.bless.browser)
    const service=join(work,'service')
    mkdirSync(service)
    copyFileSync(path,join(service,route))
    assert.equal(digest(join(service,route)),original)
    for(const {build,exe} of alternatives){
      const to=join(service,build.engine)
      copyFileSync(exe,to)
      assert.equal(digest(to),build.apps[route].sha256)
    }
    for(const arm of test.arms){
      const check=await run(arm,server=>checkRoutes(server,config,seen))
      data.checks.push({arm,...check})
      console.log(arm,check.requests,'validated responses')
      save()
    }
    const browser=await openBrowser()
    const appearance=new Map()
    data.chrome=browser.version()
    try{
      for(let index=0;index<test.rounds;index++)for(const arm of order(test.arms,index)){
        for(const detail of order([false,true],index)){
          const prepared=await newPage(browser)
          let used=false
          try{
            await run(arm,async server=>{
              used=true
              const row=await browserTrial(browser,server,{detail,start:server.start,prepared})
              assert.match(row.button,/^Picks [1-9]/)
              assert(!seen.has(row.serial))
              seen.add(row.serial)
              if(!appearance.has(row.slug))appearance.set(row.slug,row.textAndStyle)
              assert.deepEqual(appearance.get(row.slug),row.textAndStyle)
              data.browser.push({...row,arm,index,engine:server.engine,argv:server.argv,readyMs:server.readyMs})
            })
          }finally{if(!used)await prepared.context.close()}
        }
        console.log('Browser',index+1,arm)
        save()
      }
    }finally{await browser.close()}
    const meter=join(work,'meter')
    data.host.meter=prepareMeter(meter)
    for(let index=0;index<test.rounds;index++){
      data.power.push({at:today(),source:power()})
      for(const arm of order(test.arms,index)){
        await run(arm,async server=>{
          const measure=()=>snapshot(server.pid,meter)
          const startup=measure(),roles=identifyServer(server,meter)
          const before=measure(),start=performance.now()
          await pause(test.idleMs)
          const ms=round(performance.now()-start),after=measure()
          data.servers.push({arm,index,roles,pid:server.pid,port:server.port,argv:server.argv,
            startup,readyMs:server.readyMs,idle:{before,after,ms,cost:processCost({before,after,ms})}})
          for(const [workload,concurrency] of order(lanes,index)){
            const a=host()
            const result=await trial({engine:server.engine,port:server.port,workload,concurrency,seen,
              count:test.samples,warmup:test.warmup,timeout:config.timeout,snapshot:measure})
            const b=host()
            const file='samples/'+[index,arm,workload,concurrency].join('-')+'.json.gz'
            const {samples,...metrics}=result
            writeFileSync(join(output,file),gzipSync(JSON.stringify(samples),{level:1}),{flag:'wx'})
            data.http.push({...metrics,index,arm,start:a,end:b,busy:percent(a,b),cost:processCost(result),
              ...failures(samples),file,sha256:digest(join(output,file))})
            console.log(index+1,arm,workload,concurrency,result.okPerSecond,result.failed)
            save()
            assert.equal(result.failed,0)
          }
        })
      }
    }
    data.passed=true
  }catch(err){
    data.failure=err.stack.replaceAll(root,'.')
    throw err
  }finally{
    data.ended=today()
    save()
    seen.clear()
    // Only the scratch install owned by this finished driver.
    if(data.passed)rmSync(scratch,{recursive:true,force:true})
  }
}

function command(data,arm,argv){
  const {executable,workers}=settings(data.config,arm)
  assert(argv.includes('127.0.0.1'))
  if(engine(arm)==='standalone'){
    assert.equal(argv[0],data.workspace+'/service/'+executable)
    assert.deepEqual(argv.slice(1),['--host','127.0.0.1',...workers?['--workers',String(workers)]:[],'--port','0'])
  }else{
    assert.equal(argv[0],'node')
    assert.equal(argv[1],relative(root,join(data.workspace,'../node_modules/blessjs/bin/bless.mjs')))
    assert.equal(argv[4],arm)
  }
}
function audit(data,output){
  assert(data.passed && data.ended>data.started)
  assert.equal(data.source,digest(import.meta.filename))
  assert.equal(data.installed.archive,primary.installed.archive)
  assert.equal(data.original,original)
  assert.equal(digest(path),original)
  assert.deepEqual(data.fixtures.bless,primary.fixtures.bless)
  assert.deepEqual(data.artifacts.bless.browser,primary.artifacts.bless.browser)
  assert.deepEqual(data.test,plan(data.variants.map(r=>r.engine),data.quick))
  const {arms,rounds,samples,warmup}=data.test
  assert.equal(new Set(arms).size,arms.length)
  const server=json(join(dir('release-engines'),'run.json')).info.application
  if(!data.quick){
    assert.equal(rounds,arms.length*2)
    for(const arm of arms){
      for(let column=0;column<arms.length;column++){
        const count=Array.from({length:rounds},(_,i)=>order(arms,i)[column]).filter(a=>a===arm).length
        assert.equal(count,2)
      }
    }
  }
  const v8=data.variants.find(v=>v.engine==='v8')
  const variant=data.variants.find(v=>v.engine==='v8-batch')
  if(v8&&variant){
    assert.deepEqual(v8.source,variant.source)
    assert.deepEqual(v8.libs,variant.libs)
    assert.deepEqual(v8.cFlags,variant.cFlags)
    assert.deepEqual([...v8.cppFlags,'-DBLESS_LAB_COALESCE'],variant.cppFlags)
    assert.equal(v8.worker,variant.worker)
    assert.notEqual(v8.host,variant.host)
  }
  for(const build of data.variants){
    assert.equal(build.target,'darwin-arm64')
    for(const [file,sha] of Object.entries(build.source))if(!file.startsWith('.work/'))assert.equal(digest(join(root,file)),sha,file)
    assert.equal(build.apps[route].original,original)
    assert.equal(build.apps[route].server,server)
    assert.equal(build.libs.some(s=>s.includes('JavaScriptCore.framework/')),build.engine==='apple')
    assert(!build.libs.some(s=>/libnode|libquickjs/i.test(s)))
  }
  assert.equal(data.checks.length,arms.length)
  for(const [i,r] of data.checks.entries()){
    assert(r.verified && r.requests===107 && r.pages===100 && r.engine===engine(arms[i]) && r.arm===arms[i])
    command(data,r.arm,r.argv)
  }
  const expected=Array.from({length:rounds},(_,i)=>order(arms,i).map(arm=>[i,arm])).flat()
  assert.deepEqual(data.servers.map(r=>[r.index,r.arm]),expected)
  assert.deepEqual(data.browser.map(r=>[r.index,r.arm,r.slug]),expected.flatMap(([i,a])=>
    order(['index','blue-hour'],i).map(slug=>[i,a,slug])))
  assert.equal(data.power.length,rounds)
  assert.equal(data.http.length,rounds*arms.length*lanes.length)
  const seen=new Set(),appearance=new Map()
  for(const row of data.browser){
    assert(row.readyMs>0 && row.verifiedMs>=row.readyMs && row.interactiveMs>=row.readyMs && row.navMs>0)
    assert.match(row.button,/^Picks [1-9]/)
    assert.equal(row.engine,engine(row.arm))
    command(data,row.arm,row.argv)
    assert(row.serial && !seen.has(row.serial))
    seen.add(row.serial)
    if(!appearance.has(row.slug))appearance.set(row.slug,row.textAndStyle)
    assert.deepEqual(row.textAndStyle,appearance.get(row.slug))
    for(const capture of [row.initial,row.navigation]){
      assert.equal(capture.resources.filter(x=>x.script).reduce((n,x)=>n+x.gzip,0),capture.jsGzip)
      assert(capture.resources.every(x=>x.encoding==='identity'))
    }
  }
  let cursor=0,end=data.started
  for(const s of data.servers){
    command(data,s.arm,s.argv)
    const roles=new Set(Object.values(s.roles))
    assert(roles.has(s.pid) && roles.has(s.roles.listener))
    assert.equal(roles.size,s.arm==='blood'?3:1)
    assert.deepEqual(s.idle.cost,processCost(s.idle))
    assert(s.idle.cost.stable && s.startup.rssMiB>0)
    for(const [workload,concurrency] of order(lanes,s.index)){
      const r=data.http[cursor++]
      assert.deepEqual([r.arm,r.index,r.engine,r.workload,r.concurrency],[s.arm,s.index,engine(s.arm),workload,concurrency])
      assert.equal(r.file,'samples/'+[s.index,s.arm,workload,concurrency].join('-')+'.json.gz')
      assert(r.start.at>=end && r.end.at>r.start.at)
      end=r.end.at
      assert.equal(r.busy,percent(r.start,r.end))
      assert(r.busy>=0 && r.busy<=100)
      for(const sample of [s.startup,s.idle.before,s.idle.after,r.before,r.after]){
        assert.equal(sample.processes.length,roles.size)
        assert(sample.processes.every(p=>roles.has(p[0])))
      }
      assert.equal(r.count,samples)
      assert.equal(r.warmup,warmup)
      checkSamples(r,output,seen)
      assert.equal(r.failed+r.timeouts+r.disconnects,0)
    }
  }
  assert(end<=data.ended)
  assert.equal(seen.size,data.http.length*samples+data.browser.length)
  const blocks=rates('host',{http:data.http.map(b=>({...b,engine:b.arm}))})
  const {rows,ratios}=throughput(blocks)
  const matches=[]
  for(const [workload,clients] of lanes){
    const set=arm=>blocks.filter(r=>r.workload===workload&&r.clients===clients&&r.arm===arm)
    const references=['node','blood','quickjs',...(arms.includes('v8')&&arms.includes('v8-batch')?['v8']:[])]
    for(const reference of references){
      const control=set(reference)
      for(const arm of arms.filter(a=>reference==='v8'?a==='v8-batch':!['node','blood'].includes(a)&&a!==reference)){
        const alt=set(arm)
        const values=f=>alt.map((r,i)=>f(r)/f(control[i]))
        const speed=values(r=>r.rate)
        const first=speed.map((_,i)=>order(arms,i).indexOf(arm)<order(arms,i).indexOf(reference))
        function split(ratios){
          if(data.quick)return null
          const at=ratios.length/2
          const med=a=>spread(a).median
          const early=med(ratios.slice(0,at)),late=med(ratios.slice(at))
          const before=med(ratios.filter((_,i)=>first[i])),after=med(ratios.filter((_,i)=>!first[i]))
          const range=spread(ratios.map((_,i)=>med(ratios.filter((_,j)=>i!==j))))
          const flags=[]
          for(const [a,b,reason] of [[early,late,'time'],[before,after,'order'],[range.min,range.max,'one pair']]){
            if(Math.min(a,b)<=1 && Math.max(a,b)>=1)flags.push(reason)
          }
          return {before,after,early,late,range,flags}
        }
        const cpu=values(r=>r.cpu)
        matches.push({arm,workload,clients,control:reference,wins:speed.filter(r=>r>1).length,speed:spread(speed),
          rss:spread(values(r=>r.rss)),cpu:spread(cpu),fewerCPU:cpu.filter(r=>r<1).length,
          split:split(speed),cpuSplit:split(cpu),
          p95:spread(values(r=>r.full.p95)),p99:spread(values(r=>r.full.p99))})
      }
    }
  }
  const launches=arms.map(arm=>{
    const runs=data.servers.filter(s=>s.arm===arm)
    const metric=fn=>spread(runs.map(fn))
    const executable=data.variants.find(b=>b.engine===arm)?.apps[route]??
      (['quickjs','pool8'].includes(arm)?primary.artifacts.standalone.executable:null)
    return {arm,command:runs[0].argv,executable:executable?{bytes:executable.bytes,sha256:executable.sha256}:null,
      startupRSS:metric(r=>r.startup.rssMiB),idleCPU:metric(r=>r.idle.cost.cpuPercent),idleMs:metric(r=>r.idle.ms)}
  })
  const cold=arms.flatMap(arm=>['index','blue-hour'].map(slug=>{
    const cases=data.browser.filter(r=>r.arm===arm && r.slug===slug)
    const metric=key=>spread(cases.map(r=>r[key]))
    return {arm,slug,ready:metric('readyMs'),html:metric('verifiedMs'),click:metric('interactiveMs'),navigation:metric('navMs')}
  }))
  return {label:data.label,source:data.source,quick:data.quick,started:data.started,ended:data.ended,
    original,server,test:data.test,power:[...new Set(data.power.map(r=>r.source))],
    busy:spread(data.http.map(r=>r.busy)),oneMinuteLoad:spread(data.http.map(r=>r.start.load[0])),
    verifiedIDs:seen.size,requests:data.http.length*samples,blocks:data.http.length,
    launches,cold,rows,ratios,matches,errors:0,timeouts:0,disconnects:0}
}
export function replay(label){
  const record=json(join(dir(label),'run.json'))
  assert.equal(record.label,label)
  return audit(record,dir(label))
}
if(import.meta.filename===process.argv[1]){
const [label,...options]=process.argv.slice(2)
const check=options.includes('--check'),quick=options.includes('--quick')
const output=dir(label)
if(!check)await collect(label,options.filter(s=>s!=='--quick'),quick)
const record=json(join(output,'run.json'))
assert.equal(record.label,label)
assert.equal(record.quick,quick)
const summary=audit(record,output)
const result=join(output,'summary.json')
if(check)assert.deepEqual(summary,json(result))
else writeFileSync(result,asJson(summary),{flag:'wx'})
console.log('Verified',summary.requests,'HTTP responses and',record.browser.length,'browser launches.')
console.table(summary.rows.map(r=>({arm:r.arm,test:r.workload,c:r.clients,rate:r.rate.median,
  rss:r.rss.median,cpu:r.cpu.median,p95:r.full.p95.median,p99:r.full.p99.median})))
}
