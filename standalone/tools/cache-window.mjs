// Does the ID survive past the data lifetime? Exercise the exact public
// route in the 100-page app without the throughput driver's cache premise.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join,relative} from 'node:path'
import {setTimeout as pause} from 'node:timers/promises'
import {Agent} from 'node:http'
import {root,json,digest} from '../../tests/support.mjs'
import {request,validate,validateHTML} from '../../bench/http.mjs'
import {configFrom} from '../bench/config.mjs'
import {machine,prepare} from '../bench/apps.mjs'
import {buildAll,withServer} from '../bench/processes.mjs'
import {prepareRelease} from '../bench/refresh-input.mjs'

const [label,flag]=process.argv.slice(2)
assert(label&&/^[a-z0-9-]+$/.test(label)&&(!flag||flag==='--check'))
const dir=join(root,'standalone/evidence/bench')
const ref=json(join(dir,'release-tuned/run.json'))
const out=join(dir,label),file=join(out,'run.json')
const arms=['node','blood','standalone','pool8','next']
const host='127.0.0.1'
const offsets=[0,200,5000,30000,55000,58500,61000,61100,61500,63000,66000]
const keys=3
const asJSON=x=>JSON.stringify(x,null,2)+'\n'
const now=()=>new Date().toISOString()
const engine=a=>a==='pool8'?'standalone':a
async function collect(){
  mkdirSync(out)
  const config=configFrom(['--only=check','--engines=node,blood,standalone,next'])
  const scratch=mkdtempSync(join(root,'.work/paired-'))
  const {work,installed}=prepareRelease(scratch)
  const data={started:now(),source:digest(import.meta.filename),label,config,installed,host:machine(config),
    workspace:relative(root,work),requestHost:host,offsets,keys,fixtures:{},artifacts:{},builds:[],runs:[],passed:false}
  const save=()=>writeFileSync(file,asJSON(data))
  const servers=new Map(),seen=new Set()
  async function visit(arm){
    const server=servers.get(arm)
    const agent=new Agent({keepAlive:true,maxSockets:keys})
    const visit={arm,argv:server.argv,port:server.port,pid:server.pid,started:now(),sets:[]}
    data.runs.push(visit)
    async function sample(){
      const slug=randomUUID().slice(0,12)+'-000000'
      const entries=[]
      visit.sets.push({slug,entries})
      const start=performance.now()
      for(const offset of offsets){
        const delay=start+offset-performance.now()
        if(delay>0)await pause(Math.ceil(delay))
        const at=performance.now()-start
        const r=await request(server.port,'/archive/'+slug,agent,10000,{headers:{Host:host}})
        assert(!r.error,r.error)
        const done=performance.now()-start
        const id=validateHTML(r.body,slug)
        const cached=id===entries.at(-1)?.id?id:undefined
        validate(r,{engine:server.engine,slug,seen,workload:cached?'hit':'miss',cached})
        entries.push({offset,at,done,id,status:r.status,header:r.headers['x-bless-cache']??null})
      }
    }
    try{
      const result=await Promise.allSettled(Array.from({length:keys},sample))
      for(const r of result)if(r.status==='rejected')throw r.reason
      visit.finished=now()
      console.log(arm,'checked',keys,'keys over',offsets.at(-1),'ms')
    }finally{agent.destroy();save()}
  }
  async function start(i){
    if(i===arms.length){
      const all=await Promise.allSettled(arms.map(visit))
      for(const r of all)if(r.status==='rejected')throw r.reason
      return
    }
    const arm=arms[i]
    await withServer(work,engine(arm),arm==='pool8'?{...config,workers:8}:config,async s=>{
      servers.set(arm,s)
      await start(i+1)
    })
  }
  try{
    for(const target of config.targets)data.fixtures[target]=prepare(join(work,target),target,config)
    await buildAll(work,data,save)
    assert.deepEqual(data.fixtures,ref.fixtures)
    assert.equal(data.artifacts.standalone.executable.sha256,ref.artifacts.standalone.executable.sha256)
    await start(0)
    data.passed=true
  }catch(e){data.failure=e.stack.replaceAll(root,'.');throw e}
  finally{data.ended=now();save();if(data.passed)rmSync(scratch,{recursive:true,force:true})}
}

function replay(data){
  assert(data.label===label && data.passed && data.ended>data.started)
  assert.equal(digest(import.meta.filename),data.source)
  assert.equal(data.requestHost,host)
  assert.deepEqual(data.fixtures,ref.fixtures)
  assert.equal(data.installed.archive,ref.installed.archive)
  assert.equal(data.artifacts.standalone.executable.sha256,ref.artifacts.standalone.executable.sha256)
  assert.deepEqual(data.offsets,offsets)
  assert.equal(data.keys,keys)
  assert.deepEqual(data.runs.map(r=>r.arm),arms)
  assert.equal(new Set(data.runs.map(r=>r.port)).size,arms.length)
  const seen=new Set(),names=new Set()
  return data.runs.map(({arm,argv,started,finished,sets})=>{
    assert(started>=data.started && finished>started && finished<=data.ended)
    assert(argv.includes('127.0.0.1')&&argv.includes('--workers')===(arm==='pool8'))
    assert.equal(sets.length,keys)
    let stale=0
    const firstNew=sets.map(({slug,entries})=>{
      assert(!names.has(slug))
      names.add(slug)
      assert.deepEqual(entries.map(e=>e.offset),offsets)
      const initial=entries[0]
      for(const [i,r] of entries.entries()){
        assert.equal(r.status,200)
        assert(r.at>=r.offset-2 && r.done>=r.at)
        assert.match(r.id,/^[a-f\d-]{36}$/)
        const duplicate=r.id===entries[i-1]?.id
        assert.equal(duplicate,seen.has(r.id))
        seen.add(r.id)
        if(r.done-initial.at<60000)assert.equal(r.id,initial.id)
        assert.equal(r.header,arm==='next'?null:duplicate?'hit':'miss')
      }
      const after=entries.filter(r=>r.at-initial.done>=60000)
      assert(after.length>=2)
      assert.notEqual(entries.at(-1).id,initial.id)
      assert.equal(new Set(entries.map(r=>r.id)).size,2)
      if(after[0].id===initial.id)stale++
      return Math.round(entries.find(r=>r.id!==initial.id).at)
    })
    return {arm,keys,requests:keys*offsets.length,firstPostExpiryRetained:stale,firstNewAtMs:firstNew}
  })
}
if(!flag)await collect()
const result=replay(json(file)),summary=join(out,'summary.json')
if(flag)assert.deepEqual(json(summary),result)
else writeFileSync(summary,asJSON(result),{flag:'wx'})
console.table(result)
