import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {createConnection} from 'node:net'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {setTimeout as wait} from 'node:timers/promises'
import {launch} from '../tests/service.mjs'

const file=resolve(process.argv[2])
const observing=process.argv[3]==='observe'
const cwd=mkdtempSync(join(tmpdir(),'vessel-faults-'))
const report={started:new Date(),target:process.platform+'-'+process.arch,
  sha256:createHash('sha256').update(readFileSync(file)).digest('hex'),checks:{}}
const env={VESSEL_LOG_FILE:join(cwd,'log'),VESSEL_METRICS_FILE:join(cwd,'metrics'),VESSEL_TRACE_FILE:join(cwd,'traces')}
const read=f=>readFileSync(f,'utf8').trim().split('\n').map(s=>JSON.parse(s))
const secret=/PRIVATE_|SECRET_COLUMN|not public|checks\.sqlite|INSERT INTO|Unexpected success/
const byId=new Map()
const path=name=>name.startsWith('/')?name:'/test?case='+name
async function eventually(check){
  const until=performance.now()+2500
  do{
    if(await check())return
    await wait(5)
  }while(performance.now()<until)
  assert.fail('Expected local handler state did not arrive')
}
async function overlap(s,name){
  const client=createConnection(s.port,'127.0.0.1')
  client.setTimeout(5000,()=>client.destroy(Error('Overlapping request timed out')))
  try{
    client.write('GET '+path(name)+' HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n')
    const state=async()=>(await s.get(path('state'))).text()
    await eventually(async()=>await state()==='waiting')
    const unrelated=await s.get(path('rollback'))
    assert.equal(unrelated.status,200)
    assert.equal(await unrelated.text(),'ok')
    if(name==='cancel'){
      client.destroy()
      await eventually(()=>readFileSync(env.VESSEL_LOG_FILE,'utf8').includes('"outcome":"disconnect"'))
    }
    assert.equal(await (await s.get(path('resume'))).text(),'released')
    if(name==='hold'){
      let raw=''
      for await(const part of client)raw+=part
      assert.match(raw,/^HTTP\/1\.1 500 /)
      assert.doesNotMatch(raw,secret)
      const id=raw.match(/x-vessel-request-id: (\d+)/i)[1]
      byId.set(id,{name,status:500,phase:'request',cause:'transaction',sqlite:0,operation:'none'})
    }
    await eventually(async()=>await state()==='blocked')
    const {active,changes}=await (await s.get('/test')).json()
    assert.equal(active,false)
    assert.deepEqual(changes.map(x=>x.marker),['ok','before'])
    report.checks[name]={blocked:true,unrelated:200}
  }finally{client.destroy()}
}
const checks=[
  ['write',200],['rollback',200],['conflict',500,'api','sqlite',2067,'run'],
  ['foreign',500,'api','sqlite',787,'exec'],['badSQL',500,'api','sqlite',1,'exec'],
  ['count',500,'api','sqlite',2067,'exec'],
  ['deferred',500,'api','sqlite',787,'get'],['statements',200],['timeouts',200],
  ['orphan',500,'request','transaction'],['later',500,'request','transaction'],
  ['cross',500,'request','transaction'],['micro',500,'request','transaction'],
  ['thrown',500,'request','transaction'],['getter',500,'api','exception'],['proxy',500,'api','exception'],
  ['expected',409],['headers',500,'api','exception'],['huge',500,'api','exception'],
  ['first',500,'stream','exception'],['/bad',500,'serialization','exception'],
  ['/invalid',500,'load','exception'],['stream',200],['reset',205],
  ['deadline',504,'api','deadline']
]
try{
  const s=await launch(file,{cwd,workers:1,env})
  try{
    for(const [name,status,phase,cause,sqlite=0,operation='none'] of checks){
      if(observing && name==='deadline')continue
      const start=performance.now()
      const r=await s.get(path(name))
      const body=await r.text()
      const id=r.headers.get('x-vessel-request-id')
      const check=report.checks[name]={status:r.status,ms:Math.round(performance.now()-start)}
      assert(id && !byId.has(id))
      byId.set(id,{name,phase,cause,sqlite,operation,status})
      if(name==='expected')assert.equal(body,'not public') // Intentional API response.
      else assert.doesNotMatch(body,secret)
      if(!observing){
        assert.equal(r.status,status,name+' '+s.logs())
        if(name==='stream')assert.equal(body,'AB')
        if(name==='reset')assert.equal(body,'')
        if(phase && !name.startsWith('/'))assert(JSON.parse(body).error)
        if(phase)assert.match(r.headers.get('cache-control'),/no-store/)
      }
      const readback=await s.get('/test')
      assert.equal(readback.status,200)
      const data=await readback.json()
      check.rows=data.changes.map(x=>x.marker)
      assert.equal(data.active,false)
      if(!observing)assert.deepEqual(check.rows,byId.size<6?['ok']:['ok','before'],name)
    }
    if(!observing)for(const name of ['hold','cancel'])await overlap(s,name)
    const c=createConnection(s.port,'127.0.0.1')
    c.setTimeout(13000,()=>c.destroy(Error('Legacy response timed out')))
    c.write('GET /test?case=stream HTTP/1.0\r\nHost: localhost\r\n\r\n')
    let raw=''
    for await(const b of c)raw+=b
    assert.doesNotMatch(raw,/Transfer-Encoding/i)
    assert.match(raw,/\r\nConnection: close\r\n/i)
    assert.match(raw,/\r\n\r\nAB$/)
    report.legacy=true
  }finally{await s.stop()}
  assert.doesNotMatch(s.logs(),secret)
  for(const path of Object.values(env))assert.doesNotMatch(readFileSync(path,'utf8'),secret)
  const records=read(env.VESSEL_LOG_FILE), traces=read(env.VESSEL_TRACE_FILE)
  report.metrics=read(env.VESSEL_METRICS_FILE).at(-1)
  for(const [id,expected] of byId){
    const rows=records.filter(r=>r.id===id)
    const faults=rows.filter(r=>r.event==='error')
    const http=rows.filter(r=>r.event==='http')
    if(faults.length){
      const {phase,cause,sqlite,operation}=faults[0]
      report.checks[expected.name].error={phase,cause,sqlite,operation}
    }
    if(observing)continue
    assert.equal(http.length,1)
    assert.equal(http[0].status,expected.status,expected.name)
    assert.equal(faults.length,expected.phase?1:0,expected.name)
    if(expected.phase)for(const key of ['phase','cause','operation','sqlite'])
      assert.equal(faults[0][key],expected[key],expected.name+' '+key)
    const trace=traces.filter(r=>r.requestId===id)
    assert.equal(trace.length,1,expected.name)
    assert.equal(trace[0].status,expected.status,expected.name)
  }
  const db=new DatabaseSync(join(cwd,'checks.sqlite'),{readOnly:true})
  try{
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
  }finally{db.close()}
  if(!observing){
    assert.equal(report.metrics.dbRollbacks,6)
    assert(report.metrics.dbReuses>=80)
    assert.equal(report.metrics.aborted,1)
    assert.equal(report.metrics.active,0)
    assert.equal(report.metrics.timeouts,1)
    assert.equal(report.metrics.faults,checks.filter(r=>r[2]).length+1)
    report.passed=true
  }
}finally{
  report.ended=new Date()
  console.log(JSON.stringify(report))
  rmSync(cwd,{recursive:true,force:true})
}
