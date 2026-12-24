// Exercise the installed runtime against the repository's synthetic fixtures
// on private loopback ports. No external host or user-supplied URL is used.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, truncateSync, writeFileSync} from 'node:fs'
import {createConnection} from 'node:net'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {launch} from '../tests/service.mjs'

const file=resolve(process.argv[2])
const hash=()=>createHash('sha256').update(readFileSync(file)).digest('hex')
const cwd=mkdtempSync(join(tmpdir(),'production-'))
const report={started:new Date(),target:process.platform+'-'+process.arch,sha256:hash()}
const paths={VESSEL_LOG_FILE:join(cwd,'requests'),VESSEL_METRICS_FILE:join(cwd,'metrics'),VESSEL_TRACE_FILE:join(cwd,'trace')}
const secret=/PRIVATE-BLESS|PRIVATE-TEST|secret\.invalid|hidden-route|SENSITIVE|production-[\w-]+/
const read=file=>{
  const text=readFileSync(file,'utf8')
  assert.doesNotMatch(text,secret)
  assert.equal(statSync(file).mode & 0o077, 0)
  return text.trim().split('\n').map(row=>JSON.parse(row))
}
const raw=async (s,text)=>{
  const c=createConnection(s.port,'127.0.0.1')
  c.setTimeout(14000,()=>c.destroy(Error('loopback timeout')))
  const result=[]
  c.write(text)
  for await (const b of c) result.push(b)
  return Buffer.concat(result)
}
const request=(path,host='localhost',extra='',method='GET')=>
  method+' '+path+' HTTP/1.1\r\nHost: '+host+'\r\nConnection: close\r\n'+extra+'\r\n'
const ids=new Map()
const note=(id,status,phase)=>{
  assert.match(id,/^[1-9][0-9]{0,19}$/)
  assert(!ids.has(id),'Duplicate request id')
  ids.set(id,{status,phase})
}

async function exchanges(){
  const s=await launch(file,{cwd,workers:4,env:paths})
  try {
    for(const [path,host,status,extra='',method='GET'] of [
      ['/health','localhost:3000',200],['/banner.txt','[::1]',200],['/health','[::1]:123',200],
      ['/health','bad/host',400],['/banner.txt','bad/host',400],['/banner.txt','local:65536',400],
      ['/health','localhost',400,'Content-Length: 5\r\n','HEAD'],
      ['/health','localhost',417,'Expect: 100-continue\r\nExpect: 100-continue\r\n','POST'],
      ['/'+'x'.repeat(8192),'localhost',414],['/hidden-route','localhost',404],
      ['/health','localhost',501,'','A'.repeat(17)],
      ['/health','localhost',413,'Content-Length: 1048577\r\n','POST'],
      ['/health','localhost',431,'X-Note: '+'p'.repeat(16400)+'\r\n']
    ]){
      const response=await raw(s,request(path,host,extra,method))
      const end=response.indexOf('\r\n\r\n')
      assert(end>=0)
      const header=response.toString('ascii',0,end)
      assert(header.startsWith('HTTP/1.1 '+status+' '),header.slice(0,110))
      const id=header.match(/X-Vessel-Request-Id: (\d+)/i)?.[1]
      note(id,status)
      if(method==='HEAD') assert.equal(end+4,response.length)
      if(status>=400) assert.match(header,/Cache-Control: no-store/i)
    }
    for (const path of ['/health?compress','/banner.txt']) {
      for(const [encoding,yes] of [['gzip;q=0.5',true],['GZip; q = 1.000',true],['gzip;q=0',false],
          ['gzip;q=invalid',false],['gzip;q=1.2',false],['gzip;q=0.0001',false]]) {
        const r=await s.get(path,{headers:{'accept-encoding':encoding}})
        assert.equal(r.status,200)
        assert.equal(r.headers.get('content-encoding')==='gzip',yes,encoding)
        assert((await r.arrayBuffer()).byteLength>1024)
        note(r.headers.get('x-vessel-request-id'),r.status)
      }
    }
    // Three different requests reuse one socket and must have distinct IDs.
    const joined=await raw(s, 'HEAD /banner.txt HTTP/1.1\r\nHost: test\r\n\r\n'+
      'GET /health?empty HTTP/1.1\r\nHost: test\r\n\r\n'+request('/health','test'))
    const lines=joined.toString().split('HTTP/1.1 ').slice(1)
    assert.deepEqual(lines.map(x=>Number(x.slice(0,3))),[200,204,200])
    for(const line of lines)note(line.match(/X-Vessel-Request-Id: (\d+)/i)[1],Number(line.slice(0,3)))
    const cases=[['/health?throw','api'],['/throws?','render'],['/problem?','load'],['/health?chunkFail','stream']]
    for(const [path,phase] of cases){
      const r=await s.get(path+'&q=PRIVATE-TEST',{headers:{
        'x-vessel-request-id':'SENSITIVE',cookie:'sid=PRIVATE-TEST',authorization:'Bearer SENSITIVE',
        'forwarded':'host=secret.invalid','x-forwarded-host':'secret.invalid'
      }})
      assert.equal(r.status,phase==='stream'?200:500)
      note(r.headers.get('x-vessel-request-id'),r.status,phase)
      if(phase==='stream') await assert.rejects(r.text())
      else {
        const body=await r.text()
        assert.doesNotMatch(body,secret)
        if(phase==='api')assert.equal(JSON.parse(body).error.status,500)
      }
    }
    for(let round=0;round<8;round++)await Promise.all(Array.from({length:32},async(_,i)=>{
      const r=await s.get(i%2?'/health':'/banner.txt')
      assert.equal(r.status,200)
      await r.arrayBuffer()
      note(r.headers.get('x-vessel-request-id'),200)
    }))
  } finally {await s.stop()}
  assert.doesNotMatch(s.logs(),secret)
  const events=read(paths.VESSEL_LOG_FILE),metrics=read(paths.VESSEL_METRICS_FILE),trace=read(paths.VESSEL_TRACE_FILE)
  const final=events.filter(r=>r.event==='http')
  const faults=events.filter(r=>r.event==='error')
  assert.equal(final.length,ids.size)
  assert.equal(faults.length,4)
  assert.equal(new Set(final.map(r=>r.id)).size,ids.size)
  for(const row of final){
    const expected=ids.get(row.id)
    assert(expected && row.status===expected.status,JSON.stringify(row))
    assert.equal(row.v,1)
    assert(Number.isSafeInteger(row.us)&&row.us>=0)
    if(expected.phase) {
      const error=faults.find(r=>r.id===row.id)
      assert.equal(error?.phase,expected.phase)
      assert.equal(error.cause,'exception')
      assert.equal(row.outcome,expected.phase==='stream'?'stream_error':'complete')
    }
  }
  for (const r of trace) {
    assert(ids.has(r.requestId))
    assert.equal(r.status,ids.get(r.requestId).status)
    assert(r.worker>=0 && r.worker<4)
  }
  assert(trace.length>=128)
  const last=[...new Map(metrics.map(r=>[r.worker,r])).values()]
  assert.equal(last.length,4)
  assert.equal(last.reduce((sum,r)=>sum+r.faults,0),4)
  assert(last.every(r=>r.droppedEvents===0 && r.active===0 && r.queue===0))
  Object.assign(report,{exchanges:final.length,errors:faults.length,traces:trace.length,workers:last.length})
}

async function capacity(){
  // A full file cannot turn a successful application response into an error.
  const path=join(cwd,'bounded')
  writeFileSync(path,'',{mode:0o600})
  truncateSync(path,64*1024*1024)
  const s=await launch(file,{cwd,env:{VESSEL_LOG_FILE:path}})
  try{
    const r=await s.get('/health')
    assert.equal(r.status,200)
    assert((await r.json()).ok)
  }finally{await s.stop()}
  assert.match(s.logs(),/dropped 1 diagnostic events/)
  assert.equal(statSync(path).size,64*1024*1024)
  const link=join(cwd,'link')
  symlinkSync(path,link)
  const result=spawnSync(file,['--port','0'],{cwd,timeout:7000,env:{PATH:'/absent',VESSEL_LOG_FILE:link},encoding:'utf8'})
  assert.ifError(result.error)
  assert.equal(result.status,1)
  assert.doesNotMatch(result.stdout,/READY/)
  assert.match(result.stderr,/regular file/)
  report.quota=true
}
try{
  await exchanges()
  await capacity()
  assert.equal(hash(),report.sha256)
  report.passed=true
}finally{
  report.ended=new Date()
  console.log(JSON.stringify(report))
  rmSync(cwd,{recursive:true,force:true})
}
