// Copied next to the release test clients for execution. Run one local
// server at a time. Timed traffic finishes before any fault injection.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {once} from 'node:events'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {createConnection} from 'node:net'
import {cpus,loadavg,release,tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {setTimeout as pause} from 'node:timers/promises'
import {gzipSync} from 'node:zlib'
import {launch} from '../tests/service.mjs'
import {snapshot,prepareMeter} from '../../bench/system.mjs'
import {round} from '../../bench/http.mjs'
import {shopClients} from './shop-traffic.mjs'
import {probes} from './faults.mjs'

const root=join(import.meta.dirname,'../..')
const raw=f=>readFileSync(join(root,f))
const plan=JSON.parse(raw('plan.json'))
const emit=v=>console.log(JSON.stringify(v))
const now=()=>performance.now()
const send=async(clients,n,total,start)=>Promise.all(Array.from({length:n},async(_,i)=>{
  const rows=[]
  for(let j=0;j<total/n;j++)rows.push(await clients.step(i,start))
  return rows
})).then(v=>v.flat())
const meter=join(tmpdir(),'observer-'+process.pid)
const settings={meter:prepareMeter(meter),os:release(),node:process.version,
  model:cpus()[0].model,cores:cpus().length,load:loadavg(),uid:process.getuid()}
if(process.platform==='linux')assert.equal(settings.uid,65532)
const target=process.platform+'-'+process.arch
assert.equal(target,plan.target)
if(process.platform==='darwin')settings.power=execFileSync('/usr/bin/pmset',['-g','batt'],{encoding:'utf8'}).split('\n')[0]
for(const [id,sha] of Object.entries(plan.exe))
  assert.equal(createHash('sha256').update(raw(id)).digest('hex'),sha)
emit({settings,started:new Date(),target})
const load=()=>cpus().reduce((v,{times:t})=>[v[0]+t.idle,v[1]+t.user+t.nice+t.sys+t.irq],[0,0])

// Start separate GETs and drop the reader after handing bytes to the OS.
// Reuse pressure is separate from the authenticated requests being checked.
async function abandon(port,users){
  let closed=0
  for(let j=0;j<4;j++){
    await Promise.all(users.slice(0,16).map(async user=>{
      const c=createConnection(port,'127.0.0.1')
      c.setTimeout(5000,()=>c.destroy(Error('client timeout')))
      await once(c,'connect')
      const end=once(c,'close')
      c.write('GET /api/records HTTP/1.1\r\nHost: 127.0.0.1:'+port+
        '\r\nCookie: '+user.cookie+'\r\nConnection: close\r\n\r\n',()=>c.destroy())
      await end
      closed++
    }))
  }
  return closed
}

async function block(spec){
  const {id,workers,clients,index}=spec
  const dir=mkdtempSync(join(tmpdir(),'vessel-shelf-'))
  const dbFile=join(dir,'picks.sqlite')
  const env={VESSEL_SHOP_DB:dbFile,BLESS_TEST:'1'}
  const start=()=>launch(join(root,id),{cwd:dir,workers,env})
  const service=await start()
  const session=shopClients(service.port,'standalone',32)
  let record,rows,live
  try{
    await session.init()
    await send(session,clients,plan.warmup,now())
    await session.verify()
    const before=snapshot(service.pid,meter),a=load()
    const t0=now()
    rows=await send(session,clients,plan.count,t0)
    const elapsed=round(now()-t0)
    const b=load(),after=snapshot(service.pid,meter)
    await session.verify()
    const t=now()
    const [fault,closed,active]=await Promise.all([
      probes(service.url,index+1),abandon(service.port,session.users),send(session,32,plan.active,t)
    ])
    live=active
    const elapsedRecovery=round(now()-t)
    await session.verify()
    record={...spec,elapsed,before,after,a,b,fault,closed,elapsedRecovery,users:session.users.length}
  }catch(e){console.error(service.logs());throw e}
  finally{
    session.close()
    await service.stop(index%2?'SIGINT':'SIGTERM')
  }
  const again=await start()
  const restored=shopClients(again.port,'standalone',32)
  restored.users.push(...session.users)
  try{await restored.verify()}finally{restored.close();await again.stop()}
  const db=new DatabaseSync(dbFile,{readOnly:true})
  try{
    const n=table=>Number(db.prepare('SELECT count(*) AS n FROM '+table).get().n)
    const integrity=db.prepare('PRAGMA integrity_check').get().integrity_check
    const foreign=db.prepare('PRAGMA foreign_key_check').all().length
    const picks=n('picks'),sessions=n('sessions')
    assert.deepEqual({integrity,foreign,picks,sessions},{integrity:'ok',foreign:0,picks:32,sessions:32})
    record.database={integrity,foreign,picks,sessions,restored:restored.users.length}
  }finally{db.close()}
  rmSync(dir,{recursive:true,force:true})
  console.error(target,index+1,id,workers,'workers',clients,'sessions',Math.round(plan.count*1000/record.elapsed),'/s')
  emit({record,compressed:gzipSync(JSON.stringify({rows,live}),{level:1}).toString('base64')})
}
for(const spec of plan.blocks)await block(spec)
if(process.platform==='darwin')rmSync(meter)
emit({ended:new Date(),load:loadavg(),passed:true})
