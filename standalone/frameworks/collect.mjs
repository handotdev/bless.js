// A single serialized driver. Never time two production servers concurrently.
// It collects the raw response traces. A separate, offline audit scores them.
import assert from 'node:assert/strict'
import {cpus,loadavg,totalmem,release} from 'node:os'
import {execFileSync} from 'node:child_process'
import {mkdirSync,readFileSync,statfsSync,writeFileSync,renameSync} from 'node:fs'
import {join,relative} from 'node:path'
import {gzipSync} from 'node:zlib'
import {setTimeout as pause} from 'node:timers/promises'
import {root} from '../../bench/fixture.mjs'
import {order} from '../../bench/options.mjs'
import {trial,round} from '../../bench/http.mjs'
import {processCost} from '../../bench/report.mjs'
import {openBrowser} from '../../bench/browser.mjs'
import {prepareMeter,identifyServer,snapshot} from '../../bench/system.mjs'
import {failures} from '../bench/trials.mjs'
import {stamp,label,files,make} from '../vessel/shared.mjs'
import {digest,area,node,json,encode} from './setup.mjs'
import {buildControl,generateControl,inventory,peers} from './projects.mjs'
import {appName,cli,buildVessel,generateVessel,inventoryVessel} from './vessel.mjs'
import {runServer} from './server.mjs'
import {interactions,preflight} from './test-app.mjs'

const framework=import.meta.dirname
export function evidence(tag){
  return join(root,'standalone/evidence/bench',label(tag))
}
const all=['vessel','next','router','start','router-node','node']
export function policy(mode){
  const preset={
    test:[1,128,64,120,1],screen:[4,1024,192,500,2],
    study:[12,10000,512,1000,12],builds:[0,0,0,0,8],
    assets:[12,10000,512,1000,0]
  }[mode]
  assert(preset,'Choose test, screen, study, builds or assets')
  const [rounds,samples,warmup,idleMs,coldRounds]=preset
  const lanes=mode==='assets'?[['static',1],['static',32],['wave',32],['json',1]]:
    [['ssr',1],['ssr',32],['json',32],['static',32]]
  return {mode,pages:100,arms:all,rounds,samples,warmup,idleMs,coldRounds,lanes}
}
export const counters=()=>{
  const totals=cpus().reduce(([idle,total],{times})=>[idle+times.idle,total+Object.values(times).reduce((a,b)=>a+b,0)],[0,0])
  return {at:stamp(),load:loadavg(),totals}
}
export const power=()=>execFileSync('/usr/bin/pmset',['-g','batt'],{encoding:'utf8'}).match(/drawing from '(.+?)'/)?.[1]??'unknown'
export const utilization=(a,b)=>round(100*(1-(b.totals[0]-a.totals[0])/(b.totals[1]-a.totals[1])))
export function provenance(){
  const input=['bench/browser.mjs','bench/http.mjs','bench/fixture.mjs','bench/system.mjs','bench/meter.c',
    'bench/report.mjs','bench/audit.mjs','bench/options.mjs','standalone/bench/trials.mjs','standalone/bench/compare.mjs',
    ...files(join(root,'bench/shared')).map(f=>'bench/shared/'+f),
    ...['setup','vessel','collect','fixture','server','projects','test-app','router-node'].map(f=>'standalone/frameworks/'+f+'.mjs')]
  const source=Object.fromEntries(input.map(f=>[f,digest(join(root,f))]))
  const toolchain=json(join(area,'next.json')).toolchain
  for(const peer of peers)assert.deepEqual(json(join(area,peer+'.json')).toolchain,toolchain)
  assert.equal(digest(node),toolchain.node)
  const machine={os:process.platform,arch:process.arch,kernel:release(),cores:cpus().length,cpu:cpus()[0].model,
    memory:totalmem(),power:power(),macOS:execFileSync('/usr/bin/sw_vers',['-productVersion'],{encoding:'utf8'}).trim(),
    driver:process.version,client:digest(process.execPath),sdk:toolchain}
  return {source,machine}
}

export function saveRecord(dir,data){
  const out=join(dir,'run.json')
  writeFileSync(out+'.part',encode(data))
  renameSync(out+'.part',out)
}
export function layout(base){
  const home=join(base,'home'),dir=join(base,appName)
  const apps={
    vessel:{id:'vessel',dir,exe:join(dir,'dist',appName),home},
    node:{id:'node',dir,cli,home},
    'router-node':{id:'router-node',dir:join(base,'router'),home}
  }
  for(const id of peers)apps[id]={id,dir:join(base,id),home}
  return apps
}
async function prepare(base,data,save){
  const apps=layout(base)
  const logs=make(join(base,'build-logs'))
  const pages=data.test.pages
  for(const id of ['vessel',...peers]){
    const app=apps[id]
    const input=id==='vessel'?generateVessel(data.pack,base,pages):generateControl(id,app.dir,pages)
    data.input[id]=input
    assert.equal(input.icon,data.input.vessel.icon)
    assert.equal(input.source.pages,pages)
    for(const [src,common] of [['catalog.server.ts','catalog.server.ts'],['style.css','style.css'],
      [id==='next'||id==='vessel'?'api/pulse/route.ts':'pulse.server.ts','route.ts']]){
      assert.equal(digest(join(app.dir,id==='start'?'src':'app',src)),digest(join(root,'bench/shared',common)))
    }
    save()
  }
  const count=data.test.mode==='builds'?data.test.coldRounds:1
  for(let index=0;index<count;index++){
    for(const id of order(['vessel',...peers],index)){
      const app=apps[id]
      for(const phase of data.test.mode==='builds'?['clean','repeat','edit','restore']:['clean']){
        const log=join(logs,[index,id,phase].join('-')+'.txt')
        const before=counters()
        const result=id==='vessel'?buildVessel(app.dir,app.home,log,phase):buildControl(id,app.dir,app.home,log,phase)
        const after=counters()
        assert.equal(result.view===data.input[id].edit,phase!=='edit')
        data.builds.push({...result,index,before,after,busy:utilization(before,after)})
        console.log('build',index+1,id,phase,Math.round(result.ms))
        save()
      }
    }
  }
  for(const id of ['vessel',...peers]){
    const inv=id==='vessel'?inventoryVessel(apps[id].dir):inventory(apps[id].dir,id)
    data.inventory[id]=inv
    save()
  }
  const nextReact=join(apps.next.dir,'node_modules/next/dist/compiled/react/cjs/react.production.js')
  const version=readFileSync(nextReact,'utf8').match(/19\.\d+\.\d+(?:-[\w.-]+)?/)?.[0]
  assert(version)
  data.input.next.compiledReact=version
  return apps
}
export async function measure(apps,data,out,base,save){
  const seen=new Set()
  const {test}=data
  for(const id of test.arms){
    const row=await preflight(apps[id],test.pages,seen)
    data.checks.push(row)
    console.log('preflight',id,row.requests+1)
    save()
  }
  if(test.coldRounds){
    const browser=await openBrowser()
    data.chrome=browser.version()
    const appearance=new Map()
    try{
      for(let index=0;index<test.coldRounds;index++)for(const id of order(test.arms,index)){
        for(const detail of order([false,true],index)){
          const before=counters()
          const row=await interactions(browser,apps[id],detail,seen)
          const after=counters()
          if(!appearance.has(row.slug))appearance.set(row.slug,row.textAndStyle)
          assert.deepEqual(row.textAndStyle,appearance.get(row.slug))
          data.browser.push({...row,index,before,after,busy:utilization(before,after)})
        }
        console.log('Chrome',index+1,id)
        save()
      }
    }finally{await browser.close()}
  }
  if(!test.rounds)return
  const meter=join(base,'meter')
  data.machine.meter=prepareMeter(meter)
  for(let index=0;index<test.rounds;index++){
    data.power.push({at:stamp(),source:power()})
    for(const id of order(test.arms,index)){
      await runServer(apps[id],async s=>{
        const read=()=>snapshot(s.pid,meter)
        const startup=read(),roles=identifyServer(s,meter)
        const before=read(),begin=performance.now()
        await pause(test.idleMs)
        const ms=round(performance.now()-begin),after=read()
        data.processes.push({id,index,roles,pid:s.pid,port:s.port,argv:s.argv,startup,ready:s.readyMs,
          idle:{before,after,ms,cost:processCost({before,after,ms})}})
        for(const [workload,concurrency] of order(test.lanes,index)){
          const start=counters(),logged=s.logged()
          const result=await trial({engine:s.engine,port:s.port,workload,concurrency,seen,
            count:test.samples,warmup:test.warmup,timeout:15000,snapshot:read})
          const end=counters(),logBytes=s.logged()-logged
          const file='samples/'+[index,id,workload,concurrency].join('-')+'.json.gz'
          const {samples,...metrics}=result
          writeFileSync(join(out,file),gzipSync(JSON.stringify(samples),{level:1}),{flag:'wx'})
          data.http.push({...metrics,index,id,start,end,busy:utilization(start,end),logBytes,cost:processCost(result),
            ...failures(samples),file,sha256:digest(join(out,file))})
          console.log(index+1,id,workload,concurrency,result.okPerSecond,result.failed)
          save()
          assert.equal(result.failed,0,result.errors?.join(' · '))
        }
      })
    }
  }
}
export async function collect(tag,pack,mode){
  const test=policy(mode)
  const space=statfsSync(area)
  assert(space.bsize*space.bavail>(3<<28)+2**31)
  const base=make(join(area,label(tag)))
  const out=make(evidence(tag))
  mkdirSync(join(out,'samples'))
  const data={tag,pack,started:stamp(),command:['node',relative(root,import.meta.filename),tag,pack,mode],test,
    ...provenance(),input:{},inventory:{},builds:[],checks:[],browser:[],processes:[],power:[],http:[],passed:false}
  const save=()=>saveRecord(out,data)
  try{
    save()
    const apps=await prepare(base,data,save)
    await measure(apps,data,out,base,save)
    data.passed=true
  }catch(error){
    data.failure=error.stack.replaceAll(root,'.').slice(0,2400)
    throw error
  }finally{data.ended=stamp();save()}
}
if(process.argv[1]===import.meta.filename)await collect(...process.argv.slice(2))
