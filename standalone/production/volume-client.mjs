// Runs only in the disposable volume from volume.mjs. Never use a real
// data directory or the host's free disk space for this failure test.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdtempSync,readFileSync,readdirSync,rmSync,statfsSync,unlinkSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {launch} from '../tests/service.mjs'
import {diagnose} from './diagnostics.mjs'

const binary=resolve('record-shop')
const sha=()=>createHash('sha256').update(readFileSync(binary)).digest('hex')
const mount='/store'
const quota=2*1024*1024
const report={target:process.platform+'-'+process.arch,started:new Date(),quota,sha256:sha(),cases:[]}
assert.equal(process.platform,'linux')
assert.notEqual(process.getuid(),0)
assert(readFileSync('/proc/self/mountinfo','utf8').split('\n').some(line=>
  line.split(' ')[4]===mount && line.includes(' - tmpfs ') && line.includes('noexec')))
assert.deepEqual(readdirSync(mount),[])

function available(){
  const stats=statfsSync(mount)
  assert.equal(stats.blocks*stats.bsize,quota)
  return stats.bavail*stats.bsize
}
function inspect(path,counts){
  const db=new DatabaseSync(path,{readOnly:true})
  try{
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
    const actual=['sessions','picks'].map(table=>db.prepare('SELECT count(*) n FROM '+table).get().n)
    assert.deepEqual(actual,counts)
    return actual
  }finally{db.close()}
}
const secret=/PRIVATE_|runout=|database or disk|SQLITE_|INSERT INTO|BEGIN IMMEDIATE/i
const post=(s,slug,cookie)=>s.get('/api/records?test=PRIVATE_QUERY',{
  method:'POST',headers:{'content-type':'application/json',...(cookie?{cookie}:{})},body:JSON.stringify({slug,saved:true})
})
async function read(s,cookie,picks){
  const r=await s.get('/api/records',cookie?{headers:{cookie}}:{})
  assert.equal(r.status,200)
  assert.match(r.headers.get('cache-control'),/no-store/)
  assert.deepEqual((await r.json()).picks,picks)
}
async function enroll(s,slug){
  const r=await post(s,slug)
  assert.equal(r.status,200)
  const cookie=r.headers.get('set-cookie')?.split(';')[0]
  assert(/^runout=[0-9a-f]{48}$/.test(cookie))
  assert.deepEqual((await r.json()).picks,[slug])
  return cookie
}

async function full(ballast,check){
  const bytes=available()
  assert(bytes>0 && bytes<=quota)
  writeFileSync(ballast,Buffer.alloc(bytes,0x55),{flag:'wx'})
  try{
    assert.equal(available(),0)
    await check()
  }finally{unlinkSync(ballast)}
  return bytes
}

async function exercise(workers){
  assert.equal(available(),quota)
  const cwd=mkdtempSync('/tmp/volume-')
  const data=mkdtempSync(join(mount,'PRIVATE_DB-'))
  const path=join(data,'catalog.sqlite')
  const ballast=join(data,'reserved')
  const log=join(cwd,'events.ndjson')
  const env={VESSEL_SHOP_DB:path,VESSEL_LOG_FILE:log}
  const row={workers,failures:[]}
  const ids=[]
  let first,second
  const s=await launch(binary,{cwd,workers,env})
  async function rejected(cookie){
    const r=await post(s,'after-rain',cookie)
    assert.equal(r.status,500)
    assert.equal(r.headers.get('set-cookie'),null)
    assert.equal(r.headers.get('retry-after'),null)
    assert.match(r.headers.get('cache-control'),/no-store/)
    const body=await r.text()
    assert.doesNotMatch(body,secret)
    assert.equal(JSON.parse(body).error.status,500)
    ids.push(r.headers.get('x-vessel-request-id'))
  }
  try{
    // Fail the first database initialization. Free the volume and recover
    // in the same process, with no cookie from the failed save.
    row.cold=await full(ballast,()=>rejected(null))
    first=await enroll(s,'blue-hour')
    await Promise.all(Array.from({length:workers*3},()=>read(s,first,['blue-hour'])))
    // Keep diagnostics on the separate /tmp volume. Reserve exactly the
    // unused pages inside this 2 MiB tmpfs, then force SQLite to extend WAL.
    row.reserved=await full(ballast,async()=>{
      await rejected(first)
      await rejected(null)
      await read(s,first,['blue-hour'])
      await read(s,null,[])
    })
    row.afterFailure=inspect(path,[1,1])
    const retry=await post(s,'after-rain',first)
    assert.equal(retry.status,200)
    assert.equal(retry.headers.get('set-cookie'),null)
    assert.deepEqual((await retry.json()).picks,['after-rain','blue-hour'])
    second=await enroll(s,'soft-focus')
    assert(first!==second)
    await read(s,first,['after-rain','blue-hour'])
    await read(s,second,['soft-focus'])
  }finally{await s.stop()}
  assert.doesNotMatch(s.logs(),secret)
  assert.doesNotMatch(readFileSync(log,'utf8'),secret)
  for(const id of ids){
    const result=diagnose({log,id})
    assert.equal(result.invalid.log,0)
    assert.equal(result.faults,3)
    const [error,reply]=result.request.events
    assert.equal(error.event,'error')
    assert.equal(reply.event,'http')
    assert.equal(reply.status,500)
    row.failures.push({phase:error.phase,cause:error.cause,code:error.sqlite,operation:error.operation})
  }
  assert.deepEqual(row.failures,['wal','run','exec'].map(operation=>({phase:'api',cause:'sqlite',code:13,operation})))
  const next=await launch(binary,{cwd,workers:workers===1?8:1,env:{VESSEL_SHOP_DB:path}})
  try{
    await read(next,first,['after-rain','blue-hour'])
    await read(next,second,['soft-focus'])
    await read(next,null,[])
  }finally{await next.stop()}
  row.afterRestart=inspect(path,[2,3])
  rmSync(cwd,{recursive:true,force:true})
  rmSync(data,{recursive:true,force:true})
  assert.equal(available(),quota)
  report.cases.push(row)
}

// A full logging volume must not abort successful transactions elsewhere.
// Check the final drop count, then prove delivery resumes on a clean restart.
async function logging(){
  const cwd=mkdtempSync('/tmp/log-volume-')
  const data=mkdtempSync(join(mount,'events-'))
  const log=join(data,'events.ndjson')
  const metrics=join(cwd,'metrics.ndjson')
  const path=join(cwd,'catalog.sqlite')
  const env={VESSEL_SHOP_DB:path,VESSEL_LOG_FILE:log,VESSEL_METRICS_FILE:metrics}
  let cookie
  await full(join(data,'reserved'),async()=>{
    const s=await launch(binary,{cwd,workers:8,env})
    try{
      cookie=await enroll(s,'blue-hour')
      await Promise.all(Array.from({length:32},()=>read(s,cookie,['blue-hour'])))
    }finally{await s.stop()}
    assert.doesNotMatch(s.logs(),secret)
    assert.match(s.logs(),/dropped 33 diagnostic events/)
    assert.equal(readFileSync(log).length,0)
    const stats=diagnose({log,metrics})
    assert.deepEqual(stats.invalid,{log:0,metrics:0})
    assert(stats.latestProcess.droppedEvents>0)
  })
  const next=await launch(binary,{cwd,workers:1,env})
  try{await read(next,cookie,['blue-hour'])}
  finally{await next.stop()}
  const record=diagnose({log})
  assert.equal(record.invalid.log,0)
  assert.equal(record.statuses[200],1)
  report.logVolume={dropped:33,resumed:record.http,rows:inspect(path,[1,1])}
  rmSync(cwd,{recursive:true,force:true})
  rmSync(data,{recursive:true,force:true})
  assert.equal(available(),quota)
}
for(const workers of [1,8])await exercise(workers)
await logging()
assert.equal(report.sha256,sha())
report.ended=new Date()
report.passed=true
console.log(JSON.stringify(report))
