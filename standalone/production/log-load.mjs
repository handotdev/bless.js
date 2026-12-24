// Compare every response ID with its event, optional error and span under
// interleaved reads, successful writes and controlled transaction failures.
// Do not retain session cookies, raw traces or request IDs after the run.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {launch} from '../tests/service.mjs'
import {diagnose} from './diagnostics.mjs'

const binary=resolve(process.argv[2])
const digest=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
const report={target:process.platform+'-'+process.arch,sha256:digest(binary),started:new Date(),sources:{},runs:[]}
for(const f of ['production/log-load.mjs','production/diagnostics.mjs','tests/service.mjs'])
  report.sources['standalone/'+f]=digest(join(import.meta.dirname,'..',f))
const privateData=/PRIVATE_|runout=|RAISE\(|INSERT INTO|CREATE TRIGGER|Bearer /
const records=['blue-hour','melt-index','after-rain','soft-focus','here-again','kite-season','basin-street','paper-moon']
const group=Array.from({length:32},(_,i)=>i)

async function run(workers,cwd){
  const database=join(cwd,'PRIVATE_DATABASE')
  const files={log:join(cwd,'events'),trace:join(cwd,'spans'),metrics:join(cwd,'workers')}
  const env={VESSEL_SHOP_DB:database,VESSEL_LOG_FILE:files.log,VESSEL_TRACE_FILE:files.trace,VESSEL_METRICS_FILE:files.metrics}
  const replies=new Map()
  const seenCookies=new Set()
  const s=await launch(binary,{workers,cwd,env})
  const get=async(user,write,fail=false)=>{
    const headers={authorization:'Bearer PRIVATE_KEY','x-vessel-request-id':'PRIVATE_INCOMING'}
    if(user.cookie)headers.cookie=user.cookie
    if(write)headers['content-type']='application/json'
    const r=await s.get('/api/records?test=PRIVATE_QUERY',{headers,...(write?{method:'POST',body:JSON.stringify(write)}:{})})
    const id=r.headers.get('x-vessel-request-id')
    assert(/^[1-9]\d{0,19}$/.test(id) && !replies.has(id))
    assert.equal(r.status,fail?500:200)
    replies.set(id,r.status)
    assert.match(r.headers.get('cache-control'),/no-store/)
    if(write && !user.cookie && !fail){
      const cookie=r.headers.get('set-cookie')?.split(';')[0]
      assert(/^runout=[a-f0-9]{48}$/.test(cookie)&&!seenCookies.has(cookie))
      seenCookies.add(cookie)
      user.cookie=cookie
    }else assert.equal(r.headers.get('set-cookie'),null)
    const body=await r.text()
    assert.doesNotMatch(body,privateData)
    if(fail)assert.equal(JSON.parse(body).error.status,500)
    else assert.deepEqual(JSON.parse(body).picks,user.picks)
  }
  try{
    const users=await Promise.all(group.map(async i=>{
      const first=records[i%8],second=records[(i+1+Math.floor(i/8))%8]
      const user={first,second,picks:[first]}
      await get(user,{slug:first,saved:true})
      return user
    }))
    const db=new DatabaseSync(database,{timeout:1500})
    try{
      db.exec("CREATE TRIGGER fail_sample BEFORE INSERT ON picks WHEN NEW.slug='orbital' BEGIN SELECT RAISE(ABORT,'PRIVATE_TRIGGER'); END")
    }finally{db.close()}
    await Promise.all(users.map(async(user,lane)=>{
      for(let step=0;step<320;step++){
        const n=step+lane*7
        if(n%80===1)await get(user,{slug:'orbital',saved:true},true)
        else if(n%10===0){
          const saved=user.picks.length===1
          user.picks=saved?[user.second,user.first]:[user.first]
          await get(user,{slug:user.second,saved})
        }else if(n%5===2)await get({picks:[]})
        else await get(user)
      }
      assert.deepEqual(user.picks,[user.first])
      await get(user)
    }))
    await get({picks:[]})
  }finally{await s.stop()}
  assert.equal(replies.size,10305)
  assert.doesNotMatch(s.logs(),privateData)
  const failures=new Map(),delivered=new Set(),traced=new Set(),activeWorkers=new Set()
  function read(file){
    const raw=readFileSync(file,'utf8')
    assert(!privateData.test(raw),'Unexpected private field in a diagnostic file')
    for(const cookie of seenCookies)assert(!raw.includes(cookie.slice(7)),'Session token in a diagnostic file')
    return raw.trim().split('\n').map(line=>JSON.parse(line))
  }
  for(const r of read(files.log)){
    assert(replies.has(r.id))
    if(r.event==='error'){
      assert.equal(replies.get(r.id),500)
      assert(!failures.has(r.id))
      assert.deepEqual([r.phase,r.cause,r.sqlite,r.operation],['api','sqlite',1811,'run'])
      failures.set(r.id,r.worker)
    }else{
      assert.equal(r.event,'http')
      assert(!delivered.has(r.id))
      assert.equal(r.status,replies.get(r.id))
      assert.equal(r.outcome,'complete')
      delivered.add(r.id)
    }
  }
  for(const r of read(files.trace)){
    const id=r.requestId
    assert(!traced.has(id))
    assert.equal(r.status,replies.get(id))
    assert(r.worker>=0 && r.worker<workers)
    activeWorkers.add(r.worker)
    if(r.status===500)assert.equal(r.worker,failures.get(id))
    traced.add(id)
  }
  read(files.metrics)
  const [sample]=failures.keys()
  const details=diagnose({...files,id:sample})
  assert.deepEqual(details.invalid,{log:0,metrics:0,trace:0})
  assert.deepEqual(details.request.events.map(r=>r.event),['error','http','trace'])
  assert.equal(details.latestByWorker.length,workers)
  assert.equal(activeWorkers.size,workers)
  const {droppedEvents,capacityRefusals}=details.latestProcess
  assert.equal(droppedEvents,0)
  assert.equal(capacityRefusals,0)
  assert.equal(delivered.size,replies.size)
  assert.equal(traced.size,replies.size)
  assert.equal(failures.size,128)
  assert.deepEqual(details.statuses,{200:10177,500:128})
  assert.deepEqual(details.sqlite,{1811:128})
  const sum=k=>details.latestByWorker.reduce((n,w)=>n+w[k],0)
  for(const field of ['active','queue','timeouts','aborted','dbBusy'])assert.equal(sum(field),0,field)
  for(const field of ['dbErrors','faults'])assert.equal(sum(field),128,field)
  const db=new DatabaseSync(database,{readOnly:true})
  try{
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
    assert.equal(db.prepare('SELECT count(*) n FROM picks').get().n,32)
    assert.equal(db.prepare("SELECT count(*) n FROM picks WHERE slug='orbital'").get().n,0)
  }finally{db.close()}
  return {workers,activeWorkers:activeWorkers.size,sessions:seenCookies.size,replies:replies.size,events:delivered.size,
    traces:traced.size,failedWrites:failures.size,statuses:details.statuses,
    sqlite:details.sqlite,droppedEvents,capacityRefusals,deliveredAll:true}
}
for(const workers of [1,8]){
  const dir=mkdtempSync(join(tmpdir(),'vessel-log-load-'))
  try{report.runs.push(await run(workers,dir))}
  finally{rmSync(dir,{recursive:true,force:true})}
}
assert.equal(digest(binary),report.sha256)
console.log(JSON.stringify({...report,passed:true,ended:new Date()},null,2))
