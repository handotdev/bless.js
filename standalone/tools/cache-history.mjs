// Behavioral control for the paired benchmark. No throughput measurements.
// A name and origin remain identical even as the loopback listener restarts.
import assert from 'node:assert/strict'
import {Agent} from 'node:http'
import {randomUUID} from 'node:crypto'
import {existsSync,mkdirSync,mkdtempSync,readdirSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {join,relative} from 'node:path'
import {root,digest,json} from '../../tests/support.mjs'
import {request,validate,validateHTML} from '../../bench/http.mjs'
import {prepareRelease} from '../bench/refresh-input.mjs'
import {configFrom} from '../bench/config.mjs'
import {machine,prepare} from '../bench/apps.mjs'
import {buildAll,withServer} from '../bench/processes.mjs'

const [label,flag]=process.argv.slice(2)
assert(label && /^[a-z0-9-]+$/.test(label))
assert(!flag||flag==='--check')
const base=join(root,'standalone/evidence/bench')
const output=join(base,label),path=join(output,'run.json')
const reference=json(join(base,'release-tuned/run.json'))
const config=configFrom(['--only=check','--engines=node,blood,standalone,next'])
const keys=520,arms=['node','blood','standalone','pool8','next']
const now=()=>new Date().toISOString()
const host='127.0.0.1'
function files(work){
  const dir=join(work,'next/.next/cache/fetch-cache')
  const rows=existsSync(dir)?readdirSync(dir,{recursive:true,withFileTypes:true})
    .filter(e=>e.isFile()).map(e=>statSync(join(e.parentPath,e.name))):[]
  const sum=f=>rows.reduce((a,s)=>a+f(s),0)
  return {files:rows.length,bytes:sum(s=>s.size),allocated:sum(s=>s.blocks*512)}
}
async function collect(){
  mkdirSync(output)
  const scratch=mkdtempSync(join(root,'.work/paired-'))
  const {work,installed}=prepareRelease(scratch)
  const data={label,started:now(),host:machine(config),config,installed,command:process.argv.slice(2),
    source:digest(import.meta.filename),workspace:relative(root,work),httpHost:host,
    fixtures:{},artifacts:{},builds:[],cases:[],passed:false}
  const save=()=>writeFileSync(path,JSON.stringify(data,null,2)+'\n')
  const seen=new Set()
  try{
    for(const target of config.targets)data.fixtures[target]=prepare(join(work,target),target,config)
    await buildAll(work,data,save)
    assert.deepEqual(data.fixtures,reference.fixtures)
    assert.equal(data.artifacts.standalone.executable.sha256,reference.artifacts.standalone.executable.sha256)
    for(const arm of arms){
      const engine=arm==='pool8'?'standalone':arm
      const prefix=randomUUID().slice(0,13)
      const item={arm,engine,prefix,started:now(),processes:[],before:files(work),rows:[]}
      data.cases.push(item)
      const launch=cb=>withServer(work,engine,arm==='pool8'?{...config,workers:8}:config,async server=>{
        const agent=new Agent({keepAlive:true,maxSockets:1})
        item.processes.push({pid:server.pid,argv:server.argv,port:server.port})
        const get=async(key,prior)=>{
          const fresh=key==='fresh',slug=fresh?'blue-hour':prefix+'-'+key
          const url=fresh?'/records/blue-hour':'/archive/'+slug
          const response=await request(server.port,url,agent,10000,{headers:{Host:host}})
          assert(!response.error,response.error)
          const id=validateHTML(response.body,slug)
          const cached=prior && id===prior?prior:undefined
          validate(response,{engine,slug,seen,cached,workload:fresh?'ssr':cached?'hit':'miss'})
          item.rows.push({key,id,header:response.headers['x-bless-cache']??null})
          return id
        }
        try{return await cb(get)}finally{agent.destroy()}
      })
      const recent=await launch(async get=>{
        await get('fresh')
        const early=await get('old')
        assert.equal(await get('old',early),early)
        for(let i=0;i<keys;i++)await get(i)
        await get('old',early)
        const newID=await get('recent')
        assert.equal(await get('recent',newID),newID)
        return newID
      })
      item.after=files(work)
      await launch(async get=>{
        const id=await get('recent',recent)
        assert.equal(await get('recent',id),id)
        await get('fresh')
      })
      item.reopened=files(work)
      item.ended=now()
      save()
      console.log(arm,item.rows.length,'requests',item.after.files-item.before.files,'new Next cache files')
    }
    data.passed=true
  }catch(err){data.error=err.stack.replaceAll(root,'.');throw err}
  finally{
    data.ended=now()
    save()
    if(data.passed)rmSync(scratch,{recursive:true,force:true})
  }
}

function verify(d){
  assert(d.passed && d.label===label && d.httpHost===host)
  assert.equal(d.source,digest(import.meta.filename))
  assert.equal(d.installed.archive,reference.installed.archive)
  assert.deepEqual(d.fixtures,reference.fixtures)
  assert.equal(d.artifacts.standalone.executable.sha256,reference.artifacts.standalone.executable.sha256)
  assert.deepEqual(d.cases.map(x=>x.arm),arms)
  const seen=new Set()
  return d.cases.map(item=>{
    const {arm,engine,rows,processes,before,after}=item
    assert.equal(engine,arm==='pool8'?'standalone':arm)
    assert(processes.length===2 && processes[0].pid!==processes[1].pid)
    assert(processes.every(p=>p.argv.includes('127.0.0.1')&&p.argv.includes('--workers')===(arm==='pool8')))
    const ms=Date.parse(item.ended)-Date.parse(item.started)
    assert(ms>0 && ms<60000,'Outside the 60 s TTL')
    assert.deepEqual(rows.map(x=>x.key),['fresh','old','old',...Array.from({length:keys},(_,i)=>i),
      'old','recent','recent','recent','recent','fresh'])
    const next=arm==='next'
    const old=rows.filter(r=>r.key==='old'),recent=rows.filter(r=>r.key==='recent')
    assert.equal(old[0].id,old[1].id)
    assert.equal(recent[0].id,recent[1].id)
    assert.equal(recent[2].id,recent[3].id)
    assert.equal(rows[0].id===rows.at(-1).id,false)
    for(const r of rows){
      const duplicate=seen.has(r.id)
      assert.match(r.id,/^[\da-f-]{36}$/)
      if(duplicate)assert(r.key==='old'||r.key==='recent')
      assert.equal(r.header,next?null:r.key==='fresh'?'fresh':duplicate?'hit':'miss')
      seen.add(r.id)
    }
    const keptOld=old[0].id===old[2].id,keptRecent=recent[0].id===recent[2].id
    return {arm,requests:rows.length,ms,keptOld,keptRecent,nextCacheFiles:after.files-before.files,
      bytes:after.bytes-before.bytes,allocated:after.allocated-before.allocated}
  })
}
if(!flag)await collect()
const result=verify(json(path)),out=join(output,'summary.json')
if(flag)assert.deepEqual(result,json(out))
else writeFileSync(out,JSON.stringify(result,null,2)+'\n',{flag:'wx'})
console.table(result)
