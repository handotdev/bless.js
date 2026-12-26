// Offline verification of immutable traces. The raw sample audit recomputes
// success counts, UUID uniqueness, connection use, tails and process costs.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {readFileSync,writeFileSync} from 'node:fs'
import {root,common} from '../../bench/fixture.mjs'
import {bloodProcesses,checkSamples} from '../../bench/audit.mjs'
import {order} from '../../bench/options.mjs'
import {spread,processCost} from '../../bench/report.mjs'
import {rates,throughput} from '../bench/compare.mjs'
import {replay,hash} from '../vessel/shared.mjs'
import {evidence,policy,utilization} from './collect.mjs'
import {digest,lock,json,encode,meta} from './setup.mjs'
import {protocol} from './server.mjs'

const choice=(items,fn)=>spread(items.map(fn))
export function paired(data,arms,lanes,candidate){
  const matches=[]
  for(const [workload,clients] of lanes){
    const group=arm=>data.filter(r=>r.arm===arm&&r.workload===workload&&r.clients===clients)
    const main=group(candidate)
    for(const control of arms.filter(a=>a!==candidate)){
      const other=group(control)
      assert.equal(main.length,other.length)
      assert(main.length>0)
      const rel=f=>main.map((m,i)=>{
        assert.equal(m.index,other[i].index)
        return f(m)/f(other[i])
      })
      const speed=rel(b=>b.rate)
      const p95=rel(b=>b.full.p95),cpu=rel(b=>b.cpu),rss=rel(b=>b.rss)
      const count=(test)=>speed.filter((v,i)=>test(v,i)).length
      const half=speed.length/2
      const before=i=>order(arms,i).indexOf(candidate)<order(arms,i).indexOf(control)
      const slice=f=>spread(speed.filter((v,i)=>f(i)))
      matches.push({workload,clients,candidate,control,rounds:speed.length,wins:count(v=>v>1),
        fasterTail:count((v,i)=>p95[i]<1),cheaper:count((v,i)=>cpu[i]<1),lessRSS:count((v,i)=>rss[i]<1),
        double:count((v,i)=>v>=2&&p95[i]<=1),speed:spread(speed),cpu:spread(cpu),rss:spread(rss),p95:spread(p95),
        p99:spread(rel(b=>b.full.p99)),ttfb:spread(rel(b=>b.ttfb.p95)),
        first:slice(i=>i<half),last:slice(i=>i>=half),before:slice(before),after:slice(i=>!before(i)),
        leaveOneOut:spread(speed.map((_,i)=>slice(j=>i!==j)?.median))})
    }
  }
  return matches
}

export function verifyCommand(id,args,port){
  const p=args.at(-1)
  assert(Array.isArray(args)&&args.length)
  if(id==='vessel'){
    assert.deepEqual(args,['./listening-room','--host','127.0.0.1','--port',p])
  }else{
    assert.equal(args[0],'node')
    if(id==='router')assert.deepEqual(args,['node','node_modules/@react-router/serve/bin.cjs','build/server/index.js'])
    if(id==='router-node')assert.deepEqual(args,['node','router-node.mjs'])
    if(id==='start')assert.deepEqual(args,['node','.output/server/index.mjs'])
    if(id==='next')assert.deepEqual(args,['node','node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',p])
    if(id==='node')assert.deepEqual(args,['node','node_modules/vesseljs/bin/vessel.mjs','start','--engine','node','--host','127.0.0.1','--port',p])
  }
  if(['vessel','node','next'].includes(id)){
    assert.match(p,/^\d+$/)
    assert(+p>0&&+p<65536)
    if(port)assert.equal(+p,port)
  }
}

export function auditTiming(run,out,{commands=verifyCommand,responses=protocol,candidate='vessel'}={}){
  const {arms,lanes,pages,rounds,samples,warmup,coldRounds}=run.test
  const ordered=n=>Array.from({length:n},(_,i)=>order(arms,i).map(id=>[i,id])).flat()
  const plan=ordered(rounds)
  if(rounds===arms.length*2)for(const id of arms)for(let i=0;i<arms.length;i++){
    assert.equal(plan.filter(([,v],n)=>v===id&&n%arms.length===i).length,2)
  }
  assert.deepEqual(run.checks.map(x=>x.framework),arms)
  assert.deepEqual(run.processes.map(r=>[r.index,r.id]),plan)
  assert.deepEqual(run.browser.map(r=>[r.index,r.id,r.slug]),ordered(coldRounds).flatMap(([i,id])=>
    order(['index','blue-hour'],i).map(slug=>[i,id,slug])))
  assert.equal(run.power.length,rounds)
  assert.equal(run.http.length,rounds*arms.length*lanes.length)
  const seen=new Set(),appearance=new Map()
  for(const row of run.checks){
    assert.equal(row.engine,responses(row.framework))
    assert.equal(row.requests,pages+7)
    assert.equal(row.pages,pages)
    assert(row.verified&&row.extra.bytes>0&&row.extra.slug.startsWith('after-'))
    commands(row.framework,row.argv,row.port)
    assert(row.extra.id&&!seen.has(row.extra.id))
    seen.add(row.extra.id)
  }
  for(const b of run.browser){
    assert(b.ready>0&&b.verifiedMs>=b.ready&&b.interactiveMs>=b.ready&&b.navMs>0)
    assert.match(b.button,/^Picks [1-9]/)
    commands(b.id,b.command)
    assert(b.serial&&!seen.has(b.serial))
    seen.add(b.serial)
    if(!appearance.has(b.slug))appearance.set(b.slug,b.textAndStyle)
    assert.deepEqual(b.textAndStyle,appearance.get(b.slug))
    assert.equal(b.busy,utilization(b.before,b.after))
    for(const capture of [b.initial,b.navigation]){
      const scripts=capture.resources.filter(r=>r.script)
      assert.equal(scripts.reduce((n,r)=>n+r.gzip,0),capture.jsGzip)
      assert.equal(scripts.reduce((n,r)=>n+r.bytes,0),capture.jsBytes)
      assert(capture.resources.every(x=>x.encoding==='identity'&&x.bytes>0))
    }
    assert(b.initial.jsGzip>0&&b.navigation.resources.some(x=>['fetch','xhr'].includes(x.type)))
  }
  let cursor=0,end=run.started,expected=arms.length+run.browser.length
  for(const s of run.processes){
    commands(s.id,s.argv,s.port)
    const pids=new Set(Object.values(s.roles))
    assert(pids.has(s.pid)&&pids.has(s.roles.listener))
    assert.equal(pids.size,responses(s.id)==='blood'?bloodProcesses(s.roles):1)
    assert.deepEqual(s.idle.cost,processCost(s.idle))
    assert(s.idle.cost.stable&&s.startup.rssMiB>0&&s.idle.ms>=run.test.idleMs-15)
    for(const [workload,concurrency] of order(lanes,s.index)){
      const r=run.http[cursor++]
      assert.deepEqual([r.id,r.index,r.engine,r.workload,r.concurrency],[s.id,s.index,responses(s.id),workload,concurrency])
      assert.equal(r.file,'samples/'+[s.index,s.id,workload,concurrency].join('-')+'.json.gz')
      assert(r.start.at>=end&&r.end.at>r.start.at)
      end=r.end.at
      assert.equal(r.busy,utilization(r.start,r.end))
      assert(r.busy>=0&&r.busy<=100)
      assert.equal(r.exampleHeaders['content-encoding']??'identity','identity')
      for(const sample of [s.startup,s.idle.before,s.idle.after,r.before,r.after]){
        assert.equal(sample.processes.length,pids.size)
        assert(sample.processes.every(p=>pids.has(p[0])))
      }
      assert.equal(r.count,samples)
      assert.equal(r.warmup,warmup)
      checkSamples(r,out,seen)
      assert.equal(r.failed+r.timeouts+r.disconnects,0)
      if(!['static','wave','hit'].includes(r.workload))expected+=samples
    }
  }
  assert(end<=run.ended)
  assert.equal(seen.size,expected)
  const blocks=rates('comparisons',{http:run.http.map(b=>({...b,engine:b.id}))})
  const {rows}=throughput(blocks)
  const matches=rounds?paired(blocks,arms,lanes,candidate):[]
  const cold=[],launches=[]
  for(const id of arms){
    const servers=run.processes.filter(r=>r.id===id)
    if(rounds)launches.push({id,ready:choice(servers,s=>s.ready),startupRSS:choice(servers,s=>s.startup.rssMiB),
      idleCPU:choice(servers,s=>s.idle.cost.cpuPercent),logBytes:run.http.filter(r=>r.id===id).reduce((n,r)=>n+r.logBytes,0)})
    if(coldRounds)for(const slug of ['index','blue-hour']){
      const points=run.browser.filter(r=>r.id===id&&r.slug===slug)
      const metric=f=>choice(points,f)
      const bytes=r=>r.initial.resources.reduce((n,p)=>n+p.bytes,0)
      const gzip=r=>r.initial.resources.reduce((n,p)=>n+p.gzip,0)
      cold.push({id,slug,ready:metric(b=>b.ready),html:metric(b=>b.verifiedMs),click:metric(b=>b.interactiveMs),
        navigation:metric(b=>b.navMs),js:metric(b=>b.initial.jsBytes),jsGzip:metric(b=>b.initial.jsGzip),
        inline:metric(b=>b.inline.bytes),initial:metric(bytes),gzip:metric(gzip),
        payload:metric(b=>b.navigation.resources.reduce((n,r)=>n+r.bytes,0))})
    }
  }
  return {requests:run.http.reduce((n,b)=>n+b.count,0),blocks:blocks.length,errors:0,timeouts:0,disconnects:0,
    busy:choice(run.http,r=>r.busy),load:choice(run.http,r=>r.start.load[0]),verifiedFresh:seen.size,
    coldLoads:run.browser.length,rows,matches,cold,launches}
}

function verifyProjects(r){
  const {input,test,inventory,builds}=r
  assert.equal(input.next.versions.next,'16.5.3')
  assert.match(input.next.compiledReact,/^19\./)
  assert.equal(input.vessel.pinned,builds.find(x=>x.id==='vessel').executable.host)
  assert.equal(inventory.vessel.routes,test.pages+1)
  assert.deepEqual(input.vessel.inputs['catalog.server.ts'],hash(common('catalog.server.ts')))
  assert.deepEqual(input.vessel.inputs['style.css'],hash(common('style.css')))
  assert.deepEqual(input.vessel.inputs['api/pulse/route.ts'],hash(common('route.ts')))
  const ids=['vessel','next','router','start']
  for(const id of ids){
    const inv=inventory[id],app=input[id]
    assert.equal(app.source.pages,test.pages)
    assert.equal(app.source.api,1)
    assert.equal(app.icon,input.vessel.icon)
    assert.match(app.source.sha256,/^[0-9a-f]{64}$/)
    assert.match(inv.sha256,/^[0-9a-f]{64}$/)
    assert(inv.bytes>0)
    assert.equal(app.versions.react,'19.3.1')
    assert.equal(app.versions['react-dom'],'19.3.1')
    assert.equal(app.versions.typescript,'6.0.3')
    if(id==='vessel')continue
    assert.equal(app.lock,digest(lock(id)))
    const {dependencies,devDependencies,scripts}=meta(id)
    assert.deepEqual(app.versions,{...dependencies,...devDependencies})
    assert.equal(app.build,scripts.build)
    if(id==='next')continue
    const sub=id==='router'?'app/':'src/'
    for(const [appName,original] of [['catalog.server.ts','catalog.server.ts'],['pulse.server.ts','route.ts'],['style.css','style.css']]){
      assert.equal(app.source.inputs[sub+appName],hash(common(original)),id+' '+appName)
    }
  }
  const repeated=test.mode==='builds'
  const passes=repeated?test.coldRounds:1
  const phases=repeated?['clean','repeat','edit','restore']:['clean']
  let cursor=0,last=r.started
  for(let i=0;i<passes;i++)for(const id of order(ids,i))for(const phase of phases){
    const b=builds[cursor++]
    assert.deepEqual([b.index,b.id,b.phase],[i,id,phase])
    assert(b.ms>0&&b.started>=last&&b.ended>=b.started)
    last=b.ended
    assert.equal(b.busy,utilization(b.before,b.after))
    assert.equal(b.view===input[id].edit,phase!=='edit')
    assert.deepEqual(b.command,['npm','run','build',...id==='vessel'?['--','--standalone']:[]])
    if(id==='vessel'){
      assert.equal(b.executable.sha256===inventory.vessel.sha256,phase!=='edit')
      assert.equal(b.executable.host,input.vessel.pinned)
    }else assert.equal(b.script,input[id].build)
  }
  assert.equal(builds.length,cursor)
  return ids.map(id=>({id,...Object.fromEntries(phases.map(phase=>
    [phase,choice(builds.filter(x=>x.phase===phase&&x.id===id),r=>r.ms)]))}))
}

export function audit(tag){
  const out=evidence(tag)
  const f=join(out,'run.json')
  const r=json(f)
  assert(r.passed&&r.tag===tag&&r.ended>r.started)
  assert.deepEqual(r.test,policy(r.test.mode))
  assert.deepEqual(r.command,['node','standalone/frameworks/collect.mjs',tag,r.pack,r.test.mode])
  assert.equal(r.machine.os+'-'+r.machine.arch,'darwin-arm64')
  assert.equal(r.machine.sdk.version,'26.15.1')
  replay(r.source)
  const builds=verifyProjects(r)
  const info=auditTiming(r,out)
  const versions=Object.fromEntries(Object.entries(r.input).map(([id,a])=>[id,a.versions]))
  return {tag,run:digest(f),started:r.started,ended:r.ended,test:r.test,machine:r.machine,commands:r.command,
    pack:r.pack,archive:r.input.vessel.archive,generator:r.input.vessel.generator,host:r.input.vessel.pinned,
    executable:r.inventory.vessel,builds,chrome:r.chrome,versions,nextReact:r.input.next.compiledReact,
    power:[...new Set(r.power.map(p=>p.source))],...info}
}
if(process.argv[1]===import.meta.filename){
  const [tag,mode]=process.argv.slice(2)
  assert(mode===undefined||mode==='--check')
  const summary=audit(tag),path=join(evidence(tag),'summary.json')
  if(!mode)writeFileSync(path,encode(summary))
  assert.deepEqual(JSON.parse(encode(summary)),json(path))
  console.log(summary.tag,summary.requests,'measured',summary.errors,'errors',summary.coldLoads,'Chrome loads',summary.busy)
  console.table(summary.rows.filter(x=>x.workload==='ssr').map(r=>({id:r.arm,c:r.clients,rate:r.rate.median,p95:r.full.p95.median,cpu:r.cpu.median,rss:r.rss.median})))
  console.table(summary.cold.filter(x=>x.slug==='index').map(r=>({id:r.id,html:r.html.median,click:r.click.median,nav:r.navigation.median,js:r.jsGzip.median,initial:r.gzip.median})))
}
