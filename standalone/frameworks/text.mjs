// Exercise the response boundary over real HTTP. Signed executables share
// one complete app payload. Vary text size, encoding, HEAD and compression
// without changing the template, data work or verification across variants.
import assert from 'node:assert/strict'
import http from 'node:http'
import {gunzipSync} from 'node:zlib'
import {join} from 'node:path'
import {order} from '../../bench/options.mjs'
import {stats,round} from '../../bench/http.mjs'
import {prepareMeter,snapshot} from '../../bench/system.mjs'
import {spread,processCost} from '../../bench/report.mjs'
import {make,save,stamp,json,digest,path,hash,label,print,replay} from '../vessel/shared.mjs'
import {area} from './setup.mjs'
import {appName,generateVessel,buildVessel} from './vessel.mjs'
import {runServer} from './server.mjs'
import {extract,switchHost} from './io.mjs'
import {evidence,saveRecord,provenance,counters,utilization} from './collect.mjs'

const handler=String.raw`export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const length = Number(params.get("n"))
  const mode = Number(params.get("m"))
  const id = params.get("id") ?? ""
  if (!/^\d{8}$/.test(id) || !Number.isInteger(length) || length < 0 || length > 16777216)
    return new Response(null, {status:400})
  const unit = ["a", "Vessel café\u0000", "海と空☀️", "🪐", "\udfffz\ud800\n"]
  const body = unit[mode].repeat(Math.ceil(length/unit[mode].length)).slice(0,length)
  return new Response(length ? id + "|" + body : "", {headers:{"content-type":"text/plain; charset=utf-8","x-ticket":id}})
}
`
const item=['a','Vessel café\u0000','海と空☀️','🪐','\udfffz\ud800\n']
const sizes=[0,1,2,3,4,127,128,255,256,510,511,512,513,1023,1024,8191,32771,65535,524289]
function expected(m,n){
  let v=''
  if(!n)return Buffer.alloc(0)
  const unit=item[m]
  for(let i=0;i<n;i+=unit.length*4096)v+=unit.repeat(Math.min(4096,Math.ceil((n-i)/unit.length)))
  return Buffer.from(v.slice(0,n))
}
function config(mode){
  const lanes=[[0,8192,2048],[1,131072,256],[2,262144,64],[3,1048576,24]]
  return {
    smoke:{rounds:1,arms:['wired','output'],clients:2,lanes:lanes.map(([m,n])=>[m,n,6])},
    study:{rounds:14,arms:['wired','output'],clients:8,lanes},
    local:{rounds:1,arms:['vessel'],clients:2,lanes:lanes.map(([m,n])=>[m,n,8])}
  }[mode]
}
function transfer(port,agent,seq,m,n,template,head=false,gzip=false){
  const ticket=String(seq).padStart(8,'0')
  const options={host:'127.0.0.1',port,agent,method:head?'HEAD':'GET',
    path:'/api/text?n='+n+'&m='+m+'&id='+ticket,headers:{'accept-encoding':gzip?'gzip':'identity'}}
  return new Promise((resolve,reject)=>{
    const start=performance.now()
    const req=http.request(options,res=>{
      const headers=res.headers,chunks=[],arrival=performance.now()
      res.on('data',buf=>chunks.push(buf))
      res.on('error',reject)
      res.on('end',()=>{
        try{
          const duration=performance.now()-start
          assert.equal(res.statusCode,200)
          assert.equal(headers['x-ticket'],ticket)
          assert.equal(headers['x-bless-engine'],'standalone')
          const data=Buffer.concat(chunks)
          const encoded=headers['content-encoding']
          const length=Number(headers['content-length'])
          const full=n?template.length+9:0
          if(gzip&&full>=1024)assert.equal(encoded,'gzip')
          else assert.equal(encoded,undefined)
          if(!encoded)assert.equal(length,full)
          if(head)assert.equal(data.length,0)
          else{
            assert.equal(data.length,length)
            const body=encoded?gunzipSync(data):data
            assert.equal(body.length,full)
            if(n){
              assert.equal(body.subarray(0,9).toString(),ticket+'|')
              assert(body.subarray(9).equals(template),'incorrect UTF-8 payload')
            }
          }
          resolve([seq,round(arrival-start),round(duration),length,req.reusedSocket])
        }catch(e){reject(e)}
      })
    })
    req.once('error',reject)
    req.setTimeout(15000,()=>req.destroy(Error('text deadline')))
    req.end()
  })
}
async function probe(port,agent){
  const passed=[]
  let seq=0
  for(let m=0;m<item.length;m++)for(const n of sizes){
    const wanted=expected(m,n)
    const methods=[[false,false],[true,false],...[0,1,1024,524289].includes(n)?[[false,true],[true,true]]:[]]
    for(const [head,gzip] of methods){
      const row=await transfer(port,agent,++seq,m,n,wanted,head,gzip)
      passed.push([m,n,head,gzip,row[3]])
    }
  }
  for(const n of [8388619,16777216-8192]){
    const wanted=expected(0,n)
    const row=await transfer(port,agent,++seq,0,n,wanted)
    passed.push([0,n,false,false,row[3]])
  }
  return passed
}
async function block(s,agent,meter,clients,rule,index,id){
  const [m,n,count]=rule
  const sample=expected(m,n)
  const wave=async size=>{
    const rows=new Array(size)
    await Promise.all(Array.from({length:clients},async(_,i)=>{
      for(let k=i;k<size;k+=clients)rows[k]=await transfer(s.port,agent,index*100000+k+size,m,n,sample)
    }))
    return rows
  }
  await wave(2*clients)
  const before=snapshot(s.pid,meter),start=counters(),clock=performance.now()
  const rows=await wave(count)
  const ms=performance.now()-clock,end=counters(),after=snapshot(s.pid,meter)
  const cost=processCost({before,after,ms})
  assert(cost.stable&&cost.processes===1)
  return {index,id,rule,bytes:sample.length+9,rows,start,end,busy:utilization(start,end),before,after,ms,cost}
}
async function collect(tag,mode,pack,session){
  const base=make(join(area,label(tag))),out=make(evidence(tag)),home=make(join(base,'home'))
  const test=config(mode)
  const r={tag,mode,test,pack,session,...provenance(),started:stamp(),handler:hash(handler),
    hosts:{},checks:{},samples:[],passed:false}
  for(const file of [import.meta.filename,join(import.meta.dirname,'io.mjs')])r.source[path(file)]=digest(file)
  const record=()=>saveRecord(out,r)
  try{
    const dir=join(base,appName),bin=join(dir,'dist',appName)
    r.input=generateVessel(pack,base,12)
    save(join(dir,'app/api/text/route.ts'),handler)
    r.build=buildVessel(dir,home,join(out,'vessel.txt'))
    const bundle=extract(bin)
    r.payload=hash(bundle.data)
    const apps={},meter=join(base,'meter')
    r.meter=prepareMeter(meter)
    for(const id of test.arms){
      if(id==='vessel')apps[id]={id,dir,home,exe:bin}
      else{
        const folder=make(join(base,id)),exe=join(folder,id)
        r.hosts[id]=switchHost(session+'-'+id,bundle,exe)
        apps[id]={id,dir:folder,home,exe}
      }
      await runServer(apps[id],async s=>{
        const agent=new http.Agent({keepAlive:true})
        try{r.checks[id]=await probe(s.port,agent)}
        finally{agent.destroy()}
      })
      record()
    }
    for(let i=0;i<test.rounds;i++)for(const id of order(test.arms,i)){
      await runServer(apps[id],async s=>{
        const agent=new http.Agent({keepAlive:true,maxSockets:test.clients})
        try{
          for(const rule of order(test.lanes,i)){
            const b=await block(s,agent,meter,test.clients,rule,i,id)
            r.samples.push(b)
            console.log(i+1,id,b.bytes,Math.round(b.cost.cpuMs*1e3/rule[2]),Math.round(b.ms),'ms')
          }
        }finally{agent.destroy()}
      })
      record()
    }
    r.passed=true
  }catch(e){r.failure=e.stack.slice(0,1200);throw e}
  finally{r.ended=stamp();record()}
}
export function score(tag){
  const out=evidence(tag),file=join(out,'run.json'),r=json(file)
  assert(r.passed&&r.tag===tag)
  replay(r.source)
  assert.deepEqual(config(r.mode),r.test)
  assert.equal(r.handler,hash(handler))
  assert.equal(digest(join(out,'vessel.txt')),r.build.log)
  const {lanes,arms,rounds}=r.test
  for(const id of arms){
    if(id!=='vessel')assert.equal(r.hosts[id].data,r.payload)
    assert.equal(r.checks[id].length,item.length*(sizes.length*2+8)+2)
    assert.deepEqual(r.checks[id],r.checks[arms[0]])
  }
  const orderUsed=Array.from({length:rounds},(_,i)=>order(arms,i).flatMap(id=>order(lanes,i).map(rule=>[i,id,rule]))).flat()
  assert.deepEqual(r.samples.map(b=>[b.index,b.id,b.rule]),orderUsed)
  let requests=0,bytes=0
  for(const b of r.samples){
    assert.equal(b.rows.length,b.rule[2])
    assert.equal(b.busy,utilization(b.start,b.end))
    assert.deepEqual(b.cost,processCost(b))
    assert(b.cost.stable&&b.cost.processes===1)
    for(const [i,[ticket,first,complete,n,reused]] of b.rows.entries()){
      assert.equal(ticket,b.index*100000+i+b.rows.length)
      assert(first>0&&complete>=first&&n===b.bytes&&reused)
      requests++;bytes+=n
    }
  }
  const rows=[]
  for(const [m,n,count] of lanes){
    const group=id=>r.samples.filter(b=>b.id===id&&b.rule[0]===m)
    const base=group(arms[0])
    for(const id of arms){
      const a=group(id),diff=fn=>a.map((b,i)=>fn(b)/fn(base[i]))
      const cpu=b=>b.cost.cpuMs*1000/count
      const ratio=fn=>({...spread(diff(fn)),wins:diff(fn).filter(x=>x<1).length})
      rows.push({id,m,n,count,bytes:a[0].bytes,cpu:spread(a.map(cpu)),cpuRatio:ratio(cpu),
        latency:spread(a.map(b=>stats(b.rows.map(t=>t[2])).p95)),timeRatio:ratio(b=>b.ms),rss:spread(a.map(b=>b.cost.rssMiB))})
    }
  }
  return {tag,run:digest(file),pack:r.pack,payload:r.payload,test:r.test,requests,bytes,
    checked:arms.reduce((n,a)=>n+r.checks[a].length,0),busy:spread(r.samples.map(t=>t.busy)),rows}
}
if(process.argv[1]===import.meta.filename){
  const [tag,mode='smoke',pack='local',session='send01']=process.argv.slice(2)
  if(!mode.startsWith('--'))await collect(tag,mode,pack,session)
  const data=score(tag),file=join(evidence(tag),'summary.json')
  if(mode==='--check')assert.deepEqual(json(file),data)
  else save(file,print(data))
  console.table(data.rows.map(b=>({id:b.id,bytes:b.bytes,cpu:b.cpu.median,time:b.timeRatio.median,ratio:b.cpuRatio.median,wins:b.cpuRatio.wins})))
}
