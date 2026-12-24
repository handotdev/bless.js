// Run against just the packaged local stress fixture, in the same guest.
import assert from 'node:assert/strict'
import {createHash,randomBytes,randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {createConnection} from 'node:net'
import {once} from 'node:events'
import {setTimeout as pause} from 'node:timers/promises'
import {launch} from './service.mjs'

const [app,version]=process.argv.slice(2)
const sha256=createHash('sha256').update(readFileSync(app)).digest('hex')
assert(['release','early'].includes(version))
const target=process.platform+'-'+process.arch
const trial={sha256,target,version,rounds:[],node:process.version}
const groups=32,lanes=32,depth=8
async function one(workers){
  const s=await launch(app,{workers,env:{VESSEL_EARLY_REPORT:'1'}})
  const seen=new Set(),live=new Set()
  const nonce=randomUUID()
  const result={workers,pipes:0,replies:0,disconnects:0,sizes:[],checks:0}
  const frame=(id,last,query='')=>[
    'GET /health'+query+' HTTP/1.1','Host: 127.0.0.1:'+s.port,'Cookie: ticket='+id,
    'Connection: '+(last?'close':'keep-alive'),'',''
  ].join('\r\n')
  function owner(id,v){
    assert.equal(v.ok,true)
    assert.equal(v.cookie,'ticket='+id)
    assert.match(v.id,/^[a-f0-9-]{36}$/)
    assert(!seen.has(v.id))
    seen.add(v.id)
  }
  function socket(){
    const c=createConnection(s.port,'127.0.0.1')
    live.add(c)
    c.on('close',()=>live.delete(c))
    c.setTimeout(8000,()=>c.destroy(Error('Reader timed out')))
    return c
  }
  async function disconnect(id){
    const c=socket()
    const done=once(c,'close')
    await once(c,'connect')
    c.write(frame(id,false,'?wait=12'))
    // Close during an ordinary async request. The server may observe
    // the disconnect before or after it has accepted the request.
    await pause(1)
    c.destroy()
    await done
    result.disconnects++
  }
  async function pipeline(id){
    const c=socket()
    const values=Array.from({length:depth},(_,i)=>id+'-'+i)
    const all=values.map((val,i)=>frame(val,i===depth-1,i===0?'?wait=1':'')).join('')
    const slices=[]
    c.write(all)
    for await(const b of c)slices.push(b)
    const raw=Buffer.concat(slices)
    let head=0
    for(const val of values){
      const end=raw.indexOf('\r\n\r\n',head)
      assert(end>head)
      const headers=raw.toString('latin1',head,end)
      assert.match(headers,/^HTTP\/1\.1 200 /)
      const lengths=[...headers.matchAll(/^Content-Length:\s*(\d+)\s*$/gim)]
      assert.equal(lengths.length,1)
      head=end+4+Number(lengths[0][1])
      assert(head<=raw.length)
      owner(val,JSON.parse(raw.toString('utf8',end+4,head)))
      result.replies++
    }
    assert.equal(head,raw.length)
    result.pipes++
  }
  async function health(i){
    const id=nonce+'-live-'+i
    const reply=await s.get('/health',{headers:{Cookie:'ticket='+id}})
    assert.equal(reply.status,200)
    owner(id,await reply.json())
    result.checks++
  }
  try{
    for(let index=0;index<groups;index++){
      const ids=Array.from({length:lanes},(_,i)=>nonce+'-'+index+'-'+i)
      await Promise.all(ids.map(k=>disconnect('gone-'+k)))
      await Promise.all(ids.map(k=>pipeline('stay-'+k)))
      await health(index)
    }
    for(const n of [1,32768,65536,262144,1048576]){
      const bytes=randomBytes(n)
      const r=await s.get('/health',{method:'POST',body:bytes})
      assert.equal(r.status,200)
      assert.deepEqual(Buffer.from(await r.arrayBuffer()),bytes)
      result.sizes.push(n)
    }
    await pause(25)
    await health(groups)
  }catch(error){
    console.error(s.logs())
    throw error
  }finally{
    for(const c of live)c.destroy()
    await s.stop()
  }
  assert.equal(seen.size,groups*(lanes*depth+1)+1)
  result.unique=seen.size
  const reports=s.logs().split('\n').filter(line=>line.startsWith('Vessel writes:'))
  assert.equal(reports.length,version==='early'?1:0)
  if(reports.length)result.counts=reports[0].split(' ').slice(2).map(Number)
  return result
}
for(const n of [1,8])trial.rounds.push(await one(n))
console.log(JSON.stringify(trial))
