// Exercise only the isolated executable started by this test. Reserve bodies
// with Expect, keep using public and dynamic routes, then release every slot.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {once} from 'node:events'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {createConnection} from 'node:net'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {launch} from '../tests/service.mjs'

const file=resolve(process.argv[2])
const cwd=mkdtempSync(join(tmpdir(),'vessel-budgets-'))
const report={started:new Date(),target:process.platform+'-'+process.arch,
  sha256:createHash('sha256').update(readFileSync(file)).digest('hex')}
const env={VESSEL_LOG_FILE:join(cwd,'requests'),VESSEL_METRICS_FILE:join(cwd,'metrics')}
const read=f=>readFileSync(f,'utf8').trim().split('\n').map(s=>JSON.parse(s))
const mb=1024*1024
const fixed='Content-Length: '+mb
const chunks='Transfer-Encoding: chunked'
const header='POST /health HTTP/1.1\r\nHost: localhost\r\n'
const clients=new Set()
function connect(s){
  const c=createConnection(s.port,'127.0.0.1')
  c.setTimeout(10000,()=>c.destroy(Error('Client timeout')))
  clients.add(c)
  c.once('close',()=>clients.delete(c))
  return c
}
async function offer(s,framing,code){
  const c=connect(s)
  c.write(header+framing+'\r\nExpect: 100-continue\r\n\r\n')
  let line=''
  while(!line.includes('\r\n\r\n'))line+=(await once(c,'data'))[0].toString('ascii')
  assert.match(line,new RegExp('^HTTP/1.1 '+code+' '))
  if(code===503){
    assert.match(line,/Retry-After: 1\r\n/)
    assert.match(line,/Cache-Control: no-store\r\n/)
    assert.doesNotMatch(line,/100 Continue/)
    c.destroy()
  }
  return c
}
async function echo(s,chunked){
  const c=connect(s)
  const payload=Buffer.alloc(mb,chunked?211:77)
  c.write(header+(chunked?chunks:fixed)+'\r\n\r\n')
  if(chunked)c.write(mb.toString(16)+'\r\n')
  c.write(payload)
  if(chunked)c.write('\r\n0\r\n\r\n')
  c.write('GET /health?empty HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n')
  const data=[]
  for await(const part of c)data.push(part)
  const bytes=Buffer.concat(data)
  const at=bytes.indexOf('\r\n\r\n')+4
  assert(at>3)
  assert.match(bytes.toString('ascii',0,at),/^HTTP\/1\.1 200 /)
  assert.match(bytes.toString('ascii',0,at),/Content-Length: 1048576\r\n/i)
  assert(payload.equals(bytes.subarray(at,at+mb)))
  assert.match(bytes.toString('ascii',at+mb),/^HTTP\/1\.1 204 /)
}
try{
  const s=await launch(file,{cwd,env,workers:4})
  try{
    for(let i=0;i<3;i++){
      const held=await Promise.all(Array.from({length:64},(_,n)=>offer(s,n%2?chunks:fixed,100)))
      await offer(s,fixed,503)
      await offer(s,chunks,503)
      const health=await s.get('/health')
      assert.equal(health.status,200)
      assert((await health.json()).ok)
      const banner=await s.get('/banner.txt')
      assert.equal(banner.status,200)
      assert((await banner.text()).length>1024)
      for(const c of held)c.destroy()
      // Wait for the server to process FINs, using the local event log as
      // a barrier rather than relying on a fixed scheduling delay.
      const until=performance.now()+3000
      while((readFileSync(env.VESSEL_LOG_FILE,'utf8').match(/"outcome":"disconnect"/g)?.length??0)<(i+1)*64){
        assert(performance.now()<until,'Upload slots were not released')
        await wait(10)
      }
      await echo(s,false)
      await echo(s,true)
    }
    const r=await s.get('/health')
    assert.equal(r.status,200)
    await r.text()
  }finally{
    for(const c of clients)c.destroy()
    await s.stop()
  }
  const rows=read(env.VESSEL_LOG_FILE)
  const metrics=read(env.VESSEL_METRICS_FILE)
  const final=[...new Map(metrics.map(r=>[r.worker,r])).values()]
  assert.equal(final.length,4)
  assert(final.every(r=>r.uploadBytes===0 && r.inputBytes===0 && r.responseBytes===0 &&
    r.active===0 && r.capacityRefusals===6 && r.droppedEvents===0),JSON.stringify(final))
  assert.equal(rows.filter(r=>r.status===503 && r.outcome==='overload').length,6)
  assert.equal(rows.filter(r=>r.outcome==='disconnect').length,192)
  assert.equal(rows.filter(r=>r.status===204).length,6)
  assert.equal(rows.filter(r=>r.status===200).length,13)
  assert.equal(rows.length,new Set(rows.map(r=>r.id)).size)
  Object.assign(report,{cancellations:192,refusals:6,successful:19,retainedBytes:0,passed:true})
}finally{
  report.ended=new Date()
  console.log(JSON.stringify(report))
  rmSync(cwd,{recursive:true,force:true})
}
