// Linux ARM64. One app and one HTTP/1.1 load process, isolated from external traffic.
import {readFileSync,readdirSync,readlinkSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {spawn,execFileSync} from 'node:child_process'
import {cpus,release,networkInterfaces,totalmem} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {setTimeout as pause} from 'node:timers/promises'
import {Agent} from 'node:http'
import {createServer} from 'node:net'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {request,validate} from '../http.mjs'
const mode=process.argv[2]
assert(['pilot','study'].includes(mode))
assert.equal(process.getuid(),65532)
assert.deepEqual(Object.keys(networkInterfaces()),['lo'])
assert.equal(process.arch,'arm64')
assert.equal(process.version,'v26.15.1')
const text=f=>readFileSync(f,'utf8'),json=f=>JSON.parse(text(f))
const sha=b=>createHash('sha256').update(b).digest('hex')
const host='127.0.0.1',addr=['--host',host,'--port']
const commands={
 standalone:port=>['./dist/listening-room',...addr,port],
 next:port=>['node','node_modules/next/dist/bin/next','start','--hostname',host,'--port',port],
 router:()=>['node','router-node.mjs'],
 vessel:port=>['node','node_modules/vessel-react/bin/vessel.mjs','start',...addr,port],
 pages:port=>commands.next(port),
 start:()=>['node','.output/server/index.mjs']
}
const ids=Object.keys(commands)
const configs=[
 {tag:'ssr32',clients:32,count:10000,warm:1024},
 {tag:'ssr1',clients:1,count:2000,warm:256},
 {tag:'json32',clients:32,count:5000,warm:512},
 {tag:'svg32',clients:32,count:5000,warm:512},
 {tag:'vary32',clients:32,seconds:2,warm:1024},
 {tag:'paced',clients:32,count:1200,warm:256,rate:500}
]
const rounds=mode==='study'?12:1
// Balanced Williams orders, two complete periods with different neighbour pairs.
function order(items,i){
 const seq=[0,1,5,2,4,3],base=i<6?items:[items[3],items[1],items[4],items[0],items[5],items[2]]
 return seq.map(k=>base[(k+i)%6])
}
const ticks=+execFileSync('getconf',['CLK_TCK']),page=+execFileSync('getconf',['PAGE_SIZE'])
function snapshot(pid){
 const rows=[]
 for(const f of readdirSync('/proc').filter(s=>/^\d+$/.test(s))){
  try{
   const st=text('/proc/'+f+'/stat'),v=st.slice(st.lastIndexOf(')')+2).split(' ')
   if(v[0]!=='Z')rows.push({pid:+f,parent:+v[1],ticks:+v[11]+ +v[12],pages:+v[21],start:+v[19],exe:readlinkSync('/proc/'+f+'/exe').split('/').pop()})
  }catch(e){if(!['EACCES','ENOENT','ESRCH'].includes(e.code))throw e}
 }
 const tree=new Set([pid])
 for(let old=0;old!==tree.size;){old=tree.size;for(const row of rows)if(tree.has(row.parent))tree.add(row.pid)}
 const family=rows.filter(r=>tree.has(r.pid)).sort((a,b)=>a.pid-b.pid)
 assert.equal(family.length,tree.size)
 return family
}
async function emit(obj){
 if(!process.stdout.write(JSON.stringify(obj)+'\n'))await once(process.stdout,'drain')
}
const stamp=()=>new Date().toISOString()
const engine=id=>id==='standalone'?'standalone':id==='vessel'?'blood':'next'
async function server(id,index,run){
 const s=createServer()
 s.listen(0,host);await once(s,'listening')
 const {port}=s.address();await new Promise(ok=>s.close(ok))
 const cmd=commands[id](String(port))
 const env={...process.env,NODE_ENV:'production',HOST:host,PORT:String(port),NITRO_HOST:host,NITRO_PORT:String(port)}
 const origin=performance.now()
 const proc=spawn(cmd[0],cmd.slice(1),{detached:true,cwd:'/tmp/apps/'+id,
  env:id==='standalone'?{HOME:'/tmp/home',PATH:'',NODE_ENV:'production'}:env,stdio:['ignore','pipe','pipe']})
 let logs='',exited=false
 const log=b=>{logs=(logs+b).slice(-2200)}
 proc.stdout.on('data',log);proc.stderr.on('data',log)
 const ended=once(proc,'exit').then(([code,signal])=>{exited=true;return {code,signal}})
 try{
  let r
  do{
   await pause(5)
   if(exited||performance.now()-origin>30000)throw Error('startup failed')
   r=await request(port,'/records/blue-hour',false,15000)
  }while(r.error==='connect ECONNREFUSED 127.0.0.1:'+port)
  const firstMs=performance.now()-origin
  if(r.error)throw Error(r.error)
  const seen=new Set()
  validate(r,{engine:engine(id),workload:'ssr',slug:'blue-hour',seen})
  const initial=snapshot(proc.pid)
  assert.equal(initial.length,id==='vessel'?3:1)
  await emit({kind:'process',index,id,cmd,initial,firstMs,firstBytes:r.bytes,headers:r.headers,started:stamp()})
  await run({id,index,pid:proc.pid,port,seen})
  assert(!exited)
 }catch(e){console.error(id,logs);throw e}
 finally{
  if(!exited)proc.kill('SIGTERM')
  const alarm=setTimeout(()=>{if(!exited)process.kill(-proc.pid,'SIGKILL')},8000)
  const result=await ended;clearTimeout(alarm)
  assert.notEqual(result.signal,'SIGKILL')
 }
}
async function measure(s,cfg){
 const {id,index,pid,port}=s,{tag,clients,rate}=cfg
 const work=tag==='json32'?'json':tag==='svg32'?'static':'ssr'
 const varied=tag==='vary32'||tag==='paced'
 const agent=new Agent({keepAlive:true,maxSockets:clients,maxFreeSockets:clients})
 const n=mode==='pilot'&&!cfg.seconds?128:cfg.count,warm=mode==='pilot'?64:cfg.warm
 const rows=[],seen=s.seen
 let totalBytes=0,reused=0,maxInflight=0
 async function one(i,record,zero){
  const slug=varied?'track-'+String(i%1000).padStart(4,'0'):'blue-hour'
  const path=work==='static'?'/poster.svg':work==='json'?'/api/pulse':'/records/'+slug
  const r=await request(port,path,agent,10000)
  if(r.error)throw Error(r.error)
  validate(r,{engine:engine(id),slug,workload:work,seen})
  if(!(r.ttfb>0&&r.ttfb<=r.total&&r.total<10000))throw Error('invalid interval')
  if(record){
   reused+=+r.reused;totalBytes+=r.bytes
   rows[i]=[Math.round((r.start-zero)*1000),Math.round(r.ttfb*1000),Math.round(r.total*1000),r.bytes,+r.reused]
  }
 }
 async function closed(count,record,zero){
  let cursor=0
  await Promise.all(Array.from({length:clients},async()=>{
   while(count?cursor<count:performance.now()<zero+cfg.seconds*1000)await one(cursor++,record,zero)
  }))
 }
 async function paced(zero){
  const pending=[]
  let active=0,err
  for(let i=0;i<n;i++){
   const target=zero+i*1000/rate
   while(performance.now()<target)await pause(Math.max(0,target-performance.now()))
   if(err)throw err
   maxInflight=Math.max(maxInflight,++active)
   pending.push(one(i,true,zero).catch(e=>{err=e}).finally(()=>active--))
  }
  await Promise.all(pending)
  if(err)throw err
 }
 try{
  await closed(warm,false,0)
  const before=snapshot(pid),at=stamp(),zero=performance.now()
  if(rate)await paced(zero)
  else await closed(n,true,zero)
  const ms=performance.now()-zero,after=snapshot(pid)
  assert.deepEqual(after.map(r=>[r.pid,r.start]),before.map(r=>[r.pid,r.start]))
  if(n)assert.equal(rows.length,n)
  assert(rows.length>0&&rows.every(Boolean))
  const data=Buffer.alloc(rows.length*20)
  for(const [i,row] of rows.entries())for(let j=0;j<5;j++)data.writeUInt32LE(row[j],20*i+4*j)
  const blob=gzipSync(data,{level:1})
  await emit({kind:'block',id,index,tag,clients,at,ms,before,after,n:rows.length,warm,reused,totalBytes,maxInflight,
   failed:0,digest:sha(blob),samples:blob.toString('base64')})
 }finally{agent.destroy()}
}
const builds={}
for(const id of ids){
 const dir='/tmp/apps/'+id,lock=json(dir+'/package-lock.json'),p=json(dir+'/package.json')
 const versions=Object.fromEntries(Object.keys(p.dependencies).map(dep=>[dep,json(dir+'/node_modules/'+dep+'/package.json').version]))
 for(const [name,v] of Object.entries(versions))assert.equal(v,lock.packages['node_modules/'+name].version)
 const loader=sha(readFileSync(dir+(id==='start'?'/src':'/app')+'/catalog.server.ts'))
 assert.equal(loader,sha(readFileSync('/input/bench/shared/catalog.server.ts')))
 builds[id]={versions,loader,lock:sha(readFileSync(dir+'/package-lock.json'))}
}
builds.standalone.host=json('/tmp/apps/standalone/node_modules/vessel-react/bin/standalone/linux-arm64/host.json')
builds.standalone.binary=sha(readFileSync('/tmp/apps/standalone/dist/listening-room'))
await emit({kind:'start',mode,rounds,configs,ids,builds,node:process.version,cpu:cpus()[0].model,cores:cpus().length,mem:totalmem(),kernel:release(),ticks,page,started:stamp(),worker:sha(readFileSync(import.meta.filename))})
for(let index=0;index<rounds;index++){
 for(const id of order(ids,index)){
  console.error(stamp(),index+1,id)
  await server(id,index,async s=>{
   if(index===0&&mode==='pilot'){
    const a=new Agent({keepAlive:true})
    for(let i=1;i<=97;i++){
     const slug='r'+String(i).padStart(4,'0')
     validate(await request(s.port,'/sets/'+slug,a),{engine:engine(id),workload:'ssr',slug,seen:s.seen})
    }
    a.destroy()
   }
   for(const cfg of order(configs,index))await measure(s,cfg)
  })
 }
}
await emit({kind:'complete',ended:stamp()})
