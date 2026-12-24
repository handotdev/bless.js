// Follow the same workers through enough shop requests to see whether
// growth in a short sample continues. This is a memory test only. The
// instrumented client pauses between blocks to record every response.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {gzipSync,gunzipSync} from 'node:zlib'
import {mkdtempSync,realpathSync,rmSync,readFileSync,existsSync} from 'node:fs'
import {setTimeout as pause} from 'node:timers/promises'
import {prepareMeter,snapshot} from '../../bench/system.mjs'
import {stats,round} from '../../bench/http.mjs'
import {shopStats,shopColumns} from '../bench/shop-traffic.mjs'
import {launch} from '../tests/service.mjs'
import {directory,drivers} from './drivers.mjs'
import {artifacts,evidence,here,label,hash,digest,stamp,print,make,save,json,text,files,recording,replay,root} from './shared.mjs'
const target='darwin-arm64'
const build=import.meta.filename===process.argv[1]?process.argv[5]:undefined
const base=build?join(root,'.work/p0',label(build)):artifacts
const binary=join(base,target,'record-shop')
const folder=tag=>join(build?join(root,'.work/p0'):evidence,'retention',label(tag))
if(build)assert.equal(digest(binary),json(join(base,'apps.json')).apps['record-shop'].outputs[target].sha256)
const sampleName=i=>'blocks/'+String(i+1).padStart(4,'0')+'.json.gz'
const recipe={check:[2,640,1000],short:[16,10240,7000],study:[160,10240,16000],long:[400,10240,20000]}
function plan(mode,workers){
  assert(Object.hasOwn(recipe,mode))
  const [blocks,count,idle]=recipe[mode]
  assert([1,2,4,8].includes(workers))
  return {mode,workers,clients:32,blocks,count,idle}
}
const hosts=build?label(json(join(evidence,'packs',label(build)+'.json')).hosts):'release-01'
const impls=tag=>drivers(tag,hosts)
function rowsCheck(rows,policy){
  const {count,clients}=policy
  assert.equal(rows.length,count)
  assert.equal(count%(20*clients),0)
  const slice=count/clients
  for(let i=0;i<count;i++){
    const row=rows[i]
    assert.equal(row.length,shopColumns.length)
    const [t,kind,status,a,b,c,size,cache,reused]=row
    assert.equal(status,200)
    assert(Number.isFinite(t)&&t>=0&&Number.isFinite(c)&&a>=0&&b>=a&&c>=b)
    assert(Number.isSafeInteger(size)&&size>0)
    assert.equal(typeof reused,'boolean')
    if(i%slice)assert(t+.001>=rows[i-1][0]+rows[i-1][5])
    if(i%slice>=20)assert.equal(kind,rows[i-20][1])
    if(['saved','saved-nav'].includes(kind))assert.equal(cache,'fresh')
    if(['signed-detail','search'].includes(kind))assert.equal(cache,'bypass')
    if(['catalog','catalog-nav','detail','detail-nav'].includes(kind))assert(['miss','hit','coalesced'].includes(cache))
  }
  const s=shopStats(rows)
  assert.equal(s.counts.pick,count/10)
  assert.equal(Object.keys(s.counts).length,12)
  return s
}
async function issue(clients,p){
  const base=performance.now()
  const grouped=await Promise.all(Array.from({length:p.clients},async(_,i)=>{
    const rows=[]
    for(let j=0;j<p.count/p.clients;j++)rows.push(await clients.step(i,base))
    return rows
  }))
  return grouped.flat()
}
async function run(tag,mode,workers){
  const policy=plan(mode,workers),{clients:lanes,count,blocks,idle}=policy
  const dir=make(folder(tag))
  const {log,source}=recording()
  for(const f of [import.meta.filename,join(here,'shared.mjs'),'bench/system.mjs','bench/meter.c',
    'bench/http.mjs','standalone/tests/service.mjs','standalone/bench/shop-traffic.mjs',binary])log(f)
  const r={tag,target,policy,node:process.version,started:stamp(),sha256:digest(binary),source,columns:shopColumns,
    files:drivers(tag,hosts,true),samples:[],passed:false}
  const work=realpathSync(mkdtempSync(join(tmpdir(),'vessel-memory-')))
  const meter=join(work,'meter'),dbFile=join(work,'data.sqlite'),metrics=join(work,'vm.jsonl')
  const env={VESSEL_SHOP_DB:dbFile}
  let service,clients
  try{
    const {shopClients}=await import(pathToFileURL(join(directory(tag),'shop-traffic.mjs')))
    r.meter=prepareMeter(meter)
    service=await launch(binary,{cwd:work,env:{...env,VESSEL_METRICS_FILE:metrics},workers})
    const base=performance.now()
    function sample(){
      const state=snapshot(service.pid,meter)
      assert.equal(state.processes.length,1)
      return {ms:round(performance.now()-base),...state}
    }
    r.startup=sample()
    clients=shopClients(service.port,'standalone',lanes)
    await clients.init()
    await clients.verify()
    r.initial=sample()
    for(let index=0;index<blocks;index++){
      const rows=await issue(clients,policy),after=sample()
      const summary=rowsCheck(rows,policy)
      const zipped=gzipSync(JSON.stringify(rows),{level:1})
      const name=sampleName(index)
      save(join(dir,name),zipped)
      r.samples.push({index,name,sha256:hash(zipped),summary,after})
      if(!index||(index+1)%4===0)console.log(index+1,'/',blocks,(index+1)*count,'requests',after.rssMiB,'MiB',after.fds,'descriptors')
    }
    await clients.verify()
    const users=clients.users
    assert.equal(users.length,lanes)
    r.loaded=sample()
    await pause(idle)
    r.idle=sample()
    clients.close()
    clients=null
    await pause(350)
    r.drained=sample()
    await service.stop()
    service=null
    const data=text(metrics).trim().split('\n').map(line=>JSON.parse(line))
    r.metrics=digest(save(join(dir,'vm.json.gz'),gzipSync(JSON.stringify(data))))
    service=await launch(binary,{env,cwd:work,workers})
    clients=shopClients(service.port,'standalone',lanes)
    clients.users.push(...users)
    await clients.verify()
    clients.close()
    clients=null
    await service.stop()
    service=null
    const {DatabaseSync}=await import('node:sqlite')
    const db=new DatabaseSync(dbFile,{readOnly:true})
    try{
      assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
      assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
      const list=db.prepare('SELECT slug FROM picks WHERE session=? ORDER BY rowid DESC')
      for(const user of users)assert.deepEqual(list.all(user.cookie.slice(7)).map(row=>row.slug),user.picks)
      r.restart={integrity:'ok',foreignKeys:'ok',sessions:lanes,guest:true,picks:users.reduce((n,u)=>n+u.picks.length,0)}
    }finally{db.close()}
    r.passed=true
  }catch(error){
    r.problem=String(error.stack).replaceAll(work,'<tmp>').slice(-3500)
    throw error
  }finally{
    clients?.close()
    if(service)await service.stop().catch(()=>{})
    if(!r.passed&&existsSync(metrics))save(join(dir,'failed.jsonl.gz'),gzipSync(readFileSync(metrics)))
    rmSync(work,{recursive:true,force:true})
    r.ended=stamp()
    save(join(dir,'run.json'),print(r))
  }
}
const mib=n=>round(n/1048576)
function trend(ns){
  const at=Math.floor(ns.length/4)
  const quartiles=Array.from({length:4},(_,i)=>stats(ns.slice(at*i,i===3?undefined:at*(i+1))).p50)
  const peak=Math.max(...ns)
  let drop=0,high=0
  for(const x of ns){high=Math.max(high,x);drop=Math.max(drop,high-x)}
  return {quartiles,peak,final:ns.at(-1),largestDrop:round(drop)}
}
export function audit(tag){
  const dir=folder(tag),path=join(dir,'run.json'),r=json(path)
  assert(r.tag===tag&&r.passed&&r.ended>r.started)
  assert.equal(r.target,target)
  assert.equal(r.sha256,digest(binary))
  assert.deepEqual(r.files,impls(tag))
  assert.deepEqual(r.columns,shopColumns)
  replay(r.source)
  const {workers,clients,count,blocks,idle,mode}=r.policy
  assert.deepEqual(r.policy,plan(mode,workers))
  assert.equal(blocks,r.samples.length)
  assert.deepEqual(files(join(dir,'blocks')),r.samples.map((q,i)=>sampleName(i).slice(7)))
  let ms=r.initial.ms
  const read=(file,sha)=>{
    const packet=readFileSync(join(dir,file))
    assert.equal(hash(packet),sha)
    return JSON.parse(gunzipSync(packet))
  }
  for(const [i,b] of r.samples.entries()){
    assert.equal(b.index,i)
    assert.equal(b.name,sampleName(i))
    const records=read(b.name,b.sha256)
    assert.deepEqual(rowsCheck(records,r.policy),b.summary)
    assert(b.after.ms>ms)
    ms=b.after.ms
  }
  assert(r.idle.ms-r.loaded.ms>=idle-10)
  for(const state of [r.startup,r.initial,...r.samples.map(s=>s.after),r.loaded,r.idle,r.drained]){
    assert.equal(state.processes.length,1)
    assert.equal(state.processes[0][0],r.startup.processes[0][0])
    assert(state.rssMiB>0&&state.fds>0)
  }
  const vm=read('vm.json.gz',r.metrics)
  const heaps=Array.from({length:workers},(_,worker)=>{
    const history=vm.filter(v=>v.worker===worker)
    assert(history.length>=2)
    const final=history.at(-1)
    for(const f of ['active','queue','timers','fetches','errors','aborted'])assert.equal(final[f],0)
    assert(final.served>0)
    return {worker,samples:history.length,served:final.served,heap:mode==='check'||history.length<4?stats(history.map(x=>mib(x.heap))):
      trend(history.map(x=>mib(x.heap))),queue:final.queuePeak}
  })
  assert.equal(heaps.length,r.policy.workers)
  assert.deepEqual(r.restart,{integrity:'ok',foreignKeys:'ok',sessions:clients,guest:true,picks:clients})
  const rss=r.samples.map(b=>b.after.rssMiB)
  const fds=stats(r.samples.map(b=>b.after.fds))
  return {tag,policy:r.policy,run:digest(path),binary:r.sha256,requests:count*blocks,writes:count*blocks/10,
    rss:rss.length<4?stats(rss):trend(rss),fds,afterIdle:r.idle.rssMiB,drained:r.drained.rssMiB,heaps,restart:r.restart}
}
if(import.meta.filename===process.argv[1]){
  const [tag,mode,workers]=process.argv.slice(2)
  if(mode!=='--check')await run(tag,mode,Number(workers))
  const score=audit(tag)
  const f=join(folder(tag),'summary.json')
  if(mode!=='--check')save(f,print(score))
  assert.deepEqual(json(f),score)
  console.log('Verified',tag,score.requests,'mixed responses and',score.writes,'writes',score.rss)
}
