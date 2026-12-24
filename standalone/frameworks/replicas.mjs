// Match four JS workers against four JS server processes. Round-robin
// assignment of the *clients* is explicit. There is no load balancer and
// every configuration gets four independent clients with eight sockets.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {gzipSync,gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import {order} from '../../bench/options.mjs'
import {snapshot,prepareMeter} from '../../bench/system.mjs'
import {round} from '../../bench/http.mjs'
import {processCost,spread} from '../../bench/report.mjs'
import {checkSamples} from '../../bench/audit.mjs'
import {rates,throughput} from '../bench/compare.mjs'
import {failures} from '../bench/trials.mjs'
import {root,stamp,hash,digest,json,label,save,text,replace,path,files,replay} from '../vessel/shared.mjs'
import {area} from './setup.mjs'
import {evidence,counters,utilization,power,layout} from './collect.mjs'
import {paired} from './replay.mjs'
import {inventoryVessel,appName} from './vessel.mjs'
import {inventory,peers} from './projects.mjs'
import {protocol,runServer} from './server.mjs'
import {resources,identify,verifyProgram,report} from './trials.mjs'

const teams={
  vessel:['vessel',1],node:['node',1],four:['four',1],
  'vessel-group':['vessel',4],'node-group':['node',4],'next-group':['next',4],
  'router-group':['router-node',4],'start-group':['start',4]
}
const sample=(i,id,w)=>'samples/'+[i,id,w].join('-')+'.json.gz'
function settings(mode){
  assert(['test','screen','study'].includes(mode))
  const [rounds,samples,warmup,idleMs]={
    test:[1,4096,1024,150],screen:[4,10000,2048,300],study:[16,40000,4096,650]
  }[mode]
  return {mode,rounds,samples,warmup,idleMs,pages:100,drivers:4,arms:Object.keys(teams),
    lanes:[['ssr',32],['json',32]],coldRounds:0}
}
// Preserve the already archived barrier, parser, validation, timers and
// clock offsets. Extend only the mapping between driver and listener.
function code(){
  const f=join(import.meta.dirname,'clients.mjs')
  const driver=replace(text(f),'const settings={...options,concurrency:',
    'const settings={...options,port:options.port[i],concurrency:')
  return replace(driver,'lanes.push({driver,start,','lanes.push({driver,port:options.port[driver],start,')
}
const sum=(processes,i)=>processes.reduce((n,p)=>n+p[i],0)
const combine=processes=>({processes,cpuMs:round(sum(processes,1)),rssMiB:round(sum(processes,2)/1048576),fds:sum(processes,3)})
const portMap=(list,n)=>Array.from({length:n},(_,i)=>list[i%list.length].port)
async function servers(app,count,fn,live=[]){
  if(live.length===count)return fn(live)
  return runServer(app,s=>servers(app,count,fn,[...live,s]))
}
const identities=apps=>({vessel:inventoryVessel(apps.node.dir),...Object.fromEntries(peers.map(id=>[id,inventory(apps[id].dir,id)]))})
async function measure(tag,mode,source){
  const {data:r,base,out,save:commit}=resources(tag,settings(mode),import.meta.filename)
  const {test}=r
  try{
    r.build=label(source)
    const src=join(evidence(source),'run.json')
    const previous=json(src)
    assert(previous.passed&&previous.test.pages===100&&previous.ended<r.started)
    r.original=previous.inventory.vessel.sha256
    r.pack=previous.pack
    r.source[path(src)]=digest(src)
    r.source[path(join(import.meta.dirname,'replay.mjs'))]=digest(join(import.meta.dirname,'replay.mjs'))
    const apps=layout(join(area,source))
    apps.four={...apps.vessel,id:'four',workers:4}
    r.inventory=identities(apps)
    assert.deepEqual(r.inventory,previous.inventory)
    const client=save(join(root,'.work','vessel-clients-'+label(tag),'clients.mjs'),code())
    r.driver=digest(client)
    const {concurrent}=await import(pathToFileURL(client))
    const meter=join(base,'meter')
    r.machine.meter=prepareMeter(meter)
    const seen=new Set()
    commit()
    for(let index=0;index<test.rounds;index++){
      r.power.push({at:stamp(),source:power()})
      for(const id of order(test.arms,index)){
        const [version,size]=teams[id]
        await servers(apps[version],size,async list=>{
          const read=()=>combine(list.flatMap(s=>snapshot(s.pid,meter).processes))
          const members=list.map(s=>({pid:s.pid,roles:identify(s,meter),port:s.port,ready:s.readyMs,argv:s.argv}))
          const startup=read()
          const ports=portMap(list,test.drivers)
          assert.equal(new Set(ports).size,size)
          const before=read(),t=performance.now()
          await delay(test.idleMs)
          const ms=round(performance.now()-t),after=read()
          r.processes.push({index,id,members,startup,ports,idle:{before,after,ms,cost:processCost({before,after,ms})}})
          for(const [workload,concurrency] of order(test.lanes,index)){
            const start=counters()
            const result=await concurrent({snapshot:read,port:ports,engine:protocol(version),seen,
              workload,concurrency,count:test.samples,warmup:test.warmup,timeout:15000,threads:test.drivers})
            const end=counters(),file=sample(index,id,workload),{samples,...summary}=result
            const compressed=gzipSync(JSON.stringify(samples),{level:1})
            save(join(out,file),compressed)
            const item={...summary,file,index,id,start,end,...failures(samples),busy:utilization(start,end),
              cost:processCost(result),sha256:hash(compressed)}
            r.http.push(item)
            console.log(index+1,id,workload,Math.round(result.okPerSecond),result.failed,'errors',
              round(result.complete.p95),'ms p95',Math.round(item.busy)+'% busy')
            commit()
            assert.equal(result.failed,0,result.errors.join(', '))
          }
        })
      }
    }
    assert.deepEqual(identities(apps),previous.inventory,'Compiled code changed during the run')
    r.passed=true
  }catch(e){
    r.failure=e.stack.replaceAll(root,'<root>').slice(0,2600)
    throw e
  }finally{r.ended=stamp();commit()}
}

function verifyState(s,pids){
  assert.deepEqual(s.processes.map(p=>p[0]),pids)
  assert.deepEqual(s,combine(s.processes))
  assert(s.rssMiB>0&&s.fds>0&&s.cpuMs>=0)
}
function drivers(b,s,t,out){
  const data=JSON.parse(gunzipSync(readFileSync(join(out,b.file))))
  assert.equal(data.length,t.samples)
  assert.equal(b.lanes.length,t.drivers)
  assert.deepEqual(b.columns.slice(-2),['driver','localIndex'])
  let total=0
  for(const [i,x] of b.lanes.entries()){
    assert.deepEqual([x.driver,x.port,x.count,x.clients,x.failures],[i,s.ports[i],t.samples/t.drivers,32/t.drivers,0])
    assert(x.start>=0&&x.end>x.start&&x.end<=b.ms+.001&&x.duration>0&&x.duration<=x.end-x.start+.001)
    const lane=data.filter(row=>row[11]===i)
    total+=lane.length
    assert.equal(lane.length,x.count)
    assert.equal(lane.filter(row=>row[7]).length,x.reused)
    for(const [j,v] of lane.entries()){
      assert.equal(v[12],t.warmup/t.drivers+j)
      assert(v[1]>=x.start&&v[1]+v[4]<=x.end+.001)
    }
  }
  assert.equal(total,data.length)
}
export function audit(tag){
  const out=evidence(tag),file=join(out,'run.json'),r=json(file)
  assert(r.passed&&r.tag===tag&&r.ended>r.started)
  const t=settings(r.test.mode)
  assert.deepEqual(r.test,t)
  const prod=join(evidence(r.build),'run.json')
  assert.equal(digest(prod),r.source[path(prod)])
  const base=json(prod)
  assert(base.passed&&base.ended<r.started)
  assert.equal(base.pack,r.pack)
  assert.equal(base.inventory.vessel.sha256,r.original)
  assert.deepEqual(r.inventory,base.inventory)
  assert.equal(r.driver,hash(code()))
  replay(r.source)
  const seen=new Set()
  let last=r.started,proc=0,block=0
  for(let i=0;i<t.rounds;i++){
    assert(r.power[i].at>=last)
    for(const id of order(t.arms,i)){
      const [version,size]=teams[id],s=r.processes[proc++]
      assert.deepEqual([s.id,s.index,s.members.length],[id,i,size])
      const pids=s.members.map(m=>m.pid)
      assert.equal(new Set(pids).size,size)
      assert.deepEqual(s.ports,portMap(s.members,t.drivers))
      assert.equal(new Set(s.ports).size,size)
      for(const m of s.members){
        assert(m.ready>0&&m.roles.listener===m.pid&&m.roles.main===m.pid)
        verifyProgram({id:version,exe:appName,workers:version==='four'?4:undefined},m.argv,m.port)
      }
      for(const state of [s.startup,s.idle.before,s.idle.after])verifyState(state,pids)
      assert.deepEqual(processCost(s.idle),s.idle.cost)
      assert(s.idle.cost.stable&&s.idle.ms>=t.idleMs-15)
      for(const [w,n] of order(t.lanes,i)){
        const b=r.http[block++]
        assert.deepEqual([b.id,b.index,b.workload,b.concurrency,b.count,b.warmup,b.engine],
          [id,i,w,n,t.samples,t.warmup,protocol(version)])
        assert(b.start.at>=last&&b.end.at>b.start.at)
        last=b.end.at
        assert.equal(b.busy,utilization(b.start,b.end))
        assert(b.busy>=0&&b.busy<=100)
        assert.equal(b.file,sample(i,id,w))
        assert.equal(b.exampleHeaders['content-encoding']??'identity','identity')
        assert.equal(b.failed+b.disconnects+b.timeouts,0)
        for(const state of [b.before,b.after])verifyState(state,pids)
        checkSamples(b,out,seen)
        drivers(b,s,t,out)
      }
    }
  }
  assert(last<=r.ended)
  assert.equal(proc,r.processes.length)
  assert.equal(block,r.http.length)
  assert.equal(seen.size,block*t.samples)
  assert.deepEqual(files(join(out,'samples')),r.http.map(x=>x.file.slice(8)).sort())
  const raw=rates('comparisons',{http:r.http.map(b=>({...b,engine:b.id}))})
  const controls=Object.fromEntries(t.arms.map(id=>[id,paired(raw,t.arms,t.lanes,id)]))
  const {rows}=throughput(raw)
  return {tag,run:digest(file),started:r.started,ended:r.ended,build:r.build,test:t,machine:r.machine,
    inventory:r.inventory,pack:r.pack,teams,controls,rows,matches:controls.vessel,requests:seen.size,
    blocks:block,errors:0,timeouts:0,disconnects:0,coldLoads:0,verifiedFresh:seen.size,
    busy:spread(r.http.map(b=>b.busy)),power:[...new Set(r.power.map(x=>x.source))]}
}
if(process.argv[1]===import.meta.filename){
  const [tag,mode,source]=process.argv.slice(2)
  if(mode!=='--check'&&mode!=='--score')await measure(tag,mode,source)
  report(audit(tag),mode==='--check')
}
