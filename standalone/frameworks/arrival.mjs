// Compare latency at identical arrival times. Never stretch the schedule
// when a response is slow. A full socket pool queues work at the client,
// keeping the originally scheduled time on every request.
import assert from 'node:assert/strict'
import {Agent} from 'node:http'
import {join} from 'node:path'
import {readFileSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {request,round,stats,validate} from '../../bench/http.mjs'
import {order} from '../../bench/options.mjs'
import {processCost,spread} from '../../bench/report.mjs'
import {bloodProcesses} from '../../bench/audit.mjs'
import {snapshot,prepareMeter} from '../../bench/system.mjs'
import {stamp,save,path,root,label,json,digest,files,replay,print} from '../vessel/shared.mjs'
import {area} from './setup.mjs'
import {evidence,counters,power,layout,utilization} from './collect.mjs'
import {inventoryVessel,appName} from './vessel.mjs'
import {inventory,peers} from './projects.mjs'
import {runServer} from './server.mjs'
import {identify,verifyProgram,resources} from './trials.mjs'

const arms=['vessel','next','start','node','router-node','blood','pages','router']
const lanes=[
  {id:'even',rate:1000,batch:1,arms},
  {id:'burst',rate:1000,batch:20,arms},
  {id:'busy',rate:8000,batch:1,arms:['vessel','node','blood','start']},
  {id:'high',rate:20000,batch:1,arms:['vessel','node']}
]
const format=['id','due','sent','ttfb','total','status','bytes','reused','uuid','error','admitted']
const settings=mode=>{
  assert(['test','study'].includes(mode))
  const [rounds,count,warmup]=mode==='test'?[1,400,128]:[16,10000,1024]
  return {mode,arms,lanes,rounds,count,warmup,format,capacity:32,path:'/records/blue-hour',deadline:15000}
}
const schedule=(lane,i)=>round(Math.floor(i/lane.batch)*lane.batch*1000/lane.rate)
const uid=id=>id==='pages'?'next':id
const sample=(i,id,lane)=>'samples/'+[i,id,lane].join('-')+'.json.gz'
const sequence=(id,index)=>order(lanes.filter(l=>l.arms.includes(id)),index)

async function offer(s,t,lane,seen,clock){
  const {capacity,deadline,path:route}=t
  const agent=new Agent({keepAlive:true,maxSockets:capacity,maxFreeSockets:capacity})
  const times=Array.from({length:t.count},(_,i)=>schedule(lane,i))
  const row=new Array(t.count),arrivals=new Float64Array(t.count)
  const check=r=>validate(r,{engine:s.engine,slug:'blue-hour',workload:'ssr',seen})
  try{
    await Promise.all(Array.from({length:capacity},async()=>{
      for(let i=0;i<t.warmup/capacity;i++)check(await request(s.port,route,agent,deadline))
    }))
    const start=counters(),before=clock()
    const origin=performance.now()
    let next=0,active=0,done=0,admitted=0,top=0
    const now=()=>performance.now()-origin
    await new Promise((resolve,reject)=>{
      const issue=async(i,queued)=>{
        const r=await request(s.port,route,agent,deadline)
        let token=null,problem=r.error??null
        try{if(!problem)token=check(r)}catch(e){problem=e.message}
        row[i]=[i,times[i],round(r.start-origin),r.ttfb,r.total,r.status??null,r.bytes,Number(r.reused),token,problem,queued]
        active--
        done++
      }
      const send=()=>{
        const here=now()
        while(admitted<t.count&&times[admitted]<=here)arrivals[admitted++]=round(here)
        top=Math.max(top,admitted-done)
        while(active<capacity&&next<admitted){
          active++
          issue(next,arrivals[next]).catch(reject)
          next++
        }
        if(done===t.count)return resolve()
        setImmediate(send)
      }
      send()
    })
    const ms=round(now()),after=clock(),end=counters()
    return {ms,before,after,start,end,cost:processCost({before,after,ms}),busy:utilization(start,end),
      outstanding:top,sent:next,done,row}
  }finally{agent.destroy()}
}
function metrics(data){
  const ok=data.filter(b=>!b[9])
  const stat=fn=>stats(ok.map(fn))
  const end=b=>round(b[2]-b[1]+b[4])
  return {ok:ok.length,errors:data.length-ok.length,
    late:stat(b=>round(b[10]-b[1])),dispatch:stat(b=>round(b[2]-b[1])),
    ttfb:stat(b=>round(b[2]-b[1]+b[3])),response:stat(b=>b[4]),completion:stat(end),
    over1:ok.filter(b=>end(b)>1).length,over5:ok.filter(b=>end(b)>5).length,
    over20:ok.filter(b=>end(b)>20).length,reused:ok.filter(b=>b[7]).length}
}

function parents(r){
  const get=tag=>{
    const f=join(evidence(tag),'run.json')
    const result=json(f)
    assert(result.passed&&result.ended<r.started)
    assert.equal(result.pack,'local')
    assert.equal(r.source[path(f)],digest(f))
    assert.deepEqual(result.machine.sdk,r.machine.sdk)
    assert.equal(result.machine.client,r.machine.client)
    return result
  }
  const a=get(r.build),p=get(r.pages)
  assert.equal(a.inventory.vessel.sha256,p.executable.sha256)
  assert.equal(a.input.vessel.archive,p.apps.vessel.archive)
  return {...a.inventory,pages:p.next}
}
async function measure(tag,mode,build,pages){
  const {data:r,base,out,save:record}=resources(tag,settings(mode),import.meta.filename)
  const t=r.test
  try{
    r.build=label(build)
    r.pages=label(pages)
    for(const tag of [r.build,r.pages]){
      const f=join(evidence(tag),'run.json')
      r.source[path(f)]=digest(f)
    }
    const apps=layout(join(area,r.build))
    apps.blood={...apps.node,id:'blood'}
    apps.pages=layout(join(area,r.pages)).next
    const inventoryNow=()=>({vessel:inventoryVessel(apps.node.dir),...Object.fromEntries(peers.map(id=>[id,inventory(apps[id].dir,id)])),
      pages:inventory(apps.pages.dir,'next')})
    r.inventory=inventoryNow()
    r.original=r.inventory.vessel.sha256
    r.pack='local'
    assert.deepEqual(r.inventory,parents(r))
    const meter=join(base,'meter')
    r.machine.meter=prepareMeter(meter)
    const seen=new Set()
    record()
    for(let i=0;i<t.rounds;i++){
      r.power.push({at:stamp(),source:power()})
      for(const id of order(arms,i)){
        await runServer(apps[id],async s=>{
          const clock=()=>snapshot(s.pid,meter)
          r.processes.push({i,id,pid:s.pid,port:s.port,argv:s.argv,roles:identify(s,meter),ready:s.readyMs})
          for(const lane of sequence(id,i)){
            const unique=new Set()
            const {row,...details}=await offer(s,t,lane,unique,clock)
            for(const token of unique){
              assert(!seen.has(token),'Duplicate serial across blocks')
              seen.add(token)
            }
            const results=metrics(row)
            const file=sample(i,id,lane.id)
            const sha=digest(save(join(out,file),gzipSync(JSON.stringify(row),{level:1})))
            r.http.push({i,id,profile:lane.id,file,sha,results,...details})
            record()
            console.log(i+1,id,lane.id,'p95',results.completion?.p95,'p99',results.completion?.p99,
              'driver p95',results.late?.p95,'ms',results.errors,'errors')
            assert.equal(results.errors,0)
          }
        })
      }
    }
    assert.equal(seen.size,r.http.length*(t.warmup+t.count))
    assert.deepEqual(r.inventory,inventoryNow())
    r.passed=true
  }catch(e){
    r.failure=e.stack.replaceAll(root,'<root>').slice(0,2300)
    throw e
  }finally{r.ended=stamp();record()}
}

function checkRows(b,lane,dir,test,seen){
  const f=join(dir,b.file)
  assert.equal(digest(f),b.sha)
  const bytes=readFileSync(f)
  const rows=JSON.parse(gunzipSync(bytes))
  assert.equal(rows.length,test.count)
  assert.equal(b.done,test.count)
  assert.equal(b.sent,test.count)
  assert(b.ms>0)
  let last=-1,lastAdmitted=-1
  for(const [i,a] of rows.entries()){
    const [idx,due,sent,ttfb,elapsed,status,length,reuse,uuid,error,admitted]=a
    assert.equal(a.length,format.length)
    assert.equal(idx,i)
    assert.equal(due,schedule(lane,i))
    assert(due<=admitted&&admitted<=sent&&sent>=last&&admitted>=lastAdmitted)
    assert(ttfb>0&&ttfb<=elapsed&&elapsed+sent<b.ms+.001)
    assert.equal(status,200)
    assert(length>500&&length<1e6)
    assert(reuse===0||reuse===1)
    assert.equal(error,null)
    assert.match(uuid,/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/)
    assert(!seen.has(uuid),'Repeated request ID')
    seen.add(uuid)
    last=sent
    lastAdmitted=admitted
  }
  assert.deepEqual(metrics(rows),b.results)
  assert.equal(b.results.errors,0)
  assert.equal(b.results.ok,test.count)
  assert(b.outstanding>=lane.batch&&b.outstanding<=test.count)
  assert.deepEqual(b.cost,processCost(b))
  assert(b.cost.stable&&b.cost.cpuMs>0&&b.cost.rssMiB>0)
  assert.equal(b.busy,utilization(b.start,b.end))
  assert(b.busy>=0&&b.busy<=100)
}
export function audit(tag){
  const dir=evidence(tag),file=join(dir,'run.json'),r=json(file)
  assert(r.passed&&r.tag===tag&&r.ended>r.started)
  const t=settings(r.test.mode)
  assert.deepEqual(r.test,t)
  assert.deepEqual(r.inventory,parents(r))
  assert.equal(r.pack,'local')
  assert.equal(r.original,r.inventory.vessel.sha256)
  replay(r.source)
  const seen=new Set()
  let latest=r.started,p=0,k=0
  assert.equal(r.power.length,t.rounds)
  for(let i=0;i<t.rounds;i++){
    assert(r.power[i].at>=latest)
    latest=r.power[i].at
    for(const id of order(t.arms,i)){
      const proc=r.processes[p++]
      assert.equal(proc.i,i)
      assert.equal(proc.id,id)
      assert(proc.ready>0&&proc.pid>0&&proc.port>0)
      verifyProgram({id:uid(id),exe:appName},proc.argv,proc.port)
      const ids=[...new Set(Object.values(proc.roles))].sort()
      assert.equal(proc.pid,proc.roles.main??proc.roles.supervisor)
      assert.equal(ids.length,id==='blood'?bloodProcesses(proc.roles):1)
      assert(proc.roles.listener>0)
      for(const lane of sequence(id,i)){
        const b=r.http[k++]
        assert.deepEqual([b.id,b.i,b.profile,b.file],[id,i,lane.id,sample(i,id,lane.id)])
        assert(b.start.at>=latest&&b.end.at>b.start.at)
        latest=b.end.at
        for(const snap of [b.before,b.after])assert.deepEqual(snap.processes.map(a=>a[0]).sort(),ids)
        checkRows(b,lane,dir,t,seen)
      }
    }
  }
  assert(latest<=r.ended)
  assert.equal(p,r.processes.length)
  assert.equal(k,r.http.length)
  assert.equal(seen.size,k*t.count)
  assert.deepEqual(files(join(dir,'samples')),r.http.map(b=>b.file.slice(8)).sort())
  const rows=t.lanes.flatMap(lane=>lane.arms.map(id=>{
    const blocks=r.http.filter(b=>b.id===id&&b.profile===lane.id)
    const control=r.http.filter(b=>b.id==='vessel'&&b.profile===lane.id)
    assert.equal(blocks.length,t.rounds)
    const st=f=>spread(blocks.map(f))
    const quantiles=key=>Object.fromEntries(['p50','p95','p99','max'].map(q=>[q,st(b=>b.results[key][q])]))
    const total=key=>blocks.reduce((n,b)=>n+b.results[key],0)
    const vs=q=>blocks.filter((b,i)=>{
      assert.equal(b.i,control[i].i)
      return b.results.completion[q]>control[i].results.completion[q]
    }).length
    return {id,profile:lane.id,rate:lane.rate,batch:lane.batch,rounds:t.rounds,requests:total('ok'),errors:total('errors'),
      over1:total('over1'),over5:total('over5'),over20:total('over20'),reused:total('reused'),
      driver:quantiles('late'),dispatch:quantiles('dispatch'),ttfb:quantiles('ttfb'),
      response:quantiles('response'),completion:quantiles('completion'),vesselP95Wins:vs('p95'),vesselP99Wins:vs('p99'),
      cpu:st(b=>round(b.cost.cpuMs*1000/t.count)),rss:st(b=>b.cost.rssMiB),backlog:st(b=>b.outstanding)}
  }))
  return {tag,run:digest(file),started:r.started,ended:r.ended,build:r.build,pages:r.pages,test:t,machine:r.machine,
    inventory:r.inventory,blocks:k,requests:seen.size,errors:0,rows,busy:spread(r.http.map(b=>b.busy)),
    power:[...new Set(r.power.map(x=>x.source))]}
}
if(process.argv[1]===import.meta.filename){
  const [tag,mode,build,pages]=process.argv.slice(2)
  if(!['--check','--score'].includes(mode))await measure(tag,mode,build,pages)
  const report=audit(tag)
  const f=join(evidence(tag),'summary.json')
  if(mode!=='--check')save(f,print(report))
  assert.deepEqual(json(f),report)
  console.log(report.tag,report.requests,'fresh pages',report.busy)
  console.table(report.rows.map(r=>({id:r.id,mode:r.profile,late:r.driver.p95.median,p50:r.completion.p50.median,
    p95:r.completion.p95.median,p99:r.completion.p99.median,over5:r.over5,errors:r.errors})))
}
