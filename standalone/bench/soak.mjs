// A correctness and resource endurance run, separate from saturation trials.
// Low-rate sequential traffic alternates with bursts and deliberate failures.
// Any wrong body, timeout, unexpected disconnect or wrong session fails the run.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {once} from 'node:events'
import {basename,join,resolve} from 'node:path'
import {createConnection} from 'node:net'
import {copyFileSync,chmodSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir,loadavg} from 'node:os'
import {parseArgs} from 'node:util'
import {setTimeout as wait} from 'node:timers/promises'
import {gzipSync} from 'node:zlib'
import {prepareMeter,sha,snapshot} from '../../bench/system.mjs'
import {round,stats} from '../../bench/http.mjs'
import {launch} from '../tests/service.mjs'
import {shopClients,shopColumns,shopStats} from './shop-traffic.mjs'

const lanes=32
const clock=()=>performance.now()
const archive=(path,value)=>{
  const data=gzipSync(JSON.stringify(value))
  writeFileSync(path,data,{flag:'wx'})
  return {path:basename(path),sha256:createHash('sha256').update(data).digest('hex'),bytes:data.length}
}

async function read(origin,path,status=200,options={}) {
  const r=await fetch(origin+path,{signal:AbortSignal.timeout(8000),redirect:'manual',...options})
  assert.equal(r.status,status,path+' returned '+r.status)
  assert.equal(r.headers.get('x-bless-engine'),'standalone')
  return r.text()
}

async function probes(origin,cycle) {
  const port=Number(new URL(origin).port)
  const interrupted=new AbortController()
  const slow=read(origin,'/slow')
  const cancelled=assert.rejects(read(origin,'/slow',200,{signal:interrupted.signal}),{name:'AbortError'})
  const client=createConnection(port,'127.0.0.1')
  client.setTimeout(7000,()=>client.destroy(Error('Slow reader timeout')))
  client.pause()
  client.write('GET /sleeves/blue-hour.svg HTTP/1.1\r\nHost: 127.0.0.1:'+port+'\r\nConnection: close\r\n\r\n')
  // Deliberately withhold reads while checking that fast paths still work.
  const paused=(async()=>{
    await once(client,'readable')
    await wait(350)
    const chunks=[]
    for await(const data of client)chunks.push(data)
    const bytes=Buffer.concat(chunks)
    const breakAt=bytes.indexOf('\r\n\r\n')
    assert(bytes.toString('ascii',0,breakAt).startsWith('HTTP/1.1 200'))
    const svg=readFileSync(join(import.meta.dirname,'../../examples/shop/public/sleeves/blue-hour.svg'))
    assert(bytes.subarray(breakAt+4).equals(svg))
  })()
  const exercise=(async()=>{
    await wait(90)
    interrupted.abort()
    assert.match(await read(origin,'/records/melt-index'),/Melt Index/)
    await read(origin,'/records/absent',404)
    await read(origin,'/api/records',400,{method:'POST',body:'{}',headers:{'content-type':'application/json'}})
    const html=await read(origin,'/broken',500)
    assert(!html.includes('Deliberate shop'))
    assert.match(await read(origin,'/broken?retry=1'),/Back on the air/)
  })()
  await Promise.all([exercise,cancelled,paused,slow.then(body=>assert.match(body,/Slow pressing/))])
  const title='Orbital Ω '+cycle
  const before=await read(origin,'/records/orbital')
  assert(!before.includes(title+'</'))
  const headers={accept:'application/vnd.bless+json'}
  const edit=JSON.parse(await read(origin,'/api/fixture',200,{method:'POST',
    body:JSON.stringify({slug:'orbital',title}),headers:{'content-type':'application/json'}}))
  assert.equal(edit.title,title)
  const [album,list]=await Promise.all(['/records/orbital','/'].map(path=>read(origin,path,200,{headers}).then(s=>JSON.parse(s).data)))
  assert.equal(album.title,title)
  assert.equal(list.records.find(r=>r.slug==='orbital').title,title)
  return {cycle,expected:[400,404,500],cancelled:1,delayed:1,paused:1,recovered:1,invalidations:1}
}

export async function mixedRun({origin,seconds,sample,output,workers,target,digest}) {
  assert(Number.isSafeInteger(seconds) && seconds>=6 && seconds<=86400)
  assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/)
  assert(!existsSync(output),'Use a new output file')
  mkdirSync(resolve(output,'..'),{recursive:true})
  const task={started:new Date(),target,workers,seconds,sha256:digest,lanes,columns:shopColumns,
    driverNode:process.version,driverStalls:[],maxDriverSlipMs:0,
    controller:sha(import.meta.filename),traffic:sha(join(import.meta.dirname,'shop-traffic.mjs')),
    process:[],windows:[],probes:[],errors:0,timeouts:0,passed:false}
  const save=()=>writeFileSync(output,JSON.stringify(task,null,2)+'\n')
  const clients=shopClients(Number(new URL(origin).port),'standalone',lanes)
  const rows=[]
  // Bound the cost of diagnostics. Retain timing of long stalls in the
  // client separately from the request clock and target CPU observations.
  let lastTick=clock()
  const heartbeat=setInterval(()=>{
    const now=clock(), slip=round(now-lastTick-100)
    lastTick=now
    task.maxDriverSlipMs=Math.max(task.maxDriverSlipMs,slip)
    if(slip>=250 && task.driverStalls.length<128)task.driverStalls.push({at:new Date(),ms:slip})
  },100)
  const gather=async(base)=>{
    const began=clock()
    const state=await sample()
    const finished=clock()
    assert(state.rssMiB>0 && state.fds>0 && Number.isFinite(state.cpuMs))
    task.process.push({time:new Date(),elapsedMs:round(finished-base),observerMs:round(finished-began),load:loadavg(),...state})
  }
  save()
  try {
    await clients.init()
    await clients.verify()
    const base=clock()
    const end=base+seconds*1000
    let nextSample=0, nextProbe=0, nextBurst=0, last=0, wave=0, lane=0, pending, reading
    const interval=seconds<120?3000:30000
    while(clock()<end) {
      const now=clock()
      if (now>=nextSample) {
        if (last!==rows.length) {
          task.windows.push(shopStats(rows.slice(last)))
          last=rows.length
        }
        // The Linux observer runs in a separate container. Starting it
        // can take seconds. Continue issuing requests while it samples.
        if(reading)await reading
        const issued=rows.length
        reading=gather(base).then(()=>{
          save()
          console.log(target,'workers',workers,Math.floor((now-base)/1000)+'s',issued,'requests',
            task.process.at(-1).rssMiB+' MiB',task.process.at(-1).fds,'descriptors')
        })
        reading.catch(()=>{})
        nextSample=now+interval
      }
      if (now>=nextProbe) {
        if(pending)await pending
        pending=probes(origin,task.probes.length+1).then(result=>task.probes.push(result))
        pending.catch(()=>{})
        nextProbe=now+(seconds<120?5000:30000)
      }
      const n=now>=nextBurst ? lanes : wave++%5===0 ? 4 : 1
      if(n===lanes) nextBurst=now+5000
      const batch=await Promise.all(Array.from({length:n},()=>clients.step(lane++%lanes,base)))
      rows.push(...batch)
      await wait(Math.max(0,40-(clock()-now)))
    }
    task.elapsedMs=round(clock()-base)
    assert(task.elapsedMs>=seconds*1000-1)
    if(reading)await reading
    if(pending)await pending
    task.windows.push(shopStats(rows.slice(last)))
    task.summary=shopStats(rows)
    await clients.verify()
    clients.close()
    await wait(300)
    await gather(base)
    assert(task.probes.length>0 && rows.length>=seconds*5)
    const eventTimes=rows.map(r=>r[0]).sort((a,b)=>a-b)
    task.maxRequestGapMs=round(eventTimes.reduce((m,v,i)=>Math.max(m,v-(eventTimes[i-1]??0)),0))
    assert(task.maxRequestGapMs<5000,'Extended interruption in mixed traffic')
    task.trafficPassed=true
    // Cookie values are handed only to the in-memory restart verifier.
    return {task,users:clients.users,save,output}
  } catch(error) {
    task.errors++
    if(/deadline|timeout/i.test(error.message))task.timeouts++
    task.error=error.message.slice(0,160)
    task.failedAt=new Date()
    throw error
  } finally {
    clearInterval(heartbeat)
    clients.close()
    task.samples=archive(output+'.rows.gz',rows)
    save()
  }
}

export async function verifyRestart(origin,run) {
  const clients=shopClients(Number(new URL(origin).port),'standalone',lanes)
  try {
    clients.users.push(...run.users)
    await clients.verify()
    const data=await read(origin,'/records/orbital',200,{headers:{accept:'application/vnd.bless+json'}})
    assert.equal(JSON.parse(data).data.title,'Orbital Ω '+run.task.probes.length)
    run.task.restart={sessions:run.users.length,guest:true,latestTitle:true}
  } finally { clients.close() }
}

export async function completeSoak(run,metrics,database) {
  const {task,users,output,save}=run
  assert(task.trafficPassed && task.restart)
  const data=readFileSync(metrics,'utf8').trim().split('\n').map(s=>JSON.parse(s))
  task.metrics=archive(output+'.vm.gz',data)
  const samples=[]
  for(let i=0;i<task.workers;i++) {
    const rows=data.filter(r=>r.worker===i)
    assert(rows.length>=Math.max(2,Math.floor(task.seconds/5)-3),'Missing worker measurements')
    const end=rows.at(-1)
    for(const field of ['active','queue','fetches','timers','errors'])assert.equal(end[field],0,'Unexpected final '+field)
    const values=key=>stats(rows.map(r=>r[key]))
    assert(rows.every(row=>row.queuePeak>=row.queue && [0,1].includes(row.stopPending)))
    samples.push({worker:i,last:end,heap:values('heap'),allocated:values('allocated'),queue:values('queue'),queuePeak:values('queuePeak'),active:values('active')})
  }
  task.vm=samples
  const total=field=>samples.reduce((n,s)=>n+s.last[field],0)
  task.totals={served:total('served'),aborted:total('aborted'),errors:total('errors')}
  assert(task.totals.aborted>=task.probes.length && !task.totals.errors)
  const {DatabaseSync}=await import('node:sqlite')
  const db=new DatabaseSync(database,{readOnly:true})
  try {
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
    const list=db.prepare('SELECT slug FROM picks WHERE session=? ORDER BY rowid DESC')
    for(const user of users)assert.deepEqual(list.all(user.cookie.slice(7)).map(r=>r.slug),user.picks)
    task.sqlite={integrity:'ok',foreignKeys:'ok',verifiedSessions:users.length,picks:users.reduce((n,u)=>n+u.picks.length,0)}
  } finally { db.close() }
  task.finished=new Date()
  task.passed=true
  save()
  console.log('Verified',task.target,task.summary.count,'ordinary requests and',task.probes.length,'fault cycles')
}

async function local() {
  const {values:o}=parseArgs({options:{binary:{type:'string'},out:{type:'string'},
    seconds:{type:'string',default:'1800'},workers:{type:'string',default:'1'}}})
  const work=mkdtempSync(join(tmpdir(),'bless-durability-'))
  const app=join(work,'read-only'),data=join(work,'data')
  const binary=join(app,'moved Ω'),meter=join(work,'meter')
  const metrics=join(data,'vm.jsonl'),database=join(data,'catalog.sqlite')
  const workers=+o.workers,output=resolve(o.out)
  const env={BLESS_SHOP_DB:database,BLESS_TEST:'1'}
  const target=process.platform+'-'+process.arch
  let active
  try {
    mkdirSync(app); mkdirSync(data)
    copyFileSync(resolve(o.binary),binary)
    chmodSync(binary,0o555); chmodSync(app,0o555)
    prepareMeter(meter)
    active=await launch(binary,{cwd:work,env:{...env,BLESS_METRICS_FILE:metrics},workers})
    const sample=()=>{
      const info=snapshot(active.pid,meter)
      assert.equal(info.processes.length,1)
      return {rssMiB:info.rssMiB,cpuMs:info.cpuMs,fds:info.fds}
    }
    const run=await mixedRun({origin:active.url,seconds:+o.seconds,sample,workers,target,output,digest:sha(binary)})
    await active.stop()
    active=await launch(binary,{cwd:tmpdir(),env,workers})
    await verifyRestart(active.url,run)
    await active.stop()
    active=null
    assert.deepEqual(readdirSync(app),['moved Ω'])
    assert(readdirSync(data).every(f=>/^(vm.jsonl|catalog\.sqlite(?:-wal|-shm)?)$/.test(f)))
    await completeSoak(run,metrics,database)
  } catch(error) {
    if(existsSync(metrics) && !existsSync(output+'.failed.vm.gz'))
      writeFileSync(output+'.failed.vm.gz',gzipSync(readFileSync(metrics)),{flag:'wx'})
    throw error
  } finally {
    if(active)await active.stop()
    chmodSync(app,0o755)
    rmSync(work,{recursive:true,force:true})
  }
}
if(import.meta.filename===resolve(process.argv[1]))await local()
