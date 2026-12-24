// Local deployment drill. Only our disposable shop children receive a
// signal. Keep database files, session cookies and request logs private.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync,mkdtempSync,readFileSync,renameSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {launch} from '../tests/service.mjs'
import {diagnose} from './diagnostics.mjs'

const file=resolve(process.argv[2])
const rounds=Number(process.argv[3]??3)
assert(Number.isSafeInteger(rounds)&&rounds>0&&rounds<=10000)
const ids=['blue-hour','melt-index','after-rain','soft-focus','here-again','kite-season','basin-street','paper-moon']
const users=Array.from({length:32},(_,n)=>({first:ids[n%8],second:ids[(n+1+Math.floor(n/8))%8]}))
assert.equal(new Set(users.map(u=>u.first+'/'+u.second)).size,32)
const sha=()=>createHash('sha256').update(readFileSync(file)).digest('hex')
const report={started:new Date(),target:process.platform+'-'+process.arch,sha256:sha(),cycles:[],passed:false}
const parent=mkdtempSync(join(tmpdir(),'vessel-restore-'))
const environment=path=>({VESSEL_SHOP_DB:path,VESSEL_ORIGIN:'https://shop.invalid'})
const post=(s,slug,cookie)=>s.get('/api/records?check=PRIVATE_QUERY',{
  method:'POST',headers:{'content-type':'application/json',...(cookie?{cookie}:{})},body:JSON.stringify({slug,saved:true})
})
function cookieOf(response){
  const field=response.headers.get('set-cookie')
  assert(field && /; Secure(?:;|$)/i.test(field) && /; HttpOnly(?:;|$)/i.test(field))
  const cookie=field.split(';')[0]
  assert(/^runout=[0-9a-f]{48}$/.test(cookie))
  return cookie
}
async function read(s,cookie){
  const r=await s.get('/api/records',cookie?{headers:{cookie}}:{})
  assert.equal(r.status,200)
  assert.match(r.headers.get('cache-control'),/no-store/)
  return (await r.json()).picks
}
async function update(s,user){
  const r=await post(s,user.second,user.cookie)
  assert.equal(r.status,200)
  assert.equal(r.headers.get('set-cookie'),null)
  assert.match(r.headers.get('cache-control'),/no-store/)
  assert.deepEqual((await r.json()).picks,[user.second,user.first])
}

async function operations(){
  const path=join(parent,'PRIVATE_DB')
  const files={log:join(parent,'events'),trace:join(parent,'traces'),metrics:join(parent,'workers')}
  const env={...environment(path),VESSEL_LOG_FILE:files.log,VESSEL_TRACE_FILE:files.trace,VESSEL_METRICS_FILE:files.metrics}
  mkdirSync(path) // A directory at the database path, even for privileged local runs.
  const s=await launch(file,{cwd:parent,workers:1,env})
  const sensitive=/PRIVATE_|runout=|INSERT INTO|user_version|Unsupported shop schema/
  const failures=[]
  async function fault(status,cookie){
    const r=await post(s,'after-rain',cookie)
    assert.equal(r.status,status)
    assert.equal(r.headers.get('set-cookie'),null)
    assert.match(r.headers.get('cache-control'),/no-store/)
    if(status===503)assert.equal(r.headers.get('retry-after'),'1')
    const body=await r.text()
    assert.doesNotMatch(body,sensitive)
    assert.equal(JSON.parse(body).error.status,status)
    failures.push(r.headers.get('x-vessel-request-id'))
  }
  try{
    await fault(500)
    renameSync(path,path+'-old')
    const db=new DatabaseSync(path)
    try{
      db.exec('PRAGMA user_version=99')
      // More consecutive failed schema checks than available database
      // handles. The same worker must still recover without a restart.
      for(let i=0;i<34;i++)await fault(500)
      assert.equal(db.prepare('PRAGMA user_version').get().user_version,99)
      assert.equal(db.prepare('SELECT count(*) n FROM sqlite_schema').get().n,0)
      db.exec('PRAGMA user_version=0')
      const first=await post(s,'blue-hour')
      assert.equal(first.status,200)
      assert.deepEqual((await first.json()).picks,['blue-hour'])
      const cookie=cookieOf(first)
      db.exec('BEGIN IMMEDIATE')
      try{await fault(503,cookie)}
      finally{db.exec('ROLLBACK')}
      assert.deepEqual(await read(s,cookie),['blue-hour'])
      await update(s,{cookie,first:'blue-hour',second:'after-rain'})
      assert.deepEqual(await read(s),[])
    }finally{db.close()}
  }finally{await s.stop()}
  assert.doesNotMatch(s.logs(),sensitive)
  for(const f of Object.values(files))assert.doesNotMatch(readFileSync(f,'utf8'),sensitive)
  function reason(id,code,status,cause,operation){
    const r=diagnose({...files,id})
    assert.deepEqual(r.invalid,{log:0,metrics:0,trace:0})
    assert.equal(r.latestProcess.capacityRefusals,0)
    assert.equal(r.latestProcess.droppedEvents,0)
    assert.equal(r.latestByWorker[0].active,0)
    const [error,delivery,trace]=r.request.events
    assert.deepEqual([error.event,error.worker,error.phase,error.cause,error.sqlite,error.operation],
      ['error',0,'api',cause,code,operation])
    assert.deepEqual([delivery.event,delivery.status,trace.event,trace.status],['http',status,'trace',status])
    return {cause,operation,code,status,delivery:delivery.outcome}
  }
  const summary=diagnose({log:files.log})
  assert.equal(summary.http,40)
  assert.equal(summary.faults,36)
  assert.deepEqual(summary.causes,{sqlite:1,exception:34,sqlite_busy:1})
  for(const id of failures.slice(1,-1))reason(id,0,500,'exception','none')
  report.operations={open:reason(failures[0],14,500,'sqlite','open'),unsupportedSchemas:34,
    lock:reason(failures.at(-1),5,503,'sqlite_busy','run'),signals:summary,secureCookie:true,recovered:true}
}

function inspect(path){
  const db=new DatabaseSync(path,{readOnly:true})
  try{
    assert.equal(db.prepare('PRAGMA journal_mode').get().journal_mode,'wal')
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
    assert.equal(db.prepare('SELECT count(*) n FROM sessions').get().n,32)
    return db.prepare('SELECT count(*) n FROM picks').get().n
  }finally{db.close()}
}

async function crash(index){
  const cwd=mkdtempSync(join(parent,'roll-'))
  const path=join(cwd,'shop.sqlite')
  const workers=[1,8,16][index%3]
  const env=environment(path)
  const first=await launch(file,{cwd,env,workers})
  const threshold=4+index%13
  let clients,stopped=false,acknowledged=0
  try{
    clients=await Promise.all(users.map(async u=>{
      const r=await post(first,u.first)
      assert.equal(r.status,200)
      assert.deepEqual((await r.json()).picks,[u.first])
      return {...u,cookie:cookieOf(r),confirmed:false}
    }))
    assert.equal(new Set(clients.map(u=>u.cookie)).size,32)
    const attempts=await Promise.allSettled(clients.map(async u=>{
      await update(first,u)
      u.confirmed=true
      if(++acknowledged===threshold){
        stopped=first.child.kill('SIGKILL')
        assert(stopped)
      }
    }))
    assert(stopped)
    assert.deepEqual(await first.closed,[null,'SIGKILL'])
    // Only transport interruption is allowed. HTTP errors and invalid
    // bodies always fail, even for a call racing with forced shutdown.
    for(const outcome of attempts){
      if(outcome.status==='fulfilled')continue
      const error=outcome.reason
      if(!(error instanceof TypeError)||
          !['UND_ERR_SOCKET','ECONNRESET','EPIPE','ECONNREFUSED'].includes(error.cause?.code))throw error
    }
  }finally{if(!stopped)await first.stop()}

  const durable=inspect(path)-32
  assert(durable>=acknowledged && durable<=32)
  const restartedWith=workers===1?8:1
  const next=await launch(file,{cwd,env,workers:restartedWith})
  try{
    let present=0
    await Promise.all(clients.map(async u=>{
      const actual=await read(next,u.cookie)
      if(u.confirmed || actual.length===2){
        assert.deepEqual(actual,[u.second,u.first])
        present++
      }else assert.deepEqual(actual,[u.first])
    }))
    assert.equal(present,durable)
    assert.deepEqual(await read(next),[])
    // This application's set-to-saved operation is idempotent. The
    // framework must never blindly replay an arbitrary application POST.
    const uncertain=clients.filter(u=>!u.confirmed)
    await Promise.all(uncertain.map(u=>update(next,u)))
    await Promise.all(clients.map(async u=>assert.deepEqual(await read(next,u.cookie),[u.second,u.first])))
    assert.deepEqual(await read(next),[])
  }finally{await next.stop()}
  const final=inspect(path)
  assert.equal(final,64)
  report.cycles.push({index,workers,restartedWith,threshold,acknowledged,durable,retried:32-acknowledged,final})
  rmSync(cwd,{recursive:true,force:true})
}
try{
  await operations()
  for(let i=0;i<rounds;i++){
    await crash(i)
    if(i%20===19)console.error(report.target,'recovered',i+1,'forced stops')
  }
  assert.equal(sha(),report.sha256)
  report.passed=true
}finally{
  report.ended=new Date()
  console.log(JSON.stringify(report))
  rmSync(parent,{recursive:true,force:true})
}
