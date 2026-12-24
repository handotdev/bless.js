// Runs only inside the offline Linux developer VM. Build each control
// locally and send measurements out via stdout. Only /tmp is writable.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {cpSync,existsSync,readdirSync,readlinkSync,renameSync} from 'node:fs'
import {cpus,loadavg,networkInterfaces,release,totalmem} from 'node:os'
import {basename,join} from 'node:path'
import {inventory} from '../frameworks/projects.mjs'
import {runServer} from '../frameworks/server.mjs'
import {customers} from '../frameworks/store-traffic.mjs'
import {adapt,checkAdaptation,framework,key} from '../frameworks/storefront.mjs'
import {copy,digest,files,hash,json,make,print,root,save,stamp,text} from '../vessel/shared.mjs'
import {depRoot,environment,lock,meta,node} from './store-linux-tools.mjs'
import {measureStores,verifyStore} from './store-requests.mjs'

assert.equal(root,'/input')
assert.equal(process.platform+'-'+process.arch,'linux-arm64')
assert.equal(process.getuid(),65532)
assert.deepEqual(Object.keys(networkInterfaces()),['lo'])
const input=json('/input/request.json')
const {config,identity,toolchain,source,binary}=input
const home=make('/tmp/home'),env=environment(home)
const run=(cwd,cmd,...args)=>execFileSync(cmd,args,{cwd,env,encoding:'utf8',timeout:420000,maxBuffer:16<<20}).trim()
const packet=async (type,data)=>{
  if(!process.stdout.write(JSON.stringify({type,data})+'\n'))await once(process.stdout,'drain')
}
const clk=Number(run(home,'getconf','CLK_TCK')),page=Number(run(home,'getconf','PAGE_SIZE'))
assert(clk>=100&&page>=4096)
assert.equal(process.version,'v'+toolchain.version)
assert.equal(digest(join(root,toolchain.archive)),toolchain.sha256)
assert.equal(digest(join(env.LD_LIBRARY_PATH,identity.atomic.name)),identity.atomic.sha256)
const machine={os:process.platform,arch:process.arch,driver:process.version,kernel:release(),
  cores:cpus().length,memory:totalmem(),cpu:cpus()[0].model,uid:process.getuid(),network:Object.keys(networkInterfaces()),
  clk,page,sdk:{version:toolchain.version,hash:toolchain.sha256,node:digest(node),npm:run(home,'npm','--version')}}
await packet('machine',machine)

// A single production process per arm. Check its executable and reject
// child processes so that CPU and resident memory cannot be understated.
function snapshot(pid){
  const base='/proc/'+pid
  const row=text(base+'/stat')
  const fields=row.slice(row.lastIndexOf(')')+2).split(' ')
  assert.notEqual(fields[0],'Z')
  const [user,system,start,pages]=[11,12,19,21].map(i=>Number(fields[i]))
  const image=basename(readlinkSync(base+'/exe'))
  for(const tid of readdirSync(base+'/task')){
    try{assert.equal(text(base+'/task/'+tid+'/children').trim(),'')}
    catch(e){if(e.code!=='ENOENT')throw e}
  }
  return {processes:[[pid,user,system,start,pages,image]],cpuMs:(user+system)*1000/clk,rssMiB:pages*page/1048576}
}
function counters(){
  const times=text('/proc/stat').split('\n')[0].trim().split(/\s+/).slice(1,9).map(Number)
  return {at:stamp(),load:loadavg(),totals:[times[3]+times[4],times.reduce((a,b)=>a+b,0)]}
}
cpSync('/input/cache',env.npm_config_cache,{recursive:true})
for(const id of ['next','router','start']){
  const dir=make(depRoot(id))
  save(join(dir,'package.json'),print(meta(id)))
  copy(lock(id),join(dir,'package-lock.json'))
  run(dir,'npm','ci','--offline','--ignore-scripts','--engine-strict','--no-fund','--no-audit')
  assert.equal(digest(join(dir,'package-lock.json')),identity.locks[id])
}

const build=make('/tmp/shop')
const name='record-shop'
const app=join(build,name)
assert.equal(digest('/input/create-vessel.tgz'),identity.generator)
run(build,'tar','-xzf','/input/create-vessel.tgz')
run(build,'node','package/bin/create-vessel.mjs',name,'--offline')
assert.equal(digest(join(app,'vendor/vesseljs.tgz')),identity.archive)
for(const dir of ['app','lib','public','tsconfig.json']){
  const current=join(app,dir)
  if(existsSync(current))renameSync(current,join(build,'starter-'+dir))
}
for(const [file,expected] of Object.entries(source.rows)){
  const dst=join(app,file)
  if(/^(app\/|lib\/|public\/|tsconfig\.json$)/.test(file)){
    const src=join(root,'examples/shop',file)
    if(!/\.tsx?$/.test(file))copy(src,dst)
    else{
      let body=text(src).replaceAll(/(['"])blessjs(?=['"/])/g,'$1vesseljs')
      if(file==='lib/catalog.server.ts')body=body.replace('process.env.BLESS_SHOP_DB ??','process.env.VESSEL_SHOP_DB ?? process.env.BLESS_SHOP_DB ??')
      save(dst,body)
    }
  }
  assert.equal(digest(dst),expected,file)
}
assert.deepEqual(files(app,f=>f==='node_modules'),Object.keys(source.rows).sort())
assert.equal(hash(JSON.stringify(source.rows)),source.sha256)
run(app,'npm','run','build','--','--standalone')
const exe=join(app,'dist',name)
assert.equal(digest(exe),binary,'Standalone output differs from alpha.2')
const path=join(app,'.vessel/build/manifest.json'),first=json(path)
const apps={node:{id:'node',dir:app,cli:'node_modules/vesseljs/bin/vessel.mjs',home}}
for(const workers of [1,8]){
  const id=workers===1?'vessel':'vessel8'
  const dir=make('/tmp/'+id)
  apps[id]={id:'vessel',dir,exe:copy(exe,join(dir,name)),workers,home}
  assert.equal(digest(apps[id].exe),binary)
}
run(app,'npm','run','build')
const second=json(path)
for(const f of ['id','assets','routes'])assert.deepEqual(first[f],second[f])
const output=make('/tmp/controls')
const controls={}
for(const id of config.arms.filter(framework)){
  const dir=join(build,id)
  const control=adapt(id,dir,output)
  checkAdaptation(control,output,source)
  controls[id]=control
  apps[id]={id:key(id),dir,home}
  await packet('control',{control,log:text(join(output,id+'.txt'))})
}
async function serve(app,phase,fn){
  const db=join(app.dir,'.data')
  assert(!existsSync(db))
  const expected=await runServer(app,fn)
  const sessions=verifyStore(app.dir,expected)
  renameSync(db,join(output,'done-'+phase))
  return sessions
}
const checks={}
for(const id of config.arms){
  const sessions=await serve(apps[id],'preflight-'+id,async s=>{
    const customers2=customers(s,2)
    try{
      await customers2.init()
      await Promise.all([0,1].map(async i=>{
        const start=performance.now()
        for(let k=0;k<10;k++)await customers2.step(i,start)
      }))
      return await customers2.check()
    }finally{customers2.close()}
  })
  assert.equal(sessions,2)
  checks[id]={sessions,steps:20}
}
await packet('prepared',{checks,inputs:source.sha256,binary,warmed:stamp()})
await measureStores({config,apps,serve,snapshot,counters,
  onBlock:(row,bytes)=>packet('block',{row,raw:bytes.toString('base64')}),
  onServer:s=>packet('server',s)})
for(const [id,c] of Object.entries(controls))assert.deepEqual(inventory(apps[id].dir,framework(id)),c.output)
for(const id of ['vessel','vessel8'])assert.equal(digest(apps[id].exe),binary)
await packet('passed',{ended:stamp()})
