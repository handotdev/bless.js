// Runs only in the isolated, native ARM64 Linux developer VM. This is a
// benchmark with build dependencies available. Deployment isolation is
// tested separately in the no-Node scratch images.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,existsSync,readdirSync,cpSync,copyFileSync,mkdirSync,rmSync,readlinkSync} from 'node:fs'
import {execFileSync,spawn} from 'node:child_process'
import {join,basename} from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import {Agent} from 'node:http'
import {once} from 'node:events'
import {createServer,connect} from 'node:net'
import {setTimeout as pause} from 'node:timers/promises'
import {cpus,release,loadavg,totalmem,networkInterfaces} from 'node:os'
import {common,generate} from '../../bench/fixture.mjs'
import {order} from '../../bench/options.mjs'
import {round,trial,request,validate} from '../../bench/http.mjs'
import {processCost} from '../../bench/report.mjs'
import {application} from './fixture.mjs'

const hash=buf=>createHash('sha256').update(buf).digest('hex')
const digest=f=>hash(readFileSync(f)),text=f=>readFileSync(f,'utf8'),json=f=>JSON.parse(text(f))
const stamp=()=>new Date().toISOString()
const input=json('/input/request.json'),{test}=input
const packet=async(type,data)=>{
  if(!process.stdout.write(JSON.stringify({type,data})+'\n'))await once(process.stdout,'drain')
}
assert.equal(process.platform+'-'+process.arch,'linux-arm64')
assert.equal(process.getuid(),65532)
assert.equal(process.version,'v'+input.toolchain.version)
// The VM exposes inactive tunnel interfaces as well. Reject any active
// device or address outside the container's private loopback.
const devices=readdirSync('/sys/class/net',{withFileTypes:true}).filter(f=>!f.isFile()).map(f=>f.name)
  .map(name=>({name,flags:Number(text('/sys/class/net/'+name+'/flags'))}))
const network=devices.filter(d=>d.flags&1).map(d=>d.name)
assert.deepEqual(network,['lo'])
assert.deepEqual(Object.keys(networkInterfaces()),['lo'])
const home='/tmp/home',name='listening-room',dir='/tmp/'+name,host='127.0.0.1'
const env={HOME:home,LD_LIBRARY_PATH:process.env.LD_LIBRARY_PATH,PATH:process.env.PATH,CI:'1',NO_COLOR:'1',LANG:'C.UTF-8',
  NEXT_TELEMETRY_DISABLED:'1',NITRO_TELEMETRY_DISABLED:'1',npm_config_offline:'true',
  npm_config_cache:home+'/npm',npm_config_update_notifier:'false',npm_config_userconfig:'/dev/null',
  npm_config_audit:'false',npm_config_fund:'false',npm_config_engine_strict:'true'}
const run=(cwd,program,...args)=>execFileSync(program,args,{cwd,env,timeout:420000,encoding:'utf8',
  maxBuffer:16<<20,stdio:['ignore','pipe','pipe']}).trim()
mkdirSync(home)
const clk=Number(run(home,'getconf','CLK_TCK')),page=Number(run(home,'getconf','PAGE_SIZE'))
assert(clk>=100&&page>=4096)
const machine={platform:process.platform,arch:process.arch,kernel:release(),cores:cpus().length,cpu:cpus()[0].model,
  memory:totalmem(),node:process.version,npm:run(home,'npm','--version'),client:digest(process.execPath),clk,page,
  uid:process.getuid(),devices,network,os:text('/etc/os-release').split('\n')[0]}
await packet('machine',{machine,started:stamp()})
cpSync('/input/cache',env.npm_config_cache,{recursive:true})
function tree(pid){
  const rows=[]
  for(const file of readdirSync('/proc')){
    if(!/^\d+$/.test(file))continue
    const base='/proc/'+file
    try{
      const raw=text(base+'/stat')
      const f=raw.slice(raw.lastIndexOf(')')+2).split(' ')
      if(f[0]==='Z')continue
      const [utime,stime,t0,rss]=[11,12,19,21].map(i=>Number(f[i]))
      rows.push({id:+file,parent:Number(f[1]),utime,stime,t0,rss,exe:readlinkSync(base+'/exe')})
    }catch(e){if(!['ENOENT','ESRCH','EACCES'].includes(e.code))throw e}
  }
  const live=new Set([pid])
  for(let before=0;before<live.size;){
    before=live.size
    for(const r of rows)if(live.has(r.parent))live.add(r.id)
  }
  const group=rows.filter(r=>live.has(r.id)).sort((a,b)=>a.id-b.id)
  assert.equal(group.length,live.size)
  const processes=group.map(x=>[x.id,x.parent,x.utime,x.stime,x.rss,x.t0,basename(x.exe)])
  const cpuMs=group.reduce((n,x)=>n+x.utime+x.stime,0)*1000/clk
  const rssMiB=group.reduce((n,x)=>n+x.rss,0)*page/1048576
  return {processes,cpuMs,rssMiB}
}
function identify(server,initial){
  const {pid,id,port}=server
  const rows=initial.processes
  const expected=port.toString(16).toUpperCase().padStart(4,'0')
  const entry=text('/proc/net/tcp').trim().split('\n').slice(1).map(s=>s.trim().split(/\s+/))
    .find(row=>row[1]==='0100007F:'+expected&&row[3]==='0A')
  assert(entry,'loopback listener not found')
  const sockets=[]
  for(const [owner] of rows){
    const root='/proc/'+owner+'/fd'
    for(const fd of readdirSync(root)){
      try{if(readlinkSync(join(root,fd))==='socket:['+entry[9]+']')sockets.push(owner)}
      catch(e){if(e.code!=='ENOENT')throw e}
    }
  }
  assert.equal(new Set(sockets).size,1)
  const [listener]=sockets
  if(id!=='blood'){assert.equal(rows.length,1);assert.equal(listener,pid);return {listener}}
  assert.equal(rows.length,listener===pid?2:3)
  if(listener===pid)assert(text('/proc/'+pid+'/cmdline').includes('\0--supervise\0'))
  const renderer=rows.find(([v])=>v!==pid&&v!==listener)[0]
  assert(text('/proc/'+renderer+'/cmdline').includes('renderer.mjs'))
  assert.equal(rows.find(([v])=>v===listener)[6],'vessel-linux-arm64')
  return {listener,renderer,supervisor:pid}
}
function counters(){
  const times=text('/proc/stat').split('\n')[0].trim().split(/\s+/).slice(1,9).map(Number)
  return {at:stamp(),load:loadavg(),totals:[times[3]+times[4],times.reduce((a,b)=>a+b,0)]}
}
const engine=id=>['vessel','two','four'].includes(id)?'standalone':['blood','node'].includes(id)?id:'next'
const rootOf=id=>engine(id)!=='next'?dir:'/tmp/'+(id==='router-node'?'router':id)
function prepare(id){
  const area=rootOf(id)
  let source,install
  if(id==='vessel'){
    run('/tmp','tar','-xzf','/input/create-vessel.tgz')
    install=run('/tmp','node','package/bin/create-vessel.mjs',name,'--offline')
    assert.equal(digest(join(area,'vendor/vesseljs.tgz')),input.identity.archive)
    for(const f of ['public','app'])rmSync(join(area,f),{recursive:true})
    source=generate('bless',test.pages,area)
    const app=join(area,'app')
    for(const f of readdirSync(app,{recursive:true,withFileTypes:true}).filter(f=>f.isFile())){
      const file=join(f.parentPath,f.name)
      writeFileSync(file,text(file).replaceAll('from "blessjs"','from "vesseljs"'))
    }
    copyFileSync('/input/bench/bless/tsconfig.json',join(area,'tsconfig.json'))
  }else{
    mkdirSync(area)
    if(id==='next'){
      for(const file of ['package.json','tsconfig.json','next.config.mjs']){
        const src='/input/bench/next/'+file
        if(existsSync(src))copyFileSync(src,join(area,file))
      }
      source=generate('next',test.pages,area)
    }else{
      source=application(id,test.pages,area)
      if(id==='router')copyFileSync(join(import.meta.dirname,'router-node.mjs'),join(area,'router-node.mjs'))
    }
    const lock=id==='next'?'/input/bench/next/package-lock.json':join(import.meta.dirname,'locks',id+'.json')
    assert.equal(digest(lock),input.identity.locks[id])
    copyFileSync(lock,join(area,'package-lock.json'))
    install=run(area,'npm','ci','--ignore-scripts','--offline','--no-fund','--no-audit')
  }
  writeFileSync(join(area,'public/favicon.ico'),Buffer.from(input.icon,'hex'),{flag:'wx'})
  const views=id==='start'?'src':'app'
  for(const f of ['catalog.server.ts','style.css'])assert.equal(text(join(area,views,f)),common(f))
  const pkg=json(join(area,'package.json')),versions={}
  for(const [dep,v] of Object.entries({...pkg.dependencies,...pkg.devDependencies})){
    const got=json(join(area,'node_modules',dep,'package.json')).version
    if(!v.startsWith('file:'))assert.equal(v,got)
    versions[dep]=got
  }
  const command=['npm','run','build',...id==='vessel'?['--','--standalone']:[]]
  const before=performance.now()
  const log=run(area,...command)
  const result={id,source,versions,install,command,log,ms:performance.now()-before,
    view:digest(join(area,views,'view.tsx')),lock:digest(join(area,'package-lock.json'))}
  if(id==='vessel'){
    const info=json(join(dir,'.vessel/build/standalone.json'))
    assert.equal(info.target,'linux-arm64')
    assert.equal(info.hostSha256,input.identity.host)
    assert.equal(info.sha256,digest(join(dir,'dist',name)))
    const marker=json(join(dir,'.vessel/build/manifest.json'))
    assert.equal(marker.routes.length,test.pages+1)
    const browser=marker.assets.map(a=>[a.path,digest(join(dir,'.vessel/build',a.file))])
    result.binary={sha256:info.sha256,bytes:info.bytes,host:info.hostSha256,browser:hash(JSON.stringify(browser,null,2)+'\n')}
  }
  return result
}
function command(id,port){
  const address=['--host',host,'--port',String(port)]
  if(id==='next')return ['node','node_modules/next/dist/bin/next','start','--hostname',host,'--port',String(port)]
  if(id==='router')return ['node','node_modules/@react-router/serve/bin.cjs','build/server/index.js']
  if(id==='router-node')return ['node','router-node.mjs']
  if(id==='start')return ['node','.output/server/index.mjs']
  if(id==='blood'||id==='node')return ['node','node_modules/vesseljs/bin/vessel.mjs','start','--engine',id,...address]
  return ['./'+name,...address,...id==='vessel'?[]:['--workers',id==='two'?'2':'4']]
}
async function serve(id,fn){
  const socket=createServer()
  socket.listen(0,host)
  await once(socket,'listening')
  const {port}=socket.address()
  await new Promise(resolve=>socket.close(resolve))
  const argv=command(id,port),direct=argv[0]!== 'node'
  const opts={cwd:direct?join(dir,'dist'):rootOf(id),detached:true,stdio:['ignore','pipe','pipe'],
    env:direct?{PATH:'',HOME:home,NODE_ENV:'production'}:{...env,NODE_ENV:'production',PORT:String(port),
      HOST:host,NITRO_PORT:String(port),NITRO_HOST:host}}
  const start=performance.now(),child=spawn(argv[0],argv.slice(1),opts)
  let log='',logs=0,closed=false
  const record=data=>{logs+=data.length;log=(log+data).slice(-2000)}
  child.stderr.on('data',record)
  child.stdout.on('data',record)
  const done=once(child,'exit').then(([code,signal])=>{closed=true;return {code,signal}})
  const accepting=()=>new Promise(resolve=>{
    const c=connect(port,host,()=>{c.destroy();resolve(true)})
    c.on('error',()=>resolve(false))
    c.setTimeout(200,()=>{c.destroy();resolve(false)})
  })
  try{
    while(!await accepting()){
      if(closed||performance.now()-start>60000)throw Error('server not listening')
      await pause(3)
    }
    await fn({id,argv,pid:child.pid,port,engine:engine(id),readyMs:performance.now()-start,logged:()=>logs})
    if(closed)throw Error('server exited early')
  }catch(e){throw Error(id+' '+e.stack+'\n'+log)}
  finally{
    if(!closed)child.kill('SIGTERM')
    const alarm=setTimeout(()=>{if(!closed)process.kill(-child.pid,'SIGKILL')},10000)
    const result=await done
    clearTimeout(alarm)
    assert.notEqual(result.signal,'SIGKILL','forced termination')
  }
}
const seen=new Set()
async function check(s){
  const agent=new Agent({maxSockets:1,keepAlive:true})
  let requests=0
  const one=async(url,workload,slug,cached)=>{
    const r=await request(s.port,url,agent,15000)
    if(r.error)throw Error(url+' '+r.error)
    const serial=validate(r,{engine:s.engine,workload,slug,seen,cached})
    requests++
    return {id:serial,bytes:r.bytes,slug}
  }
  try{
    await one('/','ssr','index')
    for(let n=0;n<2;n++){
      await one('/records/blue-hour','ssr','blue-hour')
      await one('/api/pulse','json')
    }
    await one('/poster.svg','static')
    await one('/wave.svg','wave')
    const key=randomUUID().slice(0,16)
    const miss=await one('/archive/'+key,'miss',key)
    await one('/archive/'+key,'hit',key,miss.id)
    await one('/archive/'+key+'x','miss',key+'x')
    for(let n=1;n<=test.pages-3;n++){
      const slug='r'+String(n).padStart(4,'0')
      await one('/sets/'+slug,'ssr',slug)
    }
    const slug='after-'+randomUUID()
    const extra=await one('/records/'+slug,'ssr',slug)
    await packet('check',{framework:s.id,pid:s.pid,argv:s.argv,port:s.port,pages:test.pages,engine:s.engine,
      verified:true,requests:requests-1,extra})
  }finally{agent.destroy()}
}
for(const id of new Set(test.arms.map(id=>engine(id)==='next'?(id==='router-node'?'router':id):'vessel'))){
  console.error('Building',id)
  await packet('build',prepare(id))
}
for(const id of test.arms){
  console.error('Checking',id)
  await serve(id,check)
}
for(let index=0;index<test.rounds;index++){
  await packet('round',{index,at:stamp()})
  for(const id of order(test.arms,index)){
    await serve(id,async s=>{
      const read=()=>tree(s.pid)
      const startup=read(),roles=identify(s,startup),before=read(),clock=performance.now()
      await pause(test.idleMs)
      const ms=round(performance.now()-clock),after=read()
      await packet('process',{id,index,roles,pid:s.pid,port:s.port,argv:s.argv,startup,ready:s.readyMs,
        idle:{before,after,ms,cost:processCost({before,after,ms})}})
      for(const [workload,concurrency] of order(test.lanes,index)){
        const start=counters(),logged=s.logged()
        const result=await trial({engine:s.engine,port:s.port,workload,concurrency,count:test.samples,
          warmup:test.warmup,seen,timeout:15000,snapshot:read})
        const end=counters(),logBytes=s.logged()-logged
        const {samples,...info}=result
        const raw=gzipSync(JSON.stringify(samples),{level:1})
        await packet('http',{row:{...info,index,id,start,end,logBytes,cost:processCost(result),
          sha256:hash(raw)},raw:raw.toString('base64')})
        assert.equal(result.failed,0,result.errors?.join(', '))
      }
    })
  }
}
await packet('complete',{ended:stamp(),passed:true})
